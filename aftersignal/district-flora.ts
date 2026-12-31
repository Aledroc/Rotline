import {around,cellId,cells,contains,stream,type Bounds,type XY} from './worldgen/spatial.ts'
import {distance2,inShape,nearest} from './worldgen/shape.ts'
import {waterAt,type Scene,type Plan} from './worldgen/scene.ts'
export type FloraType='pine'|'birch'|'oak'|'scrub'|'dune'|'grass'|'fern'|'stone'|'litter'
export type Flora=XY&{id:string,type:FloraType,variant:number,scale:number,rank:number}
const cellSize=24,cacheLimit=256
const tileCache=new WeakMap<Scene,Map<string,Flora[]>>()
const viewTileCache=new WeakMap<Scene,{key:string,keys:string[]}>()
const canopy=new Set<FloraType>(['pine','birch','oak','scrub','dune'])
export const isCanopy=(f:Flora)=>canopy.has(f.type)
const shapeNear=(p:XY,r:number,shape:Scene['map']['plans'][number]['shape'])=>inShape(p,shape)||shape.some(ring=>ring.some((v,i)=>distance2(p,{x:v[0],y:v[1]},{x:ring[(i+1)%ring.length][0],y:ring[(i+1)%ring.length][1]})<r*r))
const approachReservations=new WeakMap<Plan,{a:XY,b:XY}[]>()
function approachLanes(scene:Scene,plan:Plan){
 const prior=approachReservations.get(plan);if(prior)return prior
 const a=plan.approach,reservations:{a:XY,b:XY}[]=[]
 if(a)for(const r of scene.roads.query(around(a,12))){if(r.level!==0||!r.foot||r.bridge||r.tunnel)continue;const q=nearest(a,r),d=Math.hypot(q.x-a.x,q.y-a.y);if(d>r.width/2+.5&&d<=12)reservations.push({a,b:q})}
 approachReservations.set(plan,reservations);return reservations
}
export function vegetationClear(scene:Scene,p:XY,pad:number){
 if(!contains(scene.map.header.bounds,p,pad)||scene.warm&&!scene.warm.has(cellId(p))||waterAt(scene,p,pad))return false
 if(pad>=1){const van=scene.map.places[1];if(van&&Math.hypot(p.x-van.x,p.y-van.y)<3.15||scene.map.spawn.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<2.15))return false}
 if(scene.index.query(around(p,pad)).some(b=>b.level===0&&shapeNear(p,pad,b.shape)))return false
 if(scene.roads.query(around(p,pad+5)).some(r=>r.level===0&&distance2(p,r.a,r.b)<(r.width/2+pad)**2))return false
 // Reserve plausible access corridors conservatively, without constructing
 // an artificial obstacle or re-running actual pathfinding per plant.
 for(const plan of scene.index.query(around(p,pad+12))){
  if(plan.level!==0||!plan.approach)continue
  const access=plan.approach
  if(Math.hypot(access.x-p.x,access.y-p.y)<pad+1.1)return false
  if(approachLanes(scene,plan).some(e=>distance2(p,e.a,e.b)<(pad+.8)**2))return false
 }
 return true
}
export function floraAtTile(scene:Scene,key:string){
 let cache=tileCache.get(scene);if(!cache){cache=new Map();tileCache.set(scene,cache)}
 const prior=cache.get(key);if(prior)return prior
 const [gx,gy]=key.split(',').map(Number),terrain=scene.map.header.terrain,seed=scene.map.header.seed,out:Flora[]=[]
 const bounds={left:gx*cellSize,bottom:gy*cellSize,right:(gx+1)*cellSize,top:(gy+1)*cellSize}
 const zones=scene.obstacles.query(bounds).filter(m=>['green','forest','park'].includes(m.kind))
 for(let x=0;x<6;x++)for(let y=0;y<6;y++){
  const id=key+'/'+x+'/'+y,r=stream(seed,'flora-v1',id),p={x:bounds.left+x*4+.65+r()*2.7,y:bounds.bottom+y*4+.65+r()*2.7}
  const roll=r(),zone=zones.find(m=>inShape(p,m.shape)),woods=zone?.kind==='forest'||terrain==='forest',green=!!zone||terrain==='rural'||terrain==='training'
  const snowy=terrain==='polar',island=terrain==='island'
  let type:FloraType|undefined
  const patch=stream(seed,'flora-density',String(Math.floor(p.x/24))+','+Math.floor(p.y/24))()
  const treeOdds=snowy?.02:woods?.25+patch*.47:island?.2+patch*.24:green?.10+patch*.14:.045
  if(roll<treeOdds){const s=r();type=snowy?'scrub':island?s<.58?'dune':'scrub':woods?s<.46?'pine':s<.75?'birch':'oak':s<.25?'birch':s<.68?'oak':'scrub'}
  else if(roll<(snowy?.24:woods?.96:green?.84:island?.88:.54)){const s=r();type=snowy?'stone':s<.42?'grass':s<.67?'fern':s<.85?'litter':'stone'}
  if(!type)continue
  const scale=(woods?.84:.72)+r()*(woods?.72:.69),variant=Math.floor(r()*4),rank=r(),pad=canopy.has(type)?1.05: .30
  if(vegetationClear(scene,p,pad))out.push({...p,id,type,variant,scale,rank})
 }
 if(cache.size>=cacheLimit)cache.delete(cache.keys().next().value!);cache.set(key,out);return out
}
export function floraIn(scene:Scene,area:Bounds){
 const result:Flora[]=[]
 for(const key of cells(area,cellSize))for(const f of floraAtTile(scene,key))if(contains(area,f))result.push(f)
 return result
}
/** First visit is incremental: reject costly city-wide generation in one
 * frame. The visual-only cache remains bounded even at far map zoom. */
