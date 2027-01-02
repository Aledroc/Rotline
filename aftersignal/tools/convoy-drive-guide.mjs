// Test-only ordinary eight-direction driving guide over the exact native
// road graph and original swept kernel. Never sends a position or modifies
// a vehicle; the browser uses its normal WASD and service brake.
import {distance} from '../worldgen/spatial.ts'
import {nearest,fraction} from '../worldgen/shape.ts'
import {carObstruction,onMap} from '../worldgen/scene.ts'
import {nextSurface,streetsOf} from '../worldgen/transport.ts'
import {roadPrototype} from '../worldgen/road-prototypes.ts'
import {advanceVan,normalizeYaw,vanFitsLane,vanPhysics} from '../worldgen/van-dynamics.ts'
import {hullOverlap,roadBounds} from '../worldgen/road-vehicle-state.ts'
import {roadDoorBlocksHull} from '../worldgen/road-door-geometry.ts'
export const guideWorld=(w,v)=>({geo:w.geo,blockGuide:q=>hullOverlap(q,bounds,w.sites[1],vanPhysics)||(w.roadVehicles??[]).some(a=>a.id!==v.id&&(hullOverlap(q,bounds,a,roadBounds(a))||roadDoorBlocksHull(a,q,bounds)))})
const model=roadPrototype('minivan'),bounds=model.bounds
const fixed=p=>({x:p.x,y:p.y,level:0})
export const keys=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1},{keys:['Space'],x:0,y:0,resist:true}]
export const vaduzCurb={x:929.570818292448,y:1007.1272167330031,yaw:2.254404327838973,level:0,speed:0,lane:'osm/way/30488068/2'}
export function roadGuide(scene,w,start,target=vaduzCurb){
 const net=streetsOf(scene),route=net.betweenPoints(start,target,{mode:'car',height:2.03,width:2.20,closed:new Set(w.geo?.blocked)},0,0,12,{endLane:target.lane,maxNodes:20000});if(!route)return
 const end=route.points.at(-1),before=route.points.slice(0,-1).reverse().find(p=>distance(p,end)>.1);if(!before)return
 const yaw=Math.atan2(end.y-before.y,end.x-before.x),points=[fixed(start),...route.points.map(fixed)]
 // Approach the actual lane edge gradually while aligned with road travel.
 // Last centreline segment may be short; preserve preceding native vertices.
 const ux=Math.cos(yaw),uy=Math.sin(yaw),along=p=>(end.x-p.x)*ux+(end.y-p.y)*uy,cross=p=>Math.abs((end.x-p.x)*uy-(end.y-p.y)*ux)
 let straight=distance(before,end),cut=points.length-2
 while(cut>1&&cross(points[cut-1])<.20&&along(points[cut-1])>straight){cut--;straight=along(points[cut])}
 const merge=Math.min(13,Math.max(3,straight-.20)),tail=Math.min(7,merge*.55),back={x:end.x-ux*merge,y:end.y-uy*merge,level:0},shoulder={x:target.x-ux*tail,y:target.y-uy*tail,level:0}
 while(points.length>2&&cross(points.at(-1))<.20&&along(points.at(-1))<merge)points.pop()
 points.push(back,shoulder,fixed(target));const clean=points.filter((p,i)=>!i||distance(p,points[i-1])>.08)
 const length=[0];for(let i=1;i<clean.length;i++)length.push(length[i-1]+distance(clean[i-1],clean[i]))
 return {route,points:clean,length,total:length.at(-1),progress:0,target,yaw}
}
function at(g,s){s=Math.max(0,Math.min(s,g.total));let i=1;while(i<g.length.length-1&&g.length[i]<s)i++;const a=g.points[i-1],b=g.points[i],u=(s-g.length[i-1])/(g.length[i]-g.length[i-1]);return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u}}
function project(g,p,prev){let best={s:prev,d:Infinity};for(let i=1;i<g.length.length;i++){
 if(g.length[i]<prev-4||g.length[i-1]>prev+24)continue;const a=g.points[i-1],b=g.points[i],u=Math.max(0,Math.min(1,fraction(p,a,b))),q={x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u},d=distance(p,q);if(d<best.d){best={s:g.length[i-1]+u*(g.length[i]-g.length[i-1]),d}}
 }return best}
