import {around,distance,type XY} from './spatial.ts'
import {distance2} from './shape.ts'
import {blocking,type Scene,type GeoWorld,type Position} from './scene.ts'
import {roadHeadlightPoint,roadHeadlightStrength,type RoadLampSide,type RoadHeadlightRead} from './road-headlights.ts'
import type {RoadVehicle} from './road-vehicle-state.ts'
import type {Beam} from './daylight.ts'
export type RayWall={a:XY,b:XY,id:string}
type Origin=XY&{height:number}
export type RoadBeam={origin:Origin,ends:XY[],far:XY,strength:number}
const spread=.27,rad=Math.PI*2
const relative=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))
const cross=(ax:number,ay:number,bx:number,by:number)=>ax*by-ay*bx
/** Bounded actual ray-to-wall intersection. Include blocking wall
 * corner directions, not only a fixed triangle that leaks behind edges. */
export function traceHeadlight(origin:Origin,yaw:number,strength:number,walls:readonly RayWall[]):RoadBeam{
 return traceLightFan(origin,yaw,13+7*strength,spread,strength,walls)
}
/** Same bounded native ray kernel; configurable only for the player light.
 * Headlights keep exactly the historical arithmetic, angle order and result. */
export function traceLightFan(origin:Origin,yaw:number,range:number,spread:number,strength:number,walls:readonly RayWall[]):RoadBeam{
 const angles=[-spread,-spread*.75,-spread*.50,-spread*.25,0,spread*.25,spread*.50,spread*.75,spread],edgeAngles:number[]=[]
 for(const w of walls)for(const p of [w.a,w.b]){const a=relative(Math.atan2(p.y-origin.y,p.x-origin.x),yaw);if(Math.abs(a)<spread){edgeAngles.push(Math.max(-spread,a-.0002),a,Math.min(spread,a+.0002))}}
 // Rare dense wall cluster: conservative nearest-wall range instead of an
 // unbounded visibility polygon or skipping opaque wall corners.
 let cap=range;if(edgeAngles.length>84){for(const w of walls)cap=Math.min(cap,Math.max(0,Math.sqrt(distance2(origin,w.a,w.b))-.05))}
 else angles.push(...edgeAngles)
 angles.sort((a,b)=>a-b)
 const ends:XY[]=[];let last=-Infinity
 for(const a of angles){if(a-last<.00005)continue;last=a;const dx=Math.cos(yaw+a),dy=Math.sin(yaw+a);let t=cap
  for(const w of walls){const ex=w.b.x-w.a.x,ey=w.b.y-w.a.y,ax=w.a.x-origin.x,ay=w.a.y-origin.y,den=cross(dx,dy,ex,ey);if(Math.abs(den)<1e-10)continue;const along=cross(ax,ay,ex,ey)/den,u=cross(ax,ay,dx,dy)/den;if(along>=0&&u>=-1e-8&&u<=1+1e-8)t=Math.min(t,Math.max(0,along-.035))}
  ends.push({x:origin.x+dx*t,y:origin.y+dy*t})
 }
 return {origin,ends,far:{x:origin.x+Math.cos(yaw)*range,y:origin.y+Math.sin(yaw)*range},strength}
}
/** Client-only exact stationary cache, max 24 genuine sources; current
 * blocking states checked on every call, no stale door or window geometry. */
export function makeVehicleHeadlightArt(){let prior:Scene|undefined;const cached=new Map<string,{key:string,beam:RoadBeam}>()
 return (scene:Scene,w:GeoWorld,id:string,origin:Position&{height:number},yaw:number,strength:number,xy:(x:number,y:number,h?:number)=>number[]):Beam|undefined=>{
  if(!strength)return;if(scene!==prior){cached.clear();prior=scene}
  const range=13+7*strength,level=origin.level??0,wall=origin.track&&origin.track.deck!==0?[]:scene.walls.query(around(origin,range+.1)).filter(s=>s.level===level&&blocking(w,s,'hand',scene)),key=[origin.x,origin.y,yaw,level,origin.track?.deck??0,strength,wall.map(s=>s.id).join('|')].join(':');let entry=cached.get(id)
  if(!entry||entry.key!==key){entry={key,beam:traceHeadlight(origin,yaw,strength,wall)};if(cached.size>=24&&!cached.has(id))cached.delete(cached.keys().next().value!);cached.set(id,entry)}
  const q=entry.beam;return {origin:xy(q.origin.x,q.origin.y,q.origin.height),ends:q.ends.map(p=>xy(p.x,p.y)),far:xy(q.far.x,q.far.y),strength:q.strength}
 }
}

export function makeRoadHeadlightArt(project=makeVehicleHeadlightArt()){
 return (scene:Scene,w:GeoWorld,v:RoadVehicle,side:RoadLampSide,read:RoadHeadlightRead,xy:(x:number,y:number,h?:number)=>number[]):Beam|undefined=>project(scene,w,v.id+'/'+side,roadHeadlightPoint(v,side),v.yaw,roadHeadlightStrength(read,side),xy)
}
