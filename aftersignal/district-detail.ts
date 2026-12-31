/** Original, metric, client-only details for the existing district geometry.
 * No generated solid, collision, entrance, item or server state. */
import type {Plan,Scene} from './worldgen/scene.ts'
import {around,distance,byId,between,grow,type XY} from './worldgen/spatial.ts'
import {inShape,nearest,lerp,outlinePath,segmentDistance2,clearance,axis,orientedBox,shapeBounds} from './worldgen/shape.ts'
import {occupiesRoad} from './worldgen/roads.ts'
export type RoofClass='home'|'industry'|'civic'|'market'|'rural'|'ordinary'
const classes:Record<string,RoofClass>={
 house:'home',detached:'home',apartments:'home',terrace:'home',hotel:'home',
 warehouse:'industry',industrial:'industry',garage:'industry',car_repair:'industry',fuel:'industry',fire_station:'industry',
 hospital:'civic',clinic:'civic',ward:'civic',diagnostics:'civic',pharmacy:'civic',school:'civic',library:'civic',police:'civic',station:'civic',post_office:'civic',office:'civic',
 supermarket:'market',convenience:'market',shop:'market',restaurant:'market',laundry:'market',hardware:'market',sports_centre:'market',
 farm:'rural',barn:'rural',camp:'rural',pier:'rural'
}
export function roofClass(p:Pick<Plan,'kind'|'uses'>):RoofClass{
 const kind=p.uses.find(u=>Object.hasOwn(classes,u.kind))?.kind??p.kind
 return Object.hasOwn(classes,kind)?classes[kind]:'ordinary'
}
type Rect={a:XY,b:XY}
type Line={a:XY,b:XY}
type Fill={color:string,rects:Rect[]}
type Stroke={color:string,width:number,lines:Line[]}
type Raised={rect:Rect,height:number,top:string,side:string,grille?:boolean}
export type RoofDetail={kind:RoofClass,fills:Fill[],strokes:Stroke[],raised:Raised[],marks:number}
const roofs=new WeakMap<Plan,RoofDetail>()
/** Small bounded composition in real world coordinates, not tiles per metre.
 * Keep type/role legible at the actual zoom, never fabricate a larger outline. */