function guard(scene,w,to,from){
 const track=nextSurface(scene,w,from,to,true,bounds.halfWidth);if(track===null)return
 if(track){const lane=streetsOf(scene).byLane.get(track.lane);if(!lane||!onMap(scene,to,Math.hypot(bounds.halfLength,bounds.halfWidth)+.09)||!vanFitsLane(to,lane,model.physics))return}
 else if(carObstruction(scene,to,{x:Math.cos(to.yaw),y:Math.sin(to.yaw)},bounds.halfLength,bounds.halfWidth))return
 // Exact native body SAT is supplied by the actual focus/browser fixture.
 if(w.blockGuide?.({...to,track}))return
 return {level:from.level??0,track}
}
export function predict(scene,w,v,input,ticks=6){let pose=v;for(let i=0;i<ticks;i++)pose=advanceVan(pose,input,(from,to)=>guard(scene,w,to,from),Math.max(3,model.speed*Math.max(.28,(v.condition??84)/100)),20,.85,undefined,model.physics,undefined,{terrain:'paved',wet:false,accel:1,brake:1,speed:1,coast:1,lateral:7},!!input.resist);return pose}
export function steerGuide(scene,w,g,v){
 const pr=project(g,v,g.progress);g.progress=Math.max(g.progress,pr.s);const remaining=g.total-g.progress,lane=streetsOf(scene).byLane.get(g.target.lane),atEnd=distance(v,g.target)<1.15&&Math.abs(Math.cos(v.yaw-g.yaw))>.965&&lane&&vanFitsLane(v,lane,model.physics)&&distance(v,nearest(v,lane))>=Math.max(.55,lane.width/2-bounds.halfWidth-1.10)
 if(atEnd)return {input:keys.at(-1),done:Math.abs(v.speed)<.04,progress:g.progress}
 const speed=Math.abs(v.speed),ahead=Math.min(remaining,Math.max(3,Math.min(8,3+speed*.65))),goal=at(g,g.progress+ahead),nearEnd=remaining<6
 const endDistance=distance(v,g.target),nearestGoal=nearEnd?{x:g.target.x+Math.cos(g.yaw)*2,y:g.target.y+Math.sin(g.yaw)*2}:goal,bearing=Math.atan2(nearestGoal.y-v.y,nearestGoal.x-v.x)
 // Brake before a significant path corner; actual controller still uses
 // native service brake and every swept pose. No forced speed or teleport.
 const ahead1=at(g,g.progress+Math.min(remaining,Math.max(2,speed*.45))),ahead2=at(g,g.progress+Math.min(remaining,Math.max(4,speed*1.1))),corner=Math.abs(normalizeYaw(Math.atan2(ahead2.y-ahead1.y,ahead2.x-ahead1.x)-Math.atan2(ahead1.y-v.y,ahead1.x-v.x)))
 if(speed>(nearEnd?Math.max(.7,Math.min(3,Math.sqrt(Math.max(0,endDistance-.55)*4))):corner>.6?3.5:corner>.35?5.5:Infinity))return {input:keys.at(-1),progress:g.progress}
 const scored=keys.slice(0,-1).map(input=>{const p=predict(scene,w,v,input,6),proj=project(g,p,g.progress),direction=p.yaw+(p.speed<0?Math.PI:0),heading=Math.abs(normalizeYaw(bearing-direction)),motion=distance(v,p),dist=distance(p,nearestGoal);return {input,p,score:dist+proj.d*.32+heading*(nearEnd?1.8:.68)-motion*.18+(motion<.02?3:0)+(proj.s<g.progress-1?1.5:0)}}).sort((a,b)=>a.score-b.score)
 return {input:scored[0].input,progress:g.progress}
}
