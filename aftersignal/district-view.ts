import {paintRooms} from './interiors/render.ts'
import {makeWindowPeek,matchesWindowPeek,paintWindowPeek,projectedWindowArea,type WindowPeek} from './worldgen/window-peek.ts'
import type {KnownRoomMemory} from './interiors/room-memory.ts'
import {wallFinish} from "./interiors/finishes.ts"
import {wallCutHeight,wallRenderStrips,projectionBounds,occupiedSilhouetteOverlap,protectOccupiedFloor,frontDepthPoint,exteriorWallFacing,revealOverlaps,removeOccupiedVehicleGhost,type VehicleGhostReveal,type GhostReveal} from './district-cut.ts'
import {floorOf,layoutMap} from './interiors/layout.ts'
import {partyRuns,partySlabs} from './district-party.ts'
import {footSection,footReveal,sectionOccluder,type SectionLayer} from './district-foot-section.ts'
import {easedExteriorHeight,clipIntermediateWall,type WallCutEase} from './district-wall-ease.ts'
import {exteriorFamilies,exteriorHeight,exteriorLayer,stackQuery,storeyHeight,type ExteriorLayer} from './district-stack.ts'
import {ready,type World} from './sim.ts'
import {around,byId,distance,type XY,type Bounds} from './worldgen/spatial.ts'
import {outlinePath,lerp,offset,nearest,distance2,inShape,type Shape} from './worldgen/shape.ts'
import {isOpen,planAt,pointOf,siteFor,traversable,waterAt,windowBoardHealth,type Scene,type Piece,type Plan} from './worldgen/scene.ts'
import {approachFor,entrySign,paintApproach,paintFacadeDetail,paintRoofDetail} from './district-detail.ts'
import {floraForView,isCanopy,canopyHeight,paintCanopy,paintGroundFlora} from './district-flora.ts'
import {paintStorage} from './inventory/storage-art.ts'
import type {GroundItem} from './inventory/model.ts'
import type {Look,Clothing} from './characters/catalog.ts'
import {appendShadow,canopyShadow,groundSun,shadowOffset,sweptShadow} from './worldgen/shadows.ts'
import {weatherSampler} from './survival/weather.ts'
import {solarSampler} from './worldgen/solar.ts'
import {makePuddleArt,puddleSampler} from './worldgen/puddles.ts'