export function floraForView(scene:Scene,area:Bounds,clock=()=>performance.now()){
 let cache=tileCache.get(scene);if(!cache){cache=new Map();tileCache.set(scene,cache)}
 const cx=Math.floor((area.left+area.right)/2/cellSize),cy=Math.floor((area.bottom+area.top)/2/cellSize),windowKey=[Math.floor(area.left/cellSize),Math.floor(area.bottom/cellSize),Math.ceil(area.right/cellSize),Math.ceil(area.top/cellSize),cx,cy].join('/')
 let view=viewTileCache.get(scene)
 if(view?.key!==windowKey){let keys=cells(area,cellSize);if(keys.length>220)keys=keys.map(key=>{const [x,y]=key.split(',').map(Number);return {key,d:(x-cx)**2+(y-cy)**2}}).sort((a,b)=>a.d-b.d).slice(0,220).map(v=>v.key);view={key:windowKey,keys};viewTileCache.set(scene,view)}
 const keys=view.keys
 const start=clock();let generated=0,complete=true;const result:Flora[]=[]
 for(const key of keys){
  let fs=cache.get(key)
  if(!fs){if(generated>=8||generated>0&&clock()-start>=2.5){complete=false;continue}fs=floraAtTile(scene,key);generated++}
  for(const f of fs)if(contains(area,f))result.push(f)
 }
 return {items:result,complete,generated}
}
/** Low cover is anchored in world metres and baked into the existing overscan. */
export function paintGroundFlora(c:CanvasRenderingContext2D,f:Flora,snow:boolean){
 const s=f.scale,x=f.x,y=f.y
 if(isCanopy(f))return
 c.save();c.translate(x,y);c.rotate(f.variant*Math.PI/2+.24);c.scale(s,s)
 if(f.type==='stone'){
  c.fillStyle=snow?'#778d92':'#45524d';c.beginPath();c.moveTo(-.31,-.17);c.lineTo(-.14,-.38);c.lineTo(.2,-.25);c.lineTo(.35,.12);c.lineTo(.08,.27);c.lineTo(-.28,.15);c.closePath();c.fill()
  c.fillStyle=snow?'#b2c1bf':'#7b816d';c.beginPath();c.moveTo(-.14,-.38);c.lineTo(.2,-.25);c.lineTo(.1,.04);c.lineTo(-.28,.15);c.closePath();c.fill()
 }else if(f.type==='litter'){
  c.fillStyle='#8c805a88';for(let i=0;i<5;i++){c.beginPath();c.ellipse(Math.sin(i*2.7)*.4,Math.cos(i*3.1)*.32,.16,.07,i,0,Math.PI*2);c.fill()}
 }else{
  const fern=f.type==='fern';c.fillStyle=fern?'#3a55443a':'#74805b30';c.beginPath();c.ellipse(0,0,fern?.75:.55,fern?.48:.35,.3,0,Math.PI*2);c.fill();c.fillStyle=fern?'#3c6550':'#72805a';c.beginPath();for(let i=0;i<(fern?7:5);i++){const angle=i*2.4,dx=Math.cos(angle),dy=Math.sin(angle),n=fern?.58:.34;c.moveTo(0,0);c.quadraticCurveTo(dx*n*.5-dy*.18,dy*n*.5+dx*.18,dx*n,dy*n);c.quadraticCurveTo(dx*n*.5+dy*.08,dy*n*.5-dx*.08,0,0)}c.fill()
 }
 c.restore()
}
const sprites=new Map<string,HTMLCanvasElement>()
/** Original local artwork. Four asymmetric variants per silhouette, painted
 * once at 2x/3x play size and reused by every view. No new GPU texture per tree. */