export function roofDetail(p:Plan):RoofDetail{
 const cached=roofs.get(p);if(cached)return cached
 const kind=roofClass(p),{left,right,bottom,top}=p.bounds
 const alongX=right-left>=top-bottom,L=Math.max(right-left,top-bottom),D=Math.min(right-left,top-bottom)
 const point=(u:number,v:number):XY=>alongX?{x:left+u*L,y:bottom+v*D}:{x:left+v*D,y:bottom+u*L}
 const fills:Fill[]=[],strokes:Stroke[]=[],raised:Raised[]=[]
 const rect=(u:number,v:number,w:number,h:number):Rect=>({a:point(u,v),b:point(u+w,v+h)})
 const line=(u:number,v:number,x:number,y:number):Line=>({a:point(u,v),b:point(x,y)})
 const bands=(color:string,width:number,lines:Line[])=>{if(lines.length)strokes.push({color,width,lines})}
 const patches=(color:string,rects:Rect[])=>{if(rects.length)fills.push({color,rects})}
 const inside=(r:Rect)=>{
  const {a,b}=r
  return [a,b,{x:a.x,y:b.y},{x:b.x,y:a.y},lerp(a,b,.5)].every(q=>inShape(q,p.shape)&&clearance(q,p.shape)>.08)
 }
 if(L>=1.8&&D>=1.35){
  if(kind==='home'||kind==='rural'){
   patches('#263f3b35',[rect(0,.5,1,.5)])
   patches('#e2cfad18',[rect(0,0,1,.5)])
   const rows=Math.min(12,Math.max(3,Math.floor(D/(kind==='rural'?1:.58))))
   bands('#21353466',.055,Array.from({length:rows-1},(_,i)=>line(0,(i+1)/rows,1,(i+1)/rows)))
   const joints:Line[]=[]
   for(let i=0;i<rows;i++){
    const u=i%2?.33:.63
    joints.push(line(u,i/rows,u,(i+1)/rows))
    if(L>11)joints.push(line(i%2?.77:.21,i/rows,i%2?.77:.21,(i+1)/rows))
   }
   bands('#2436334a',.045,joints)
   bands('#cdbb936d',.13,[line(.02,.5,.98,.5)])
   if(L>6&&D>3){
    const vent=rect(.22,.26,.085,.16)
    if(inside(vent)){patches('#263632b0',[vent]);raised.push({rect:rect(.23,.27,.06,.12),height:.25,top:'#aba18a',side:'#515e53'})}
   }
  }else if(kind==='industry'){
   patches('#213a3b2b',[rect(.04,.04,.92,.92)])
   const ribs=Math.min(16,Math.max(4,Math.floor(D/.65)))
   bands('#293b3b91',.075,Array.from({length:ribs},(_,i)=>line(.02,(i+.5)/ribs,.98,(i+.5)/ribs)))
   if(L>5&&D>3){
    const glass=[rect(.13,.33,.29,.17),rect(.57,.33,.29,.17)].filter(inside)
    patches('#243c42c7',glass)
    const strips=[rect(.15,.35,.25,.12),rect(.59,.35,.25,.12)].filter(inside)
    for(const r of strips)raised.push({rect:r,height:.12,top:'#71918f',side:'#34494a'})
    bands('#bfc3ad9c',.06,[line(.02,.09,.98,.09),line(.02,.91,.98,.91)])
   }
  }else if(kind==='civic'||kind==='market'){
   patches('#2639362a',[rect(.07,.08,.86,.84)])
   bands('#d2c8a47a',.11,[line(.04,.08,.96,.08),line(.04,.92,.96,.92),line(.04,.08,.04,.92),line(.96,.08,.96,.92)])
   const segments=Math.min(8,Math.max(2,Math.floor(L/2.5)))
   bands('#243e3c36',.055,Array.from({length:segments-1},(_,i)=>line((i+1)/segments,.09,(i+1)/segments,.91)))
   if(L>4&&D>2.8){
    const equipment=[rect(.18,.22,.15,.23),rect(.62,.54,.18,.22)].filter(inside)
    patches('#233535a8',equipment)
    const tops=[rect(.19,.23,.12,.17),rect(.63,.55,.15,.16)].filter(inside)
    for(const r of tops)raised.push({rect:r,height:.23,top:'#a6a790',side:'#525f55',grille:true})
   }
   if(kind==='market')patches('#a887506f',[rect(.03,.14,.94,.10)])
  }else{
   bands('#263c3a69',.055,[line(.1,.33,.9,.33),line(.1,.66,.9,.66)])
   bands('#c6bc9d54',.07,[line(.06,.12,.94,.12),line(.06,.88,.94,.88)])
  }
  if(p.kind==='abandoned'||p.history==='accident'){
   for(const r of [rect(.69,.13,.13,.19),rect(.31,.64,.18,.12)].filter(inside))patches('#443d3388',[r])
  }
 }
 const value={kind,fills,strokes,raised,marks:raised.length+fills.reduce((n,f)=>n+f.rects.length,0)+strokes.reduce((n,s)=>n+s.lines.length,0)}
 roofs.set(p,value);return value
}
type Project=(x:number,y:number,h?:number)=>number[]
export function paintRoofDetail(c:CanvasRenderingContext2D,p:Plan,xy:Project,k:number,h=3.1){
 const design=roofDetail(p)
 c.save()
 outlinePath(c,p.shape,(x,y)=>xy(x,y,h));c.clip('evenodd')
 const add=(q:XY,move:boolean)=>{const [x,y]=xy(q.x,q.y,h);if(move)c.moveTo(x,y);else c.lineTo(x,y)}
 for(const fill of design.fills){
  c.beginPath()
  for(const {a,b} of fill.rects){
   add(a,true);add({x:a.x,y:b.y},false);add(b,false);add({x:b.x,y:a.y},false);c.closePath()
  }
  c.fillStyle=fill.color;c.fill()
 }
 c.lineCap='butt'
 for(const stroke of design.strokes){
  c.beginPath()
  for(const {a,b} of stroke.lines){add(a,true);add(b,false)}
  c.strokeStyle=stroke.color;c.lineWidth=Math.max(.65,k*stroke.width);c.stroke()
 }
 // The projection has four camera quadrants. Each roof family uses the
 // same material for its small, disjoint fixtures; batch both near faces
 // and the tops into three fill calls instead of sorting every box.
 if(design.raised.length){
  const y0=xy(0,0,h)[1],nearX=xy(1,0,h)[1]>=y0,nearY=xy(0,1,h)[1]>=y0
  const projected=design.raised.map(fixture=>{
   const {a,b}=fixture.rect,high=h+fixture.height
   const p0=xy(a.x,a.y,h),p1=xy(b.x,a.y,h),p2=xy(b.x,b.y,h),p3=xy(a.x,b.y,h)
   const q0=xy(a.x,a.y,high),q1=xy(b.x,a.y,high),q2=xy(b.x,b.y,high),q3=xy(a.x,b.y,high)
   return {sideX:nearX?[p1,p2,q2,q1]:[p0,p3,q3,q0],sideY:nearY?[p3,p2,q2,q3]:[p0,p1,q1,q0],
    top:[q0,q1,q2,q3],grille:fixture.grille}
  })
  for(const [part,color] of [['sideX',design.raised[0].side],['sideY','#394946'],['top',design.raised[0].top]] as const){
   c.beginPath()
   for(const v of projected){
    const [a,...rest]=v[part];c.moveTo(a[0],a[1]);for(const [x,y] of rest)c.lineTo(x,y);c.closePath()
   }
   c.fillStyle=color;c.fill()
  }
  if(projected.some(v=>v.grille)){
   c.beginPath()
   for(const v of projected)if(v.grille){
    const [q0,q1,q2,q3]=v.top
    for(const t of [.28,.5,.72]){
     const lx=q0[0]+(q3[0]-q0[0])*t,ly=q0[1]+(q3[1]-q0[1])*t
     const rx=q1[0]+(q2[0]-q1[0])*t,ry=q1[1]+(q2[1]-q1[1])*t
     c.moveTo(lx+(rx-lx)*.14,ly+(ry-ly)*.14);c.lineTo(lx+(rx-lx)*.86,ly+(ry-ly)*.86)
    }
   }
   c.strokeStyle='#465650';c.lineWidth=Math.max(.7,k*.055);c.stroke()
  }
 }
 c.restore()
}
/** Role-specific, subtle material banding on the actual exterior wall segment.
 * Only painted detail; the existing door/window/occlusion geometry stays. */