export type CotSleeper={key:string,look:Look,gear:Clothing,call?:string,mask?:(q:XY,yaw:number,l:number,b:number,h:number,paint:()=>void)=>boolean}
export type DistrictTools={
 cotSleepers?:ReadonlyMap<string,CotSleeper>,queuedCots?:Set<string>,
 groundTreads?:(c:CanvasRenderingContext2D,matrix:readonly [number,number,number,number,number,number],area:Bounds)=>void,
 roomMemory?:KnownRoomMemory,profile?:boolean,wallTransition?:{state:WallCutEase,quarter:number,now:number,witness?:boolean},footObserver?:XY,occupiedVehicleReveal?:()=>VehicleGhostReveal,highlight?:boolean,mountedShelves?:ReadonlyMap<string,GroundItem[]>,vehicleOccluders?:ExteriorLayer[],
 c:CanvasRenderingContext2D,k:number,rad:number,
 xy:(x:number,y:number,h?:number)=>number[],queue:(pos:XY,paint:()=>void)=>void,
 box:(x:number,y:number,w:number,d:number,h:number,top:string,l:string,r:string)=>void,
 label:(x:number,y:number,text:string,color?:string)=>void,
 glow:(x:number,y:number,r:number,color:string)=>void
}
const roofs=['#596668','#835b47','#526362','#726964','#625d57','#69524c']
const fronts=['#acafa2','#bfaa8e','#8d9f9b','#ac9482','#b3a78a','#9b8776']
type SurfaceLayer={image:HTMLCanvasElement,key:string,tx:number,ty:number,floraReady:boolean}
const layers=new WeakMap<Scene,SurfaceLayer>()
const shadowWeather=weatherSampler(),shadowSolar=solarSampler(),puddleWeather=puddleSampler(),puddleArt=makePuddleArt()
const windowPeek=makeWindowPeek()
const silhouetteCache=new WeakMap<Plan,WeakMap<Plan,Map<string,boolean>>>()
const exteriorFaces=new WeakMap<readonly Piece[],Map<string,{all:Piece[],front:Piece[],apertures:Piece[]}>>()
const fadeScratch=new WeakMap<CanvasRenderingContext2D,HTMLCanvasElement>()
function sortedExteriorFaces(plan:Plan,source:readonly Piece[],signs:XY){
 const key=signs.x+'/'+signs.y
 let angles=exteriorFaces.get(source);if(!angles){angles=new Map();exteriorFaces.set(source,angles)}
 let value=angles.get(key);if(value)return value
 const rank=(e:Piece)=>(e.a.x+e.b.x)*signs.x+(e.a.y+e.b.y)*signs.y
 const all=source.slice().sort((a,b)=>rank(a)-rank(b))
 value={all,front:all.filter(s=>exteriorWallFacing(plan,s,signs)),apertures:all.filter(s=>s.kind==='door'||s.kind==='window'||s.kind==='arch'||s.kind==='glass')}
 angles.set(key,value);return value
}
const mathNoise=(x:number,y:number)=>Math.abs(Math.sin(x*128.3+y*71.7)*43758)%1
/** Local metric geometry, projected by the same camera as the hero and vehicle. */
export function drawDistrict(w:World,scene:Scene,id:string,tools:DistrictTools){
 const {xy,k,rad,queue,box,glow,label}=tools
 let c=tools.c
 const player=w.players[id],level=player.level??0,home=planAt(scene,player)
 const transition=tools.wallTransition,wallFrame=transition?.state.frame(home?w.region+'|'+home.id:undefined,transition.quarter,transition.now)
 const wallWitness=transition?.witness?new Set<string>():undefined
 const {width:W,height:H}=c.canvas
 const area=around(player,rad+19)
 const plans=scene.index.query(area).filter(p=>p.level===level).sort(byId)
 const terrain=scene.map.header.terrain
 const snow=terrain==='polar'
 const flora=level===0?floraForView(scene,area):{items:[],complete:true}
 const [x0,y0]=xy(0,0),[x1,y1]=xy(1,0),[x2,y2]=xy(0,1)
 const M=[x1-x0,y1-y0,x2-x0,y2-y0,x0,y0] as const
 const pos=(p:XY,h=0)=>xy(p.x,p.y,h)
 const depth=(q:XY)=>pos(q)[1]
 // The streamed scene contains the full imported building family. Scope the
 // cut to the occupied floor, otherwise paint its actual stacked exterior.
 const signs={x:Math.sign(M[1]),y:Math.sign(M[3])}
 let peek:WindowPeek|undefined
 const maxHeight=Math.max(0,exteriorHeight(scene)-level*storeyHeight)
 const families=exteriorFamilies(scene,stackQuery(area,maxHeight,signs))
 const active=new Set(plans.map(p=>p.id))
 const visibleStacks=families.flatMap(family=>{
  const visible=family.plans.flatMap(p=>{
   if(family.id===home?.building&&p.level!==level)return []
   const base=(p.level-level)*storeyHeight,b=projectionBounds(p.shape,xy,base+storeyHeight,base)
   if(p!==home&&(b.right< -k*2||b.left>W+k*2||b.bottom< -k*2||b.top>H+k*3))return []
   return [{...exteriorLayer(scene,family,p,level),screen:b}]
  })
  // Preserve the existing far-to-near ground silhouette depth. One group
  // can't interleave a neighboring family's roof between its storeys.
  const ground=family.plans.filter(p=>p.level===Math.max(family.minimum,Math.min(level,family.frontier)))
  const front=ground.map(p=>frontDepthPoint(p.shape,xy)).sort((a,b)=>depth(b)-depth(a))[0]
  return visible.length&&front?[{family,visible,front}]:[]
 }).sort((a,b)=>depth(a.front)-depth(b.front))
 const homeScreen=home?projectionBounds(home.shape,xy,0):undefined
 const occlusionKey=[Math.sign(M[1]),Math.sign(M[3]),k,level].join('/')
 const silhouettes=home?(silhouetteCache.get(home)??new WeakMap<Plan,Map<string,boolean>>()):undefined
 if(home&&silhouettes&&!silhouetteCache.has(home))silhouetteCache.set(home,silhouettes)
 const overlaps=(layer:ExteriorLayer)=>{
  const p=layer.plan
  if(!home||!homeScreen||!silhouettes)return false
  const b=layer.screen??projectionBounds(p.shape,xy,layer.top,layer.base)
  if(b.right<=homeScreen.left||b.left>=homeScreen.right||b.top>=homeScreen.bottom||b.bottom<=homeScreen.top)return false
  const byAngle=silhouettes.get(p)??new Map<string,boolean>()
  let result=byAngle.get(occlusionKey)
  if(result===undefined){result=occupiedSilhouetteOverlap(p.shape,home.shape,xy,layer.base,layer.top);byAngle.set(occlusionKey,result);if(byAngle.size>48)byAngle.delete(byAngle.keys().next().value!);silhouettes.set(p,byAngle)}
  return result
 }
 const occluding=new Set(visibleStacks.filter(stack=>stack.family.id!==home?.building&&stack.visible.some(overlaps)).map(s=>s.family.id))
 const fadedExteriors:(()=>void)[]=[]
 let occupiedReveal:VehicleGhostReveal|undefined
 function fadeOccupied(p:Plan,paint:()=>void){
  if(!occluding.has(p.building)){paint();return}
  c.save();c.globalAlpha*=.28;paint();c.restore()
 }
 // Multistorey ghosting must apply opacity to one completed silhouette,
 // not to hundreds of overlapping window/wall/roof primitives. Reuse one
 // bounded canvas per real main context; no per-stack allocations.
 function compositeStack(alpha:number,paint:()=>void,reveal?:GhostReveal,stack?:ExteriorLayer['screen'],metric='rotline.occupiedVehicleGhost'){
  const target=c
  let image=fadeScratch.get(target);if(!image){image=document.createElement('canvas');fadeScratch.set(target,image)}
  if(image.width!==W||image.height!==H){image.width=W;image.height=H}
  const ctx=image.getContext('2d')
  if(!ctx){target.save();target.globalAlpha*=alpha;paint();target.restore();return}
  ctx.save();ctx.resetTransform();ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.clearRect(0,0,W,H);ctx.lineCap=target.lineCap;ctx.lineJoin=target.lineJoin
  c=ctx;try{paint();if(reveal&&stack){const start=tools.profile?performance.now():0,section=removeOccupiedVehicleGhost(ctx,reveal,stack);if(tools.profile&&section)performance.measure(metric,{start,end:performance.now(),detail:{width:Math.ceil(section.right-section.left),height:Math.ceil(section.bottom-section.top)}})}}finally{c=target;ctx.restore()}
  target.save();target.globalAlpha*=alpha;target.drawImage(image,0,0);target.restore()
 }

 function fill(color:string,...points:number[][]){
  c.beginPath()
  for(const [x,y] of points)c.lineTo(x,y)
  c.closePath();c.fillStyle=color;c.fill()
 }
 function polygon(shape:Shape,h:number,colour:string,edge?:string,size=1,dx=0,dy=0){
  outlinePath(c,shape,(x,y)=>xy(x+dx,y+dy,h))
  c.fillStyle=colour;c.fill('evenodd')
  if(edge){c.lineWidth=size;c.strokeStyle=edge;c.stroke()}
 }
 function line(a:number[],b:number[],color:string,width=1){
  c.beginPath();c.moveTo(a[0],a[1]);c.lineTo(b[0],b[1]);c.strokeStyle=color;c.lineWidth=width;c.stroke()
 }
 function surface(margin=0){
  const streets=scene.roads.query(area).sort((a,b)=>a.level-b.level||byId(a,b))
  c.fillStyle=snow?'#b0c1c6':terrain==='island'?'#9c9566':'#4a584b'
  c.fillRect(-margin,-margin,W+margin*2,H+margin*2)
  const masks=scene.obstacles.query(area)
  const shades:Record<string,string>={forest:snow?'#acbdc1':'#314b40',park:'#52674b',water:'#305968'}
  for(const kind of ['forest','park','water'])for(const mask of masks)if(mask.kind===kind){
   polygon(mask.shape,0,shades[kind],kind==='water'?'#719796':undefined,k*.28)
  }
  // Ground grain is anchored in world metres. Changing camera quadrant never changes generation.
  c.save()
  c.transform(...M)
  for(let i=0;i<2;i++){
   c.fillStyle=i?'#d4d29927':'#142f3244'
   c.beginPath()
   for(let x=Math.floor(area.left);x<area.right;x++)for(let y=Math.floor(area.bottom);y<area.top;y++){
    const n=mathNoise(x,y)
    if(i?n>.12:n<.86)continue
    c.rect(x+n,y+n*.5,.12+n*.26,.08)
   }
   c.fill()
  }
  if(level===0)for(const f of flora.items)paintGroundFlora(c,f,snow)
  c.lineCap='round';c.lineJoin='round'
  if(level===0)for(const p of plans){
   const path=approachFor(scene,p,(a,b)=>!planAt(scene,a)&&!planAt(scene,b)&&
    !waterAt(scene,a,.32)&&!waterAt(scene,b,.32)&&traversable(scene,{sites:[]},a,b,'walk'))
   if(path)paintApproach(c,path)
  }
  for(const layer of [-1,0,1]){
   const roads=streets.filter(r=>Math.sign(r.level)===layer)
   for(let pass=0;pass<3;pass++)for(const r of roads){
    if(pass===2&&(!r.vehicle||r.width<5.5||r.tunnel))continue
    const road=r.vehicle?(r.tunnel?'#313f41':r.bridge?'#535c5b':snow?'#66767c':'#3e4544'):'#857c63'
    c.lineWidth=pass===0?r.width+(r.vehicle?1.6:.4):pass===1?r.width:.12
    c.setLineDash(pass===2?[2,3]:r.tunnel?[3,3]:[])
    c.strokeStyle=pass===0?(r.bridge?'#bbb7a3':r.vehicle?'#747769':'#596255'):pass===1?road:'#c6b375'
    c.beginPath();c.moveTo(r.a.x,r.a.y);c.lineTo(r.b.x,r.b.y);c.stroke()
   }
  }
  c.restore()
 }
 // A static surface includes roads, water and floors. Moving entities and door leaves
 // are always drawn on top. Reuse an overscanned layer throughout short steps.
 const weather=shadowWeather(w.t,w.region,w.geo?.seed,w.geo?.climateProfile,w.geo?.calendarStart)
 const sun=groundSun(w.t,weather.precip,shadowSolar(Math.floor(w.t/500)*500,scene.map.header.lat,w.geo?.calendarStart))
 const layerKey=[W,H,k,level,Math.sign(M[1]),Math.sign(M[3]),level===0?sun.key:''].join('/')
 const margin=Math.ceil(k*6)
 let layer=layers.get(scene)
 function ground(pad:number){
  surface(pad)
  // Draw all cast geometry as one nonzero path on the cached ground.
  // Paving, walls, actors and foliage are subsequently above it. No screen-
  // fixed ellipse, detached footprint, or repeated darkening at intersections.
  if(level===0&&sun.alpha>.005){
   c.save();c.beginPath()
   const reach=exteriorHeight(scene),sunShift=shadowOffset(sun,reach)
   const shadowArea={left:area.left-Math.max(0,sunShift.x),right:area.right-Math.min(0,sunShift.x),bottom:area.bottom-Math.max(0,sunShift.y),top:area.top-Math.min(0,sunShift.y)}
   for(const family of exteriorFamilies(scene,shadowArea))for(const p of family.plans){
    const offset=shadowOffset(sun,p.level*storeyHeight),shifted=p.level?p.shape.map(r=>r.map(([x,y])=>[x+offset.x,y+offset.y] as [number,number])):p.shape
    // Broad culling avoids casting unseen tower slabs onto this cached image.
    const b=projectionBounds(shifted,xy,0),d=shadowOffset(sun,storeyHeight),[sx,sy]=xy(d.x,d.y),[ox,oy]=xy(0,0)
    if(b.right+Math.max(0,sx-ox)<-pad||b.left+Math.min(0,sx-ox)>W+pad||b.bottom+Math.max(0,sy-oy)<-pad||b.top+Math.min(0,sy-oy)>H+pad)continue
    appendShadow(c,sweptShadow(shifted,d),xy)
   }
   for(const f of flora.items)if(isCanopy(f)){
    const [u,v]=pos(f),extent=k*10*f.scale
    if(u< -margin-extent||u>W+margin+extent||v< -margin-extent||v>H+margin+extent)continue
    appendShadow(c,canopyShadow(f,canopyHeight(f),f.scale*(f.type==='scrub'?.85:1.28),sun,f.type==='pine'),xy)
   }
   c.globalAlpha=sun.alpha;c.fillStyle=snow?'#38535b':'#132725';c.fill('nonzero');c.restore()
  }
  for(const p of plans)paving(p,0,false)
 }
 if(!layer||layerKey!==layer.key||Math.abs(x0-layer.tx)>margin-1||Math.abs(y0-layer.ty)>margin-1||!layer.floraReady&&flora.complete){
  const image=layer?.image??document.createElement('canvas')
  const ctx=image.getContext('2d')
  if(ctx){
   image.width=W+margin*2;image.height=H+margin*2
   ctx.translate(margin,margin)
   c=ctx;ground(margin);c=tools.c
   layer={image,key:layerKey,tx:x0,ty:y0,floraReady:flora.complete}
   layers.set(scene,layer)
  }else ground(0)
 }
 if(layer)c.drawImage(layer.image,x0-layer.tx-margin,y0-layer.ty-margin)
 if(level===0&&!player.track&&!snow&&!weather.snow&&weather.tempC>0&&w.geo?.seed){
  const start=tools.profile?performance.now():0,amount=puddleWeather(w.t,w.region,w.geo.seed,w.geo.climateProfile,w.geo.calendarStart)
  const wet=puddleArt.paint(c,scene,w.geo.seed,player,amount,xy,k)
  if(tools.profile){performance.measure('rotline.puddles',{start,end:performance.now(),detail:{...wet,tick:w.t}});if(performance.getEntriesByName('rotline.puddles').length>256)performance.clearMeasures('rotline.puddles')}
 }
 if(level===0&&!player.track)tools.groundTreads?.(c,M,area)
 if(terrain==='island'){
  for(let i=0;i<11;i++){
   const y=948+i*.72
   box(1056,y,1.9,.34,.21,'#aa845d','#564336','#775744')
   if(i%3===0)for(const x of [1054,1058])box(x,y,.16,.17,.6,'#cfb482','#614531','#85694b')
  }
 }
 if(level===0){
  const visible=flora.items.filter(isCanopy).map(f=>({f,p:pos(f)})).filter(({p:[u,v]})=>u> -k*5&&u<W+k*5&&v>0&&v<H+k*6)
  // At tiny zoom, keep the same deterministic high-rank distant silhouettes.
  if(visible.length>240)visible.sort((a,b)=>a.f.rank-b.f.rank).length=240
  for(const {f,p:[u,v]} of visible)queue(f,()=>{const playerScreen=pos(player),hidden=v>=playerScreen[1]&&v-playerScreen[1]<4.6*k&&Math.abs(u-playerScreen[0])<2.1*k,nearVan=distance(f,w.sites[1])<2.9;paintCanopy(c,f,k,u,v,nearVan?.23:hidden?.42:1,snow)})
 }
 function paving(p:Plan,h:number,roof:boolean,shape:Shape=p.shape){
  const tone=roof?(snow?'#b1bdbc':roofs[p.colour]):p.kind==='garage'?'#686f6c':'#918d79'
  polygon(shape,h,tone,roof?'#273a3b':'#303e3a',roof?k*.22:1.6)
  if(roof){
   // Only the exposed difference is roof/terrace; detail uses the original
   // class and material and is clipped to the actual surviving top surface.
   if(shape!==p.shape){c.save();outlinePath(c,shape,(x,y)=>xy(x,y,h));c.clip('evenodd')}
   paintRoofDetail(c,p,xy,k,h)
   if(shape!==p.shape)c.restore()
   outlinePath(c,shape,(x,y)=>xy(x,y,h))
   c.strokeStyle='#b9bca962';c.lineWidth=k*.08;c.stroke()
   return
  }
  c.save()
  c.clip('evenodd')
  const m=1,box=p.bounds
  const dx=Math.max(box.left,area.left),dy=Math.max(box.bottom,area.bottom)
  const u=Math.min(box.right,area.right),v=Math.min(box.top,area.top)
  for(let x=Math.floor(dx/m)*m;x<=u;x+=m){
   line(xy(x,dy,h),xy(x,v,h),'#534d404c',1)
  }
  for(let y=Math.floor(dy);y<=v;y+=m)line(xy(dx,y,h),xy(u,y,h),'#534d404c')
  c.restore()
 }
 function wall(p:Plan,s:Piece,cut:boolean,paintMounted=true,base=0){
  const layerXY=base?(x:number,y:number,h=0)=>xy(x,y,h+base):xy
  const pos=(p:XY,h=0)=>layerXY(p.x,p.y,h)
  const q=pointOf(s),{a,b}=s
  const [u,v]=pos(a),[x,y]=pos(b)
  if(Math.max(x,u)<-10||Math.min(x,u)>W+10||Math.min(v,y)>H+4*k||Math.max(v,y)<-6)return
  const shade=(x-u)*(v-y)>0
  const interior=cut&&p===home&&(s.kind==='inside'||s.kind==='wall')&&w.geo?.interiors?floorOf(scene,p):undefined
  const finish=interior?wallFinish(interior,p,s):undefined
  const colour=finish?(shade?finish.shade:finish.wall):s.interior?(shade?'#677878':'#a0a997'):shade?'#6a736b':fronts[p.colour]
  const isDoor=s.kind==='door',isWindow=s.kind==='window'||s.kind==='glass',boards=windowBoardHealth(w,s),open=!boards&&isOpen(w,s)
  // One common cut plane for the entire supporting wall, including panes.
  const target=wallCutHeight(p,s,player,depth,cut),localExterior=cut&&p===home&&!s.interior
  const h=localExterior?easedExteriorHeight(p,s,player,target,wallFrame,k):target
  const glimpse=!cut&&base===0&&isWindow&&matchesWindowPeek(peek,p,s)?peek:undefined
  const showGlimpse=()=>{if(!glimpse)return;paintWindowPeek(c,glimpse,layerXY,open)
   if(tools.profile){const area=projectedWindowArea(glimpse,layerXY);if(area>1){performance.mark('rotline.windowPeek',{detail:{plan:p.id,pane:s.id,room:glimpse.room,area,rays:glimpse.rays,tick:w.t}});if(performance.getEntriesByName('rotline.windowPeek').length>3000)performance.clearMarks('rotline.windowPeek')}}
  }
  if(localExterior&&wallWitness&&wallFrame&&(target===.43||h<3.1)&&!wallWitness.has(s.id)&&wallWitness.size<24){
   wallWitness.add(s.id);performance.mark('rotline.wallCutMotion',{detail:{plan:p.id,id:s.id,kind:s.kind,target,height:h,quarter:wallFrame.quarter,active:wallFrame.active,progress:wallFrame.progress,at:transition!.now}})
   if(performance.getEntriesByName('rotline.wallCutMotion').length>3000)performance.clearMarks('rotline.wallCutMotion')
  }
  const quad=(low:number,high:number,colour:string,l=a,r=b)=>{
   if(high>low)fill(colour,pos(l,low),pos(r,low),pos(r,high),pos(l,high))
  }
  if(open){
   // A broken/open aperture has no glass, but its sill/lintel are still solid.
   if(isWindow){quad(0,Math.min(.82,h),colour);if(h>2.45)quad(2.45,h,colour);line(pos(a,Math.min(.82,h)),pos(b,Math.min(.82,h)),'#9bada3',k*.08);showGlimpse()}
   else line(pos(a),pos(b),isDoor?'#746d5c':'#65796d',k*.24)
   if(isDoor&&!w.geo?.changes[s.id]?.broken){
    const leaf=offset(a,s.normal!,distance(a,b))
    quad(0,Math.min(h,2.25),'#895236',a,leaf)
    line(pos(a,Math.min(h,2.25)),pos(leaf,Math.min(h,2.25)),'#9c805f',k*.10)
   }
   if(h>2.5)quad(2.5,h,colour)
  }else{
   const intermediate=localExterior&&wallFrame?.active&&h>.43&&h<3.1
   if(intermediate)clipIntermediateWall(c,a,b,h,pos)
   quad(0,h,colour)
   quad(0,Math.min(.27,h),shade?'#43504d':'#5a6157')
   if(!s.interior&&!finish)paintFacadeDetail(c,p,a,b,h,layerXY,k)
   if(finish&&h>.3){
    quad(.27,Math.min(.96,h),shade?finish.lowerShade:finish.lower)
    if(h>.96)quad(.92,Math.min(.99,h),finish.trim)
    const n=Math.min(12,Math.max(1,Math.floor(distance(a,b)/(finish.wallPattern==='paper'?.32:finish.wallPattern==='tile'?.48:.78))))
    if(finish.wallPattern==='paper'&&h>1){
     for(let i=0;i<n;i+=2)quad(1,h,(shade?finish.lowerShade:finish.lower)+'42',lerp(a,b,i/n),lerp(a,b,Math.min(1,(i+.46)/n)))
    }else if(finish.wallPattern==='tile'){
     for(const z of [.53,.77,1.21,1.47,1.73,1.99,2.25])if(z<h)line(pos(a,z),pos(b,z),finish.shade+'52',k*.022)
     for(let i=1;i<n;i++){const point=lerp(a,b,i/n);line(pos(point,.28),pos(point,Math.min(h,2.45)),finish.shade+'4d',k*.022)}
    }else if(finish.wallPattern==='panel')for(let i=1;i<n;i++){const point=lerp(a,b,i/n);line(pos(point,.28),pos(point,Math.min(h,.92)),finish.shade+'66',k*.035)}
   }else if(s.interior&&s.kind==='inside'&&h>1){
    quad(.28,.92,shade?'#4b6263':'#627f7b')
    quad(.92,.99,'#d7c99f')
   }
   if(isDoor){
    const cap=Math.min(2.4,h)
    quad(0,cap,'#503727')
    const l=lerp(a,b,.06),r=lerp(a,b,.94)
    quad(.06,cap-.04,shade?'#a25735':'#c77d45',l,r)
    if(cap>1){
     quad(1.42,2.06,'#5d6151',lerp(l,r,.18),lerp(l,r,.82))
     quad(.96,1.05,'#f3d9a1',lerp(a,b,.66),lerp(a,b,.86))
     const strength=w.geo?.changes[s.id]?.strength??0
     if(strength>0&&cap>1.3){
      const l=lerp(a,b,.08),r=lerp(a,b,.80),m=lerp(a,b,.39)
      quad(1.16,1.31,'#4f594d',l,r);quad(1.20,1.27,'#a5a593',lerp(a,b,.13),lerp(a,b,.74))
      quad(1.14,1.34,'#787866',lerp(a,b,.06),lerp(a,b,.19))
      quad(1.15,1.33,'#777768',m,lerp(a,b,.48))
      if(strength<30)line(pos(m,1.31),pos(lerp(a,b,.55),1.16),'#3c4438',.06*k)
     }
    }
    line(pos(a,cap),pos(b,cap),'#97795a',k*.10)
   }
   if(isWindow){
    if(h>1){
     quad(.82,2.45,'#2c3c3a')
     quad(.97,2.31,w.geo?.changes[s.id]?.open?'#172e38':shade?'#34525b':'#51717a',lerp(a,b,.06),lerp(a,b,.94))
     showGlimpse()
     line(pos(q,.92),pos(q,2.38),'#b2b7a3',.085*k)
     line(pos(a,1.78),pos(b,1.78),'#a6a996',k*.05)
     line(pos(a,.92),pos(b,.92),'#d0d1b3',k*.14)
    }else line(pos(a,h),pos(b,h),'#81c7cd',k*.21)
    if(boards){
     // Paint only this effective pane segment; no solid junction pier is
     // a window and no board extends beyond its original clipped aperture.
     const l=lerp(a,b,.025),r=lerp(a,b,.975)
     if(h>1){
      for(let i=0;i<4;i++){const low=.97+i*.335,high=low+.322
       quad(low,Math.min(high,h),shade?i%2?'#826044':'#92704d':i%2?'#aa8052':'#bd9461',l,r)
       if(high<h)line(pos(l,high),pos(r,high),'#e0bb81',k*.045)
       if(low+.13<h){line(pos(lerp(l,r,.12),low+.13),pos(lerp(l,r,.82),low+.13),'#644c37',k*.025)}
      }
      if(boards<=40){line(pos(l,1.08),pos(lerp(l,r,.45),1.85),'#4c4031',k*.07);line(pos(lerp(l,r,.55),2.28),pos(r,1.65),'#4c4031',k*.06)}
     }else line(pos(l,h),pos(r,h),'#b88d5a',k*.3)
    }
   }
   if(intermediate)c.restore()
  }
  if(!open||h>2.5)line(pos(a,h),pos(b,h),isDoor&&h<1?'#8f7655':isWindow&&h<1?boards?'#cba273':'#97ddd9':'#d7cfae',k*.1)
  if(isDoor&&p.entry===s.id&&h>=2.9){
   const sign=entrySign(p),l=lerp(a,b,.12),r=lerp(a,b,.88)
   quad(2.51,2.88,'#303a37',a,b)
   quad(2.56,2.83,sign.colour,l,r)
   if(sign.glyph==='cross'){
    quad(2.66,2.72,'#e1ddc2',lerp(l,r,.28),lerp(l,r,.72))
    quad(2.59,2.80,'#e1ddc2',lerp(l,r,.43),lerp(l,r,.57))
   }else if(sign.glyph==='shield'){
    fill('#d4d9c5',pos(lerp(l,r,.34),2.78),pos(lerp(l,r,.66),2.78),pos(lerp(l,r,.65),2.66),pos(lerp(l,r,.50),2.59),pos(lerp(l,r,.35),2.66))
    quad(2.69,2.74,'#3e566e',lerp(l,r,.43),lerp(l,r,.57))
   }else if(sign.glyph==='book'){
    quad(2.62,2.76,'#dfd5aa',lerp(l,r,.26),lerp(l,r,.48));quad(2.62,2.76,'#dfd5aa',lerp(l,r,.52),lerp(l,r,.74))
    line(pos(lerp(l,r,.5),2.61),pos(lerp(l,r,.5),2.77),'#293b36',k*.027)
   }else if(sign.glyph==='pump'){
    quad(2.60,2.80,'#dbcaaa',lerp(l,r,.33),lerp(l,r,.57))
    quad(2.70,2.76,'#394442',lerp(l,r,.38),lerp(l,r,.52))
    line(pos(lerp(l,r,.59),2.72),pos(lerp(l,r,.70),2.67),'#dbcaaa',k*.045)
    line(pos(lerp(l,r,.70),2.67),pos(lerp(l,r,.65),2.60),'#dbcaaa',k*.045)
   }else if(sign.glyph==='flame'){
    fill('#efc294',pos(lerp(l,r,.32),2.61),pos(lerp(l,r,.38),2.71),pos(lerp(l,r,.53),2.80),pos(lerp(l,r,.60),2.71),pos(lerp(l,r,.68),2.66),pos(lerp(l,r,.63),2.60))
   }else if(sign.glyph==='bars'||sign.glyph==='awning'){
    quad(2.64,2.72,'#d7c8a4',lerp(l,r,.18),lerp(l,r,.82))
    if(sign.glyph==='awning')quad(2.75,2.79,'#d7c8a4',lerp(l,r,.18),lerp(l,r,.82))
   }
  }
  // Doors are ordinary building materials, never persistent luminous POI markers.
  if(isDoor)line(pos(a),pos(b),open?'#686b5c':'#796044',k*.07)
  // Mounted art belongs to the supporting wall face, not an unrelated floor
  // depth entry: this preserves occlusion by other walls and the hero.
  if(paintMounted&&cut&&p===home)for(const shelf of tools.mountedShelves?.get(s.id)??[]){
   paintStorage(c,shelf,xy)
   if(tools.highlight){const [u,v]=pos(shelf,1.3);label(u,v,shelf.storage?.kind==='board'?'Доска убежища':'Полка','#99e4c4')}
  }
 }
 function fixtures(p:Plan,index:number){
  const access=p.access
  if(!access)return
  const empty=siteFor(w,p.id)?.empty||w.geo?.changes[p.id]?.empty
  const {x,y}=access
  queue(access,()=>{
   box(x,y,.62,.44,.72,empty?'#565d55':'#f6b865','#63513b','#88663b')
   if(!empty)box(x,y,.08,.45,.74,'#65553e','#493b2c','#5a4631')
   if(index===0&&w.power){
    const [u,v]=xy(x,y,.88)
    glow(u,v,k*1.6,ready(w)?'#77ff88':'#ffb35588')
    c.fillStyle=ready(w)?'#88ff87':'#ffab50';c.fillRect(u-3,v-3,6,6)
   }
  })
  if(index===0){
   const b=scene.map.cot
   queue(b,()=>{
    box(b.x,b.y,1.08,.46,.48,'#678e87','#384c46','#4b615c')
    box(b.x+.72,b.y,.28,.42,.55,'#e1d7bc','#a29980','#b9ac92')
    if(distance(player,b)<2.4){
     const [u,v]=pos(b,1.1);label(u,v,'T · Сон','#e5e3c9')
    }
   })
   if(w.lamps&&w.charge>0){const [u,v]=pos(access,1.5);glow(u,v,k*8,'#ffe39288')}
  }else if(index===4&&!w.caseTaken){
   const b=scene.map.case
   queue(b,()=>{
    box(b.x,b.y,.59,.38,.55,'#b3f6ef','#1c545d','#348998')
    box(b.x,b.y,.11,.39,.57,'#fffada','#ddd','#fff')
   })
  }
 }
 // Interior, facade and actor all use the SAME per-fragment depth. Render
 // strips are cached immutable views, not new wall pieces or save IDs.
 function queueWall(p:Plan,s:Piece){
  const pieces=wallRenderStrips(s)
  for(const part of pieces)queue(pointOf(part),()=>fadeOccupied(p,()=>wall(p,part,true,pieces.length===1)))
  if(pieces.length>1&&p===home)for(const shelf of tools.mountedShelves?.get(s.id)??[])queue(shelf,()=>{
   paintStorage(c,shelf,xy)
   if(tools.highlight){const [u,v]=pos(shelf,1.3);label(u,v,shelf.storage?.kind==='board'?'Доска убежища':'Полка','#99e4c4')}
  })
 }
 // Only a current confirmed foot observer outside; retain all cabin and
 // indoor paths. A single native sight fan carries one actual aperture.
 if(!home&&tools.footObserver&&!tools.occupiedVehicleReveal&&level===0&&!player.track)peek=windowPeek(scene,w,player,signs)
 const prepared=visibleStacks.map(stack=>{
  const {family,visible}=stack
  const cutLayers=visible.filter(({plan:p})=>p===home||!w.geo?.interiors&&active.has(p.id)&&p.walls.some(e=>distance2(player,e.a,e.b)<1.9**2))
  const cutSet=new Set(cutLayers.map(v=>v.plan.id)),original=visible.filter(layer=>!cutSet.has(layer.plan.id))
  // Keep the accepted occupied home/cabin/deck path; the outdoor ground
  // foot observer is the same actually presented point as the camera.
  const footPoint=!home&&!tools.occupiedVehicleReveal&&!player.track&&level===0&&!cutLayers.length?tools.footObserver:undefined
  const observer=footPoint??player
  const obscures=original.some(({plan:p,base,top})=>{
   const covers=(h:number)=>inShape({x:observer.x+signs.x*h,y:observer.y+signs.y*h},p.shape)
   return covers(top)||(family.plans.length>1&&(covers(base)||covers((top+base)/2)))
  })
  // Former whole-stack ghost only. Verify a real near-camera obstruction
  // before making any view-only section. Uncut normal exteriors are exact.
  const section=obscures&&footPoint?footSection(original,footPoint,level,signs):undefined
  if(section&&tools.profile){if(performance.getEntriesByName('rotline.footExteriorSection').length>3000)performance.clearMeasures('rotline.footExteriorSection');performance.measure('rotline.footExteriorSection',{start:performance.now(),end:performance.now(),detail:{family:family.id,storeys:family.frontier-family.minimum+1,before:original.length,after:section.layers.length,firstBlocked:section.firstBlocked,cutAt:section.cutAt,local:section.local,omitted:section.omitted,caps:section.layers.reduce((n,l)=>n+(l.section?.length??0),0)}})}
  return {...stack,cutLayers,outside:section?.layers??original,obscures,section,footPoint}
 })
 const runs=partyRuns(scene,prepared.map(s=>({id:s.family.id,layers:s.outside,opaque:!s.cutLayers.length&&!s.obscures&&!occluding.has(s.family.id)&&!!s.outside.length})))
 const joined=new Map<number,{first:number,last:number,members:{layer:ExteriorLayer,walls:readonly Piece[]}[]}>()
 for(const run of runs){const group={...run,members:[]};for(let i=run.first;i<=run.last;i++)joined.set(i,group)}
 for(const [stackIndex,stack] of prepared.entries()){
  const {family,visible,cutLayers,outside,obscures,section,footPoint}=stack
  const primary=visible.find(v=>v.plan.level===level)?.plan??visible[0].plan
  const group=joined.get(stackIndex)
  for(const {plan:p} of cutLayers){
   const index=w.sites.findIndex(s=>s.plan===p.id),isHere=p===home
   const floor=w.geo?.interiors?floorOf(scene,p):undefined
   const parts=(floor?.facade??p.walls).slice().sort((a,b)=>depth(pointOf(a))-depth(pointOf(b)))
   for(const s of parts)queueWall(p,s)
   if(isHere&&w.geo?.interiors){
    if(floor)paintRooms(w,id,p,floor,tools,queueWall)
    else if(w.geo.legacyHalls?.includes(p.id))fixtures(p,index)
   }else if(!w.geo?.interiors&&(isHere||p.access&&distance(p.access,player)<3))fixtures(p,index)
  }
  if(outside.length){
   const multistorey=family.plans.length>1
   // Existing resolved facade receipts are read-only here: exterior drawing
   // must never prepare an upstairs interior. Cache exact order/facing by
   // immutable wall-array identity and the four camera quadrants.
   const faces=outside.map(layer=>{
    const p=layer.plan,floor=w.geo?.interiors?layoutMap(scene).results.get(p.id)?.floor:undefined
    const source=floor?.facade??p.walls
    return {layer,faces:multistorey||group?sortedExteriorFaces(p,source,signs):{all:source.slice().sort((a,b)=>depth(pointOf(a))-depth(pointOf(b))),front:[],apertures:[]}}
   })
   // Open, broken or transparent aperture means a far wall might genuinely
   // be visible through it; keep all surfaces for that entire family.
   const closed=multistorey&&faces.every(v=>v.faces.apertures.every(s=>!isOpen(w,s)&&!w.geo?.changes[s.id]?.open&&!w.geo?.changes[s.id]?.broken))
   const paint=()=>{
    for(const {layer,faces:parts} of faces){
     const {plan:p,base,top,roofs}=layer
     for(const s of closed?parts.front:parts.all)wall(p,s,false,true,base)
     for(const shape of (layer as SectionLayer).section??[])polygon(shape,top,snow?'#aab0a6':'#747e73','#2f423b',k*.14)
     for(const shape of roofs)paving(p,top,true,shape)
    }
   }
   if(group){
    tools.vehicleOccluders?.push(...outside)
    for(const {layer,faces:parts} of faces)group.members.push({layer,walls:closed?parts.front:parts.all})
    // At a common screen pixel a roof at the top of a storey is closer
    // than every wall point of that slab, even in a different building.
    // Paint the genuine connected opaque floors together, not whole stacks.
    if(stackIndex===group.last)for(const slab of partySlabs(scene,group.members,signs)){
     for(const {layer,wall:s} of slab.walls)wall(layer.plan,s,false,true,layer.base)
     for(const layer of slab.roofs)for(const shape of layer.roofs)paving(layer.plan,layer.top,true,shape)
    }
   }else if(occluding.has(family.id))fadedExteriors.push(()=>multistorey?compositeStack(.28,paint):fadeOccupied(primary,paint))
   else{
    if(section&&footPoint){
     // Solid retained mass, never a global glass ghost; register the very
     // same visible top sections with the established world/object masks.
     // A local own-foot cut doesn't give hidden vehicles/actors new access.
     tools.vehicleOccluders?.push(...section.layers.map(sectionOccluder))
     if(section.local){
      const reveal=footReveal(footPoint,xy,k),screen=outside.reduce((a,l)=>{const b=l.screen!;return {left:Math.min(a.left,b.left),right:Math.max(a.right,b.right),top:Math.min(a.top,b.top),bottom:Math.max(a.bottom,b.bottom)}},{left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity})
      if(revealOverlaps(reveal,screen))compositeStack(1,paint,reveal,screen,'rotline.footExteriorReveal');else paint()
     }else paint()
     continue
    }
    if(!obscures)tools.vehicleOccluders?.push(...outside)
    const local=obscures&&tools.occupiedVehicleReveal?(occupiedReveal??=tools.occupiedVehicleReveal()):undefined
    const reveal=local&&outside.some(layer=>layer.screen&&revealOverlaps(local,layer.screen))?local:undefined
    const slice=reveal?outside.reduce((a,l)=>{const b=l.screen!;return {left:Math.min(a.left,b.left),right:Math.max(a.right,b.right),top:Math.min(a.top,b.top),bottom:Math.max(a.bottom,b.bottom)}},{left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity}):undefined
    if(obscures&&(multistorey||reveal))compositeStack(.48,paint,reveal,slice)
    else{c.save();if(obscures)c.globalAlpha=.48;paint();c.restore()}
   }
  }
  // Building functions belong to the map and native contextual UI, not hovering text over a real roof.
 }
 // Only the actual authored floor drawn above is protected; existing
 // non-interior/cabin/outdoor fade and all normal depth/masks stay exact.
 // Preserve existing exact outside blend and restore only the occupied
 // floor under the late pass, not individual neighbor facade parts.
 if(fadedExteriors.length&&home&&homeScreen&&w.geo?.interiors&&layoutMap(scene).results.get(home.id)?.floor)
  protectOccupiedFloor(c,home.shape,xy,homeScreen,()=>{for(const paint of fadedExteriors)paint()})
 else for(const paint of fadedExteriors)paint()
}