function sprite(type:FloraType,variant:number,snow:boolean){
 const key=[type,variant,+snow].join('/'),old=sprites.get(key);if(old)return old
 const cv=document.createElement('canvas');cv.width=160;cv.height=208;const c=cv.getContext('2d')!
 const r=stream('rotline-native','canopy',type,variant),pick=(lo:number,hi:number)=>lo+(hi-lo)*r()
 const poly=(colour:string,points:number[][],stroke='#263d37')=>{c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fillStyle=colour;c.fill();if(stroke){c.lineWidth=1.6;c.strokeStyle=stroke;c.stroke()}}
 const twig=(a:number[],b:number[],w:number,col:string)=>{c.lineWidth=w;c.lineCap='round';c.strokeStyle=col;c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.stroke()}
 const branch=type==='birch'?'#9eaaa0':'#6d6350',dark=type==='birch'?'#586b62':'#433e35',lean=pick(-9,9)
 const top=type==='scrub'?100:type==='dune'?73:type==='oak'?38:20
 poly(dark,[[71,192],[77,133],[75+lean,top+18],[84+lean,top+12],[89,133],[90,192],[81,199]])
 poly(branch,[[75,190],[80,135],[80+lean,top+18],[84+lean,top+14],[85,137],[84,194]])
 if(type==='birch')for(let i=0;i<7;i++)twig([78+lean*(1-i/8),55+i*18],[83+lean*(1-i/8),57+i*18],2.2,'#374d48')
 const lobed=(x:number,y:number,rx:number,ry:number,col:string,edge:string)=>{
  const points:number[][]=[];for(let i=0;i<11;i++){const a=i*Math.PI*2/11,n=pick(.82,1.17);points.push([x+Math.cos(a)*rx*n,y+Math.sin(a)*ry*n])}poly(col,points,edge)
 }
 const d=snow?'#42645e':'#254a3f',m=snow?'#6c8276':'#41664e',l=snow?'#aabbb0':'#6e865b'
 if(type==='pine'){
  const tiers=variant===1?5:variant===2?3:4,span=125/(tiers-1),apex=top+variant*3
  for(let i=tiers-1;i>=0;i--){const y=apex+i*span*.75,w=(15+i*44/(tiers-1))*pick(.87,1.08),xx=80+lean*(1-i/tiers),right=w*pick(.78,1.12),left=w*pick(.87,1.16)
   const pts=[[xx,y-19],[xx+right*.29,y+2],[xx+right*.67,y+17],[xx+right*.43,y+18],[xx+right,y+34],[xx+right*.38,y+30],[xx+right*.17,y+40],[xx-left*.27,y+34],[xx-left*.75,y+39],[xx-left,y+35],[xx-left*.56,y+20],[xx-left*.83,y+23],[xx-left*.42,y+7]]
   poly(d,pts);poly(m,[[xx,y-19],[xx+right*.04,y+4],[xx-right*.05,y+29],[xx-left*.27,y+34],[xx-left*.75,y+39],[xx-left,y+35],[xx-left*.56,y+20],[xx-left*.42,y+7]],'');poly(l,[[xx,y-18],[xx-left*.08,y+3],[xx-left*.32,y+12],[xx-left*.53,y+24],[xx-left*.42,y+7]],'')
   for(let j=0;j<4;j++){const px=xx+pick(-left*.5,right*.42),py=y+pick(18,30);twig([px,py],[px+pick(-6,4),py+pick(-4,1)],.85,'#72927a88')}
  }
 }else if(type==='dune'){
  // Wind-combed coastal shrub/tree, not a rescaled tropical palm.
  for(let i=0;i<5;i++){const x=38+i*22,y=91-i*(4+variant)+pick(-9,9);twig([81,158],[x,y+12],4,dark);lobed(x,y,24,16,d,'#243b33');lobed(x-4,y-4,17,10,m,'');for(let j=0;j<3;j++)lobed(x+pick(-11,6),y+pick(-8,1),pick(4,8),pick(2,5),'#788962','')}
 }else{
  const layouts=type==='scrub'?[[45,148,31,21],[85,132,34,25],[116,151,27,19]]:type==='birch'?variant%2===0?[[53,82,27,35],[96,50,24,31],[84,107,29,39],[112,96,18,24]]:[[65,54,24,34],[100,83,27,32],[50,104,24,26],[86,122,24,30]]:variant%2===0?[[46,89,35,30],[111,80,37,29],[76,48,34,31],[89,113,36,26],[40,119,24,17]]:[[38,83,27,26],[71,57,38,34],[114,66,33,27],[108,112,38,29],[62,119,33,24]]
  for(const [x,y,rx,ry] of layouts)twig([83,168],[x,y+12],type==='scrub'?3:5,dark)
  // Outline only each overlapping major mass; smaller leaves have angular
  // value groups rather than circular highlight spots.
  for(const [xx,yy,rx,ry] of layouts){const x=xx+pick(-5,5),y=yy+pick(-5,5);lobed(x,y,rx,ry,d,'#263d37');lobed(x-rx*.17,y-ry*.18,rx*.74,ry*.68,m,'');for(let j=0;j<7;j++){const dx=pick(-rx*.55,rx*.35),dy=pick(-ry*.55,ry*.24),sz=pick(3,8);poly(j%3===0?l:'#55775a',[[x+dx-sz,y+dy],[x+dx-sz*.3,y+dy-sz*.7],[x+dx+sz*.6,y+dy-sz*.45],[x+dx+sz,y+dy+sz*.25],[x+dx,y+dy+sz*.6]],'')}}
 }
 sprites.set(key,cv);return cv
}
export function paintCanopy(c:CanvasRenderingContext2D,f:Flora,k:number,u:number,v:number,alpha:number,snow:boolean){
 const h=(f.type==='scrub'?2.15:f.type==='dune'?3.25:f.type==='pine'?5.4:f.type==='birch'?5.05:4.7)*k*f.scale
 const w=h*160/208
 c.save();c.globalAlpha*=alpha;c.fillStyle=snow?'#536f753b':'#152b2855';c.beginPath();c.ellipse(u+k*.38*f.scale,v+k*.10*f.scale,k*(f.type==='scrub'?.64:1.04)*f.scale,k*.36*f.scale,-.1,0,Math.PI*2);c.fill();c.drawImage(sprite(f.type,f.variant,snow),u-w*.5,v-h*.95,w,h);c.restore()
}
