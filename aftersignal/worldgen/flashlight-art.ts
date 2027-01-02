/** Player's existing real flashlight, visual-only. Known current geometry
 * clips the fan; the server's sight/ownership and finite cell charge are
 * untouched. Never generate an unseen neighbouring interior for lighting. */
import {around,between,touches,type Bounds,type XY} from './spatial.ts'
import {distance2,edges} from './shape.ts'
import {blocking,geometryRevision,onMap,planAt,type Scene,type GeoWorld,type Position,type Plan} from './scene.ts'
import {layoutMap} from '../interiors/layout.ts'
import {corners,unproject} from '../interiors/geometry.ts'
import {palette} from '../interiors/presets.ts'
import type {Interior,Fixture,Partition} from '../interiors/model.ts'
import {traceLightFan,type RayWall,type RoadBeam} from './road-headlight-art.ts'
import type {TorchBeam} from './daylight.ts'
export const flashlightRange=16,flashlightCore=12*Math.PI/180,flashlightSpread=27*Math.PI/180
const maxWalls=320,cell=4,windowRadius=flashlightRange+cell
const relative=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
type InteriorRow={wall:RayWall,bounds:Bounds,partition?:Partition,fixture?:Fixture}
const interiors=new Map<Interior,InteriorRow[]>()
const unknownWalls=new Map<Plan,RayWall[]>()
function rowsFor(f:Interior){
 let rows=interiors.get(f);if(rows)return rows
 // Fail closed on pathological unknown or enormous geometry. Never store
 // a district-wide list or construct hidden interiors just for a lamp.
 if(f.walls.length+f.fixtures.length*4>1024)return
 rows=[]
 for(const p of f.walls)rows.push({wall:p,bounds:between(p.a,p.b),partition:p})
 for(const v of f.fixtures){
  if(palette[v.kind].height<1.38)continue
  const ring=corners(v.bounds).map(p=>unproject(f.frame,p))
  for(let i=0;i<ring.length;i++){const a=ring[i],b=ring[(i+1)%ring.length];rows.push({wall:{id:v.id+'/'+i,a,b},bounds:between(a,b),fixture:v})}
 }
 if(interiors.size>=16)interiors.delete(interiors.keys().next().value!);interiors.set(f,rows);return rows
}
function opaqueUnknown(p:Plan){let walls=unknownWalls.get(p);if(!walls){if(p.shape.reduce((n,r)=>n+r.length,0)>512)return;walls=edges(p.shape).map((w,i)=>({a:w.a,b:w.b,id:p.id+'/unknown/'+i}));if(unknownWalls.size>=32)unknownWalls.delete(unknownWalls.keys().next().value!);unknownWalls.set(p,walls)}return walls}
function interiorBlocks(w:GeoWorld,row:InteriorRow){
 const e=row.partition,v=row.fixture
 if(e){const patch=w.geo?.changes[e.id];return e.kind!=='arch'&&e.kind!=='glass'&&!patch?.broken&&(e.kind!=='door'||!patch?.open)}
 if(v){const patch=w.geo?.changes[v.id];return !patch?.broken&&!(v.kind==='partition'&&patch?.open)}
 return true
}
type Nearby={scene:Scene,level:number,key:string,plans:Plan[],walls:ReturnType<Scene['walls']['query']>}
export function makeFlashlightArt(){
 let near:Nearby|undefined,previous:{scene:Scene,w:GeoWorld,rev:number,x:number,y:number,level:number,yaw:number,cast:RoadBeam|undefined,wallCount:number}|undefined
 function cast(scene:Scene,w:GeoWorld,p:Position,yaw:number){
  if(p.track||!Number.isFinite(p.x+p.y+yaw)||!onMap(scene,p,flashlightRange+.1))return
  const level=p.level??0,rev=geometryRevision(w)
  if(previous?.scene===scene&&previous.w===w&&previous.rev===rev&&previous.x===p.x&&previous.y===p.y&&previous.level===level&&previous.yaw===yaw)return previous.cast?{cast:previous.cast,wallCount:previous.wallCount}:undefined
  const i=Math.floor(p.x/cell),j=Math.floor(p.y/cell),key=i+','+j
  if(!near||near.scene!==scene||near.level!==level||near.key!==key){
   const area=around({x:(i+.5)*cell,y:(j+.5)*cell},windowRadius)
   near={scene,level,key,plans:scene.index.query(area).filter(q=>q.level===level),walls:scene.walls.query(area).filter(q=>q.level===level)}
  }
  const area=around(p,flashlightRange+.1),rows:RayWall[]=[],known=new Set<string>(),state=w.geo?.interiors?layoutMap(scene):undefined,home=planAt(scene,p)
  const within=(a:XY,b:XY)=>distance2(p,a,b)<=(flashlightRange+.1)**2
  const add=(e:RayWall)=>{if(within(e.a,e.b))rows.push(e);return rows.length<=maxWalls}
  const finish=(beam?:RoadBeam)=>{previous={scene,w,rev,x:p.x,y:p.y,level,yaw,cast:beam,wallCount:rows.length};return beam?{cast:beam,wallCount:rows.length}:undefined}
  // Already-materialized real floors only. Opaque unknown facades are a
  // conservative visual fallback, not a new collision or visibility rule.
  for(const plan of near.plans){
   if(!touches(plan.bounds,area))continue
   const f=state?.results.get(plan.id)?.floor,interior=f&&rowsFor(f)
   if(interior){known.add(plan.id);for(const row of interior){if(touches(row.bounds,area)&&interiorBlocks(w,row)&&!add(row.wall))return finish()}}
   else {if(plan===home)return finish();const walls=opaqueUnknown(plan);if(!walls)return finish();for(const e of walls)if(!add(e))return finish()}
  }
  for(const e of near.walls){if(touches(e.bounds,area)&&(!scene.plans.has(e.owner)||known.has(e.owner)&&blocking(w,e,'vision',scene))&&!add(e))return finish()}
  return finish(traceLightFan({...p,height:0},yaw,flashlightRange,flashlightSpread,1,rows))
 }
 function project(scene:Scene,w:GeoWorld,p:Position,yaw:number,xy:(x:number,y:number,h?:number)=>number[]){
  const result=cast(scene,w,p,yaw);if(!result)return
  const q=result.cast,origin=xy(p.x,p.y),far=xy(q.far.x,q.far.y),centreAngle=Math.atan2(far[1]-origin[1],far[0]-origin[0])
  const projectedAngle=(offset:number)=>{const a=xy(p.x+Math.cos(yaw+offset)*flashlightRange,p.y+Math.sin(yaw+offset)*flashlightRange);return relative(Math.atan2(a[1]-origin[1],a[0]-origin[0]),centreAngle)}
  const angles=[{angle:projectedAngle(-flashlightSpread),alpha:0},{angle:projectedAngle(-flashlightCore),alpha:.96},{angle:0,alpha:1},{angle:projectedAngle(flashlightCore),alpha:.96},{angle:projectedAngle(flashlightSpread),alpha:0}].sort((a,b)=>a.angle-b.angle)
  const a=xy(p.x+1,p.y),b=xy(p.x,p.y+1),basis=[a[0]-origin[0],a[1]-origin[1],b[0]-origin[0],b[1]-origin[1],origin[0],origin[1]] as const
  const beam:TorchBeam={origin,ends:q.ends.map(e=>xy(e.x,e.y)),centreAngle,angles,basis,range:flashlightRange}
  // The actual centre ray is always among the native fixed samples. A
  // nearly collinear wall-corner insertion may replace it (≤.00005rad).
  let nearest=Infinity,centreReach=0
  for(const e of q.ends){const dx=e.x-p.x,dy=e.y-p.y,d=Math.abs(relative(Math.atan2(dy,dx),yaw));if(d<nearest){nearest=d;centreReach=Math.hypot(dx,dy)}}
  return {beam,centreReach,wallCount:result.wallCount,rays:q.ends.length,core:24,peripheral:54,range:flashlightRange,yaw}
 }
 return {cast,project}
}