export function paintFacadeDetail(c:CanvasRenderingContext2D,p:Plan,a:XY,b:XY,h:number,xy:Project,k:number){
 if(h<1.28)return
 const kind=roofClass(p),length=distance(a,b)
 if(length<.35)return
 const point=(t:number,z:number)=>{const q=lerp(a,b,t);return xy(q.x,q.y,z)}
 const band=(lo:number,hi:number,col:string)=>{
  hi=Math.min(h,hi);if(hi<=lo)return
  c.beginPath();for(const [x,y] of [point(0,lo),point(1,lo),point(1,hi),point(0,hi)])c.lineTo(x,y)
  c.closePath();c.fillStyle=col;c.fill()
 }
 const marks: [number,number,number,number][]=[]
 if(kind==='home'||kind==='rural'){
  band(.26,.64,'#45504750')
  for(const z of [.77,1.31,1.85,2.39])if(z<h)marks.push([0,z,1,z])
 }else if(kind==='industry'){
  band(.26,.57,'#344b493c')
  const n=Math.min(6,Math.max(1,Math.floor(length/.85)))
  for(let i=1;i<n;i++)marks.push([i/n,.58,i/n,h-.1])
 }else if(kind==='civic'){
  band(.31,.50,'#3e5b5c72');band(1.02,1.16,'#4d6d6c6b')
  marks.push([0,Math.min(h-.08,2.28),1,Math.min(h-.08,2.28)])
 }else if(kind==='market'){
  band(2.48,2.75,'#946f416d');band(.30,.48,'#5e544b6b')
  marks.push([0,Math.min(h-.08,2.45),1,Math.min(h-.08,2.45)])
 }
 if(marks.length){
  c.beginPath()
  for(const [t0,z0,t1,z1] of marks){
   const [x,y]=point(t0,z0),[u,v]=point(t1,z1);c.moveTo(x,y);c.lineTo(u,v)
  }
  c.strokeStyle='#243a3a47';c.lineWidth=Math.max(.65,k*.045);c.stroke()
 }
}
const approachStyles={
 home:{base:'#655f4e',top:'#97907a',width:.50},industry:{base:'#65665a',top:'#85877a',width:.62},
 civic:{base:'#636d65',top:'#9ca69a',width:.60},market:{base:'#645c4e',top:'#9e8e73',width:.58},
 rural:{base:'#585744',top:'#887e60',width:.48},ordinary:{base:'#646354',top:'#888673',width:.50}
} as const
export type Approach={points:XY[],road:string,kind:RoofClass,apron?:XY[]}
const approaches=new WeakMap<Scene,WeakMap<Plan,Approach|null>>()
/** Honest approach markings only. The caller supplies the real existing
 * geometry predicate, and this module never changes or stores authority. */
