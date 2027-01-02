/** Draw-only real sector through one current exterior window. No observer,
 * visibility authority, new light or remembered room state. */
import clip from 'polygon-clipping'
import type {World} from '../sim.ts'
import {around,byId,distance,type XY} from './spatial.ts'
import {axis,distance2,inShape,leftNormal,offset,outlinePath,surface,type Pair,type Shape} from './shape.ts'
import {blocking,geometryRevision,onMap,planAt,pointOf,traversable,type Piece,type Plan,type Scene} from './scene.ts'
import {layoutMap,zoneAt} from '../interiors/layout.ts'
import {corners,unproject} from '../interiors/geometry.ts'
import {roomFinish} from '../interiors/finishes.ts'
import {exteriorWallFacing} from '../district-cut.ts'
import {inLivingView,livingViewCone} from '../infected/view-cone.ts'
import {makeFlashlightArt,flashlightRange} from './flashlight-art.ts'

export const windowPeekRange=8
type Project=(x:number,y:number,h?:number)=>number[]
export type WindowPeek={plan:Plan,pane:Piece,room:string,finish:string,shapes:Shape[],rays:number}
const pair=(p:XY):Pair=>[p.x,p.y]
const polygon=(p:XY[]):Shape=>[p.map(pair)]
function inward(plan:Plan,e:Piece){
 const q=pointOf(e),n=leftNormal(axis(e.a,e.b)),left=inShape(offset(q,n,.12),plan.shape),right=inShape(offset(q,n,-.12),plan.shape)
 return left===right?undefined:left?n:{x:-n.x,y:-n.y}
}
const paneMatch=(a:Piece,b:Piece)=>a.id===b.id&&a.a.x===b.a.x&&a.a.y===b.a.y&&a.b.x===b.b.x&&a.b.y===b.b.y
export const matchesWindowPeek=(value:WindowPeek|undefined,plan:Plan,e:Piece)=>!!value&&value.plan.id===plan.id&&paneMatch(value.pane,e)
export function makeWindowPeek(){
 const sight=makeFlashlightArt()
 let prior:{scene:Scene,w:World,x:number,y:number,yaw:number,aiming:boolean,rev:number,signs:string,value:WindowPeek|undefined}|undefined
 return (scene:Scene,w:World,p:World['players'][string],signs:XY)=>{
  const yaw=p.motion.yaw,rev=geometryRevision(w),key=signs.x+'/'+signs.y
  if(prior?.scene===scene&&prior.w===w&&prior.x===p.x&&prior.y===p.y&&prior.yaw===yaw&&prior.aiming===p.aiming&&prior.rev===rev&&prior.signs===key)return prior.value
  const finish=(value?:WindowPeek)=>{prior={scene,w,x:p.x,y:p.y,yaw,aiming:p.aiming,rev,signs:key,value};return value}
  if(!w.geo?.interiors||p.track||(p.level??0)!==0||p.vital.deceased||p.hp<=0||planAt(scene,p)||!onMap(scene,p,flashlightRange+.1))return finish()
  const cone=livingViewCone(p,yaw,p.aiming),near=scene.walls.query(around(p,windowPeekRange)).filter(e=>e.kind==='window'&&e.level===0&&distance2(p,e.a,e.b)<=windowPeekRange**2)
  if(near.length>64)return finish()
  // One nearest currently eligible aperture; no retry through many
  // hidden neighboring plans. Real material and view cone precede any LOS.
  const candidates=near.flatMap(e=>{
   const plan=scene.plans.get(e.owner),q=pointOf(e)
   return plan&&!blocking(w,e,'vision',scene)&&inLivingView(cone,{...q,level:0})&&exteriorWallFacing(plan,e,signs)?[{plan,e,q,d:distance(p,q)}]:[]
  }).sort((a,b)=>a.d-b.d||byId(a.e,b.e))
  const candidate=candidates[0];if(!candidate)return finish()
  const {plan,e,q}=candidate,n=inward(plan,e);if(!n||candidate.d>windowPeekRange)return finish()
  // A true native vision ray through the real pane is required, including
  // current closure and jamb geometry. If the normal native ray already
  // resolves this actual floor receipt, use it; never ask an importer or
  // prepare unrelated hidden floors for a presentation effect.
  const probe={...offset(q,n,.48),level:0}
  if(!inShape(probe,plan.shape)||!traversable(scene,w,p,probe,'vision'))return finish()
  const floor=layoutMap(scene).results.get(plan.id)?.floor
  if(floor?.architecture!==10)return finish()
  const pieces=(floor.facade??plan.walls).filter(s=>s.id===e.id&&s.kind==='window'&&!blocking(w,s,'vision',scene)&&exteriorWallFacing(plan,s,signs))
  const pane=pieces.sort((a,b)=>distance2(p,a.a,a.b)-distance2(p,b.a,b.b))[0];if(!pane)return finish()
  const m=pointOf(pane),normal=inward(plan,pane);if(!normal||!inLivingView(cone,{...m,level:0}))return finish()
  const through={...offset(m,normal,.48),level:0}
  if(!inShape(through,plan.shape)||!traversable(scene,w,p,through,'vision'))return finish()
  const room=zoneAt(floor,through),regions=room.regions
  if(!regions?.length||regions.length>48)return finish()
  const cast=sight.cast(scene,w,p,Math.atan2(m.y-p.y,m.x-p.x))
  if(!cast||cast.cast.ends.length<3)return finish()
  const extend=(v:XY)=>{const d=distance(p,v);return d>.05?{x:p.x+(v.x-p.x)*flashlightRange/d,y:p.y+(v.y-p.y)*flashlightRange/d}:undefined}
  // A narrow sub-pane wedge, preserving real jambs. Actual fan already
  // includes opaque wall/fixture corners and current blocking semantics.
  const aa=extend({x:pane.a.x+(pane.b.x-pane.a.x)*.08,y:pane.a.y+(pane.b.y-pane.a.y)*.08}),bb=extend({x:pane.a.x+(pane.b.x-pane.a.x)*.92,y:pane.a.y+(pane.b.y-pane.a.y)*.92})
  if(!aa||!bb)return finish()
  const fan=polygon([p,...cast.cast.ends]),wedge=polygon([p,aa,bb]),shapes:Shape[]=[]
  try{const view=clip.intersection(fan,wedge,plan.shape)
   if(!view.length)return finish()
   for(const region of regions){const actual=polygon(corners(region).map(v=>unproject(floor.frame,v)))
    for(const shape of clip.intersection(actual,view))if(surface(shape)>1e-5)shapes.push(shape)
   }
  }catch{return finish()}
  return finish(shapes.length?{plan,pane,room:room.id,finish:roomFinish(room).floor,shapes,rays:cast.cast.ends.length}:undefined)
 }
}
/** Exact projected aperture – only the already traced, real native
 * floor polygons are composited inside it. No fake interior decal. */
