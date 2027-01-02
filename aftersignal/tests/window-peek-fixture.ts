import assert from 'node:assert/strict'
import {district,spawnHero,clear,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {readyActor} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {change,localWalls,planAt,pointOf,blocking,type Position,type Plan,type Piece,type Scene} from '../worldgen/scene.ts'
import {axis,inShape,leftNormal,offset} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {camera} from './exterior-foot-section-fixture.ts'
import {makeWindowPeek,projectedWindowArea,type WindowPeek} from '../worldgen/window-peek.ts'
export const ids=['00000000-0000-4000-8000-000000000865','00000000-0000-4000-8000-000000000866'] as const
export const cameraSigns=(quarter:number)=>[{x:1,y:-1},{x:-1,y:-1},{x:-1,y:1},{x:1,y:1}][quarter%4]
type Fixture={plan:Plan,pane:Piece,start:Position,peer:Position,quarter:number,yaw:number,area:number,view:WindowPeek,curtain:string}
/** Actual V10 floor/physical pane from the existing mapped buildings.
 * Seek true world fan + real projected floor inside the existing pane,
 * and an actual native reachable unique physical curtain target. */
type Selection={plan:string,pane:string,start:Position,quarter:number}
type Candidate={world:World,scene:Scene,route:Omit<Fixture,'curtain'>}
export function windowPeekFixture(verify?:(v:Candidate)=>boolean,selected?:Selection){
 const scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene);world.mobs=[]
 for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);readyActor(world,id)}
 const p=world.players[ids[0]],other=world.players[ids[1]],peek=makeWindowPeek()
 let picked:Omit<Fixture,'curtain'>|undefined
 scan:for(const way of ['1056616220','1057614982','243055679','1057614987']){
  const plan=scene.plans.get('osm/way/'+way+'@0/0/0'),floor=floorOf(scene,plan);if(!plan||floor?.architecture!==10)continue
  paneLoop:for(const pane of floor.facade??plan.walls){
   let attempts=0
   if(pane.kind!=='window'||pane.interior||blocking(world,pane,'vision',scene)||distance(pane.a,pane.b)<.7)continue
   const mid=pointOf(pane),n=leftNormal(axis(pane.a,pane.b)),left=inShape(offset(mid,n,.15),plan.shape),right=inShape(offset(mid,n,-.15),plan.shape);if(left===right)continue
   const inward=left?n:{x:-n.x,y:-n.y}
   for(const away of [.8,1.05,1.25])for(const shift of [0,.16,-.16,.24,-.24]){
    const q={x:mid.x-inward.x*away-inward.y*shift,y:mid.y-inward.y*away+inward.x*shift,level:0}
    if(planAt(scene,q)||!clear(world,q)||distance(q,pane.a)>=1.35)continue
    const windows=localWalls(world,q).filter(e=>e.kind==='window'&&distance(q,e.a)<1.4)
    if(windows.length!==1||windows[0].id!==pane.id)continue
    const yaw=Math.atan2(mid.y-q.y,mid.x-q.x);Object.assign(p,q,{track:undefined});p.motion.yaw=yaw;p.aimYaw=p.weaponYaw=yaw
    const peer=[1,-1].map(s=>({x:q.x-inward.y*s*.8,y:q.y+inward.x*s*.8,level:0})).find(o=>!planAt(scene,o)&&clear(world,o));if(!peer)continue
    for(let quarter=0;quarter<4;quarter++){
     const view=peek(scene,world,p,cameraSigns(quarter));if(!view||view.plan.id!==plan.id||view.pane.id!==pane.id)continue
     const area=projectedWindowArea(view,camera(p,35,quarter));if(area<45)continue
     if(peek(scene,world,p,cameraSigns((quarter+2)%4)))continue
     const old=world.geo!.changes[pane.id],prior=old?{...old}:undefined;change(world,pane.id,{curtain:true});const covered=peek(scene,world,p,cameraSigns(quarter));change(world,pane.id,{curtain:false});if(prior)world.geo!.changes[pane.id]=prior;else delete world.geo!.changes[pane.id]
     if(covered)continue
     const route={plan,pane:view.pane,start:q,peer,quarter,yaw,area,view}
     if(selected&&(selected.plan!==plan.id||selected.pane!==view.pane.id||selected.start.x!==q.x||selected.start.y!==q.y||selected.quarter!==quarter))continue
     if(verify&&!verify({world,scene,route})){if(++attempts>=2)continue paneLoop;continue}
     picked=route;break scan
    }
   }
  }
 }
 assert(picked,'actual mapped V10 window has meaningful real projected floor and a native reachable curtain target')
 Object.assign(p,picked.start,{track:undefined});p.motion.yaw=picked.yaw;p.aimYaw=p.weaponYaw=picked.yaw;Object.assign(other,picked.peer,{track:undefined});const curtain=grant(world,ids[0],'home_03');assert(curtain)
 console.log('ROTLINE_Q13_WINDOW_FIXTURE '+JSON.stringify({plan:picked.plan.id,pane:picked.pane.id,room:picked.view.room,start:picked.start,quarter:picked.quarter,area:picked.area,rays:picked.view.rays}))
 return {world,scene,route:{...picked,curtain:curtain.id}}
}