export function approachFor(scene:Scene,p:Plan,valid:(a:XY,b:XY)=>boolean):Approach|undefined{
 let cache=approaches.get(scene)
 if(!cache){cache=new WeakMap();approaches.set(scene,cache)}
 if(cache.has(p))return cache.get(p)??undefined
 const skip=()=>{cache!.set(p,null);return undefined}
 const a=p.approach,door=p.walls.find(e=>e.id===p.entry)
 if(!a||!door||!p.usable||p.level!==0||p.kind==='abandoned')return skip()
 const lanes=scene.roads.query(around(a,12)).filter(r=>r.level===0&&r.foot&&!r.bridge&&!r.tunnel)
 const choices=lanes.map(r=>({r,q:nearest(a,r)})).sort((x,y)=>distance(a,x.q)-distance(a,y.q)||byId(x.r,y.r))
 for(const {r,q} of choices.slice(0,8)){
  const d=distance(a,q)
  if(d<=r.width/2+.5||d>12)continue
  const b=lerp(q,a,(r.width/2+.45)/d)
  if(!valid(a,b))continue
  // Do not paint across a second actual named road or inside a real footprint.
  if(scene.roads.query(grow(between(a,b),.35)).some(other=>other.id!==r.id&&other.level===0&&
   segmentDistance2(a,b,other.a,other.b)<(other.width/2+.25)**2))continue
  const centre=lerp(door.a,door.b,.5),stem=lerp(centre,a,Math.min(1,.52/Math.max(.52,distance(centre,a))))
  const points=distance(stem,a)>.16&&valid(stem,a)?[stem,a,b]:[a,b]
  const kind=roofClass(p),result:Approach={points,road:r.id,kind}
  // Small entrance pavement only if its complete outline has the existing
  // walking clearance. It is not a new loading bay, road or solid.
  const span=distance(a,b)
  if(span>1.25){
   const middle=lerp(a,b,.42/span),width=kind==='industry'?.85:kind==='civic'||kind==='market'?.72:.45
   const pad=orientedBox(middle,axis(a,b),.45,width),corners=pad[0].map(([x,y])=>({x,y}))
   const clearRoads=!scene.roads.query(grow(shapeBounds(pad),.24)).some(lane=>lane.level===0&&occupiesRoad(pad,lane,.24))
   if(clearRoads&&corners.every((q,i)=>valid(q,corners[(i+1)%corners.length]))&&
      valid(corners[0],corners[2])&&valid(corners[1],corners[3]))result.apron=corners
  }
  cache.set(p,result);return result
 }
 return skip()
}
/** Called on the existing overscanned static ground cache, in world-metre
 * transform. Flat markings fit the actual walking clearance and never
 * pretend to block an actor or form a new doorway. */
export function paintApproach(c:CanvasRenderingContext2D,v:Approach){
 const style=approachStyles[v.kind]
 c.save();c.lineCap='round';c.lineJoin='round'
 if(v.apron){
  c.beginPath();for(const q of v.apron)c.lineTo(q.x,q.y);c.closePath()
  c.fillStyle=style.top+'86';c.fill();c.strokeStyle=style.base;c.lineWidth=.065;c.stroke()
 }
 c.beginPath()
 v.points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y))
 c.strokeStyle=style.base;c.lineWidth=style.width;c.stroke()
 c.strokeStyle=style.top;c.lineWidth=style.width*.79;c.stroke()
 if(v.kind==='civic'||v.kind==='market'||v.kind==='industry'){
  const [a,b]=v.points.slice(-2),d=distance(a,b)
  if(d>.15){
   const dx=-(b.y-a.y)/d,dy=(b.x-a.x)/d
   c.beginPath()
   for(let i=.45;i<d-.25;i+=.8){
    const q=lerp(a,b,i/d),r=style.width*.34
    c.moveTo(q.x+dx*r,q.y+dy*r);c.lineTo(q.x-dx*r,q.y-dy*r)
   }
   c.strokeStyle='#ded9b36b';c.lineWidth=.055;c.stroke()
  }
 }
 c.restore()
}
export function entrySign(p:Plan){
 const primary=p.uses[0]?.kind??p.kind
 const medical=['hospital','clinic','ward','diagnostics','pharmacy'].includes(primary)
 if(primary==='police')return {colour:'#3e566e',glyph:'shield'}
 if(primary==='school'||primary==='library')return {colour:'#716b47',glyph:'book'}
 if(primary==='fuel')return {colour:'#766247',glyph:'pump'}
 if(primary==='fire_station')return {colour:'#845449',glyph:'flame'}
 return {
  civic:{colour:'#3c6567',glyph:medical?'cross':'bars'},industry:{colour:'#686046',glyph:'bars'},market:{colour:'#906f41',glyph:'awning'},
  rural:{colour:'#635844',glyph:'bars'},home:{colour:'#55594e',glyph:'none'},ordinary:{colour:'#55594e',glyph:'none'}
 }[roofClass(p)]
}
