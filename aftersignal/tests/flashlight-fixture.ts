import assert from 'node:assert/strict'
import {district,spawnHero,clear,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf,zoneAt} from '../interiors/layout.ts'
import {change,planAt,pointOf,traversable,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {makeFlashlightArt} from '../worldgen/flashlight-art.ts'
import {grant} from '../inventory/actors.ts'
import {issue} from '../inventory/ledger.ts'
import {readyActor} from '../inventory/state.ts'
import {roomOptions} from '../interiors/actions.ts'
import type {Partition} from '../interiors/model.ts'
/** Actual current bundled Vaduz V10 floor, two real adjacent reachable
 * rooms, natural night. Isolated prior save, no door or pose code changed. */
export function flashlightFixture(ids:string[],lights:readonly string[]=[]){
 const scene=buildScene('osm-47.141,9.521~map'),w=district(scene.map.header.id,scene)
 w.mobs=[];delete w.settlement.day;w.t=(60-1100+1440)%1440*50
 assert.equal(scene.map.header.kind,'osm');assert.ok(!scene.map.header.testFixture)
 const art=makeFlashlightArt(),project=(x:number,y:number)=>[x,y]
 let picked:{door:Partition,origin:Position,peer:Position,probes:Position[],yaw:number,peerYaw:number,closed:number,open:number,peerOpen:number,plan:string}|undefined
 // Previously verified actual V10 home and office programs and actual
 // internal doors. No generated substitute/coordinate shift or fake walls.
 for(const way of ['1056616220','1057614982']){
  const plan=scene.plans.get('osm/way/'+way+'@0/0/0'),f=floorOf(scene,plan);if(!plan||!f)continue
  for(const door of f.walls){
   if(door.kind!=='door'||door.key||w.geo!.changes[door.id]?.broken)continue
   const m=pointOf(door),len=distance(door.a,door.b);if(len<.65)continue
   const nx=(door.b.y-door.a.y)/len,ny=-(door.b.x-door.a.x)/len
   for(const side of [1,-1]){
    const at=(d:number):Position=>({x:m.x+nx*d*side,y:m.y+ny*d*side,level:0})
    const origin=at(-1.04),peer=at(2.15),probes=[at(.8),at(1.2),at(1.55)].filter(q=>clear(w,q)&&planAt(scene,q)===plan)
    if(probes.length<2||!clear(w,origin)||!clear(w,peer)||planAt(scene,origin)!==plan||planAt(scene,peer)!==plan||zoneAt(f,origin).id===zoneAt(f,peer).id)continue
    const yaw=Math.atan2(m.y-origin.y,m.x-origin.x),peerYaw=Math.atan2(m.y-peer.y,m.x-peer.x)
    change(w,door.id,{open:false});const closed=art.project(scene,w,origin,yaw,project)
    if(!closed||closed.centreReach<.8||closed.centreReach>1.10||traversable(scene,w,origin,peer,'vision')||!traversable(scene,w,origin,{...m,level:0},'hand',door.id))continue
    change(w,door.id,{open:true});const open=art.project(scene,w,origin,yaw,project),peerOpen=art.project(scene,w,peer,peerYaw,project),visible=traversable(scene,w,origin,peer,'vision')
    change(w,door.id,{open:false});if(!open||!peerOpen||!visible||open.centreReach<3.0||peerOpen.centreReach<2.8)continue
    picked={door,origin,peer,probes,yaw,peerYaw,closed:closed.centreReach,open:open.centreReach,peerOpen:peerOpen.centreReach,plan:plan.id};break
   }
   if(picked)break
  }
  if(picked)break
 }
 assert.ok(picked,'actual mapped adjacent rooms with real unlocked door and physical centre ray')
 const {origin,peer,yaw,peerYaw,door}=picked,batteries:string[]=[],torches:string[]=[]
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,'mechanic',i);Object.assign(p,i?peer:origin);p.motion.yaw=i?peerYaw:yaw;p.weaponYaw=p.aimYaw=p.motion.yaw;readyActor(w,id)
  const kind=lights[i]??'power_13',battery=kind==='power_12'?'power_03':kind==='power_14'?'power_02':'power_01',torch=grant(w,id,kind),cell=issue(w.store!,torch,battery);cell.charge=100;torch.charge=100;batteries.push(cell.id);torches.push(torch.id);assert.ok(clear(w,p))
 }
 assert.ok(roomOptions(w,ids[0]).some(v=>v.subject===door.id&&v.op==='open'&&!v.reason),'actual authorized existing E door')
 console.log('ROTLINE_ACTUAL_FLASHLIGHT_FIXTURE '+JSON.stringify({...picked,door:door.id,region:w.region,tick:w.t,batteries,torches}))
 return {w,scene,...picked,torches,batteries}
}