export function windowPaneRing(e:Piece,xy:Project):Pair[]{
 const a={x:e.a.x+(e.b.x-e.a.x)*.06,y:e.a.y+(e.b.y-e.a.y)*.06},b={x:e.a.x+(e.b.x-e.a.x)*.94,y:e.a.y+(e.b.y-e.a.y)*.94}
 return [xy(a.x,a.y,.97),xy(b.x,b.y,.97),xy(b.x,b.y,2.31),xy(a.x,a.y,2.31)].map(v=>[v[0],v[1]] as Pair)
}
export function projectedWindowArea(value:WindowPeek,xy:Project){
 const pane=[windowPaneRing(value.pane,xy)]
 let area=0
 try{for(const shape of value.shapes){const ground:Shape=shape.map(r=>r.map(([x,y])=>{const [u,v]=xy(x,y,0);return [u,v] as Pair}))
  area+=clip.intersection(ground,pane).reduce((n,s)=>n+surface(s),0)
 }}catch{return 0}
 return area
}
export function paintWindowPeek(c:CanvasRenderingContext2D,value:WindowPeek,xy:Project,open:boolean){
 c.save();c.beginPath();for(const [i,[x,y]] of windowPaneRing(value.pane,xy).entries()){if(i)c.lineTo(x,y);else c.moveTo(x,y)}c.closePath();c.clip()
 c.globalAlpha*=open?.86:.72
 for(const shape of value.shapes){outlinePath(c,shape,xy);c.fillStyle=value.finish;c.fill('evenodd')}
 c.restore()
}
