import test from 'node:test'
import assert from 'node:assert/strict'
import {naturalFleet} from './road-density-fixture.ts'
import {spawnHero,dist,visible,type Mob,type World} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {bindScene} from '../worldgen/scene.ts'
import {detect,createSenseRoster} from '../infected/perception.ts'
import {observeThreat,identifyMob} from '../characters/defence.ts'
import {practice} from '../characters/growth.ts'
import {inAnyVehicle,inMobVehicle,initialMobVehicleOccupants} from '../worldgen/van-seats.ts'
import {roadSeatCount,setRoadSeat} from '../worldgen/road-vehicle-state.ts'

// Accepted exact pre-change threat loop (only seating/no-op guard order).
function referenceThreat(w:World,m:Mob,focus?:string,players=Object.entries(w.players)){
 const uid=identifyMob(w,m)
 for(const [id,p] of players){
  if(!p.online||p.hp<=0||p.wake||inAnyVehicle(w,id))continue
  const entry=p.book.avoiding?.[uid]
  if(!entry&&focus!==id&&!(p.motion.crouch>.5))continue
  const d=dist(m,p)
  if(entry&&w.t-entry.at>400){delete p.book.avoiding![uid];continue}
  if(d<13&&visible(w,p,m)){
   if(!entry){if(focus===id||p.motion.crouch>.5)(p.book.avoiding??={})[uid]={at:w.t,x:p.x,y:p.y,seen:focus===id}}
   else if(focus===id)entry.seen=true
  }else if(entry&&(d>14||!visible(w,p,m,false))&&dist(p,entry)>=4){
   delete p.book.avoiding![uid]
   if(!entry.seen)practice(w,id,{skill:'stealth',op:'elude',object:uid,source:'Обход угрозы'})
  }
 }
}
test('exact mob-pass negative seat membership retains live unseating and all dense/dispersed sight and threat state',()=>{
 const {world:w,scene}=naturalFleet(),ids=Array.from({length:64},(_,i)=>'seat-proof-'+i)
 assert.ok(w.roadVehicles&&w.roadVehicles.length>=4)
 const centre=w.sites[0]
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i);readyActor(w,id)
  Object.assign(p,{x:centre.x+(i%8-4)*1.6,y:centre.y+(Math.floor(i/8)-4)*1.6,level:i%19===0?1:0,online:i%11!==0})
  p.motion.crouch=i%3===0?1:0
 }
 // These are test-only seat claims, using the exact native seat IDs from
 // real body prototypes, not a new game boarding/teleport path.
 w.driver=ids[0];w.vanPassengers=[ids[1],ids[2]]
 let next=3
 for(const v of w.roadVehicles)for(let s=0;s<roadSeatCount(v)&&next<36;s++)setRoadSeat(v,s,ids[next++])
 const occupied=initialMobVehicleOccupants(w)
 assert.equal(occupied.size,next);assert.ok(occupied.size>=8)
 for(const id of ids)assert.equal(inMobVehicle(w,id,occupied),inAnyVehicle(w,id))
 const first=w.roadVehicles[0],driver=first.driver
 let reads=0
 const lookup={driver:w.driver,vanPassengers:w.vanPassengers,get roadVehicles(){reads++;return w.roadVehicles}}
 const proof=initialMobVehicleOccupants(lookup),before=reads
 for(let i=0;i<120;i++)for(const id of ids.slice(next))assert.equal(inMobVehicle(lookup,id,proof),false)
 assert.equal(reads,before,'initially on-foot candidates never scan road vehicle array')
 assert.equal(inMobVehicle(lookup,driver,proof),true);assert.ok(reads>before,'initially occupied still reads live seat')
 // Whole state comparison against original ordered unfiltered native loop:
 // dense and dispersed rosters, skipped-cell prior progress, wounded/offline,
 // live driver removal mid-pass, and rebuilt membership at next tick.
 const old=structuredClone(w);bindScene(old,scene)
 for(const dispersed of [false,true]){
  for(const [i,id] of ids.entries())for(const ww of [w,old]){
   const p=ww.players[id]
   Object.assign(p,{x:centre.x+(i%8-4)*(dispersed?13:1.6),y:centre.y+(Math.floor(i/8)-4)*(dispersed?13:1.6),level:i%19===0?1:0})
   p.book.avoiding={z:{at:1,x:p.x-6,y:p.y,seen:i%2===0}}
  }
  for(const tick of [0,1,6000,6001,6002]){
   old.t=w.t=tick
   // Boarding is between passes (authoritative new input); none during pass.
   if(tick===0){first.driver=driver;old.roadVehicles![0].driver=driver;w.driver=old.driver=ids[0]}
   const a=Object.entries(w.players),b=Object.entries(old.players),indexed=createSenseRoster(a),baseline=createSenseRoster(b),set=initialMobVehicleOccupants(w)
   if(dispersed)assert.ok(indexed)
   const seeds=Object.fromEntries(ids.filter((_,i)=>i%3===0).map((id,i)=>[id,(i%3+1)*.12]))
   for(let i=0;i<8;i++){
    if(i===2){first.driver='';old.roadVehicles![0].driver='';w.driver=old.driver='';assert.equal(inMobVehicle(w,driver,set),false);assert.equal(inMobVehicle(w,ids[0],set),false)}
    if(i===4){w.players[ids[45]].hp=old.players[ids[45]].hp=0;w.players[ids[46]].online=old.players[ids[46]].online=false}
    const m:Mob={uid:'z',x:centre.x+i*4-12,y:centre.y+(i%2?7:-7),hp:100,cool:0,sight:{yaw:i*.7,progress:{...seeds,departed:.412}}}
    const ref=structuredClone(m)
    const f=detect(w,m,a,indexed,undefined,24,set),r=detect(old,ref,b,baseline,undefined,24)
    assert.equal(f,r);assert.deepEqual(m.sight,ref.sight,'exact live target, partial coverage/decay, last sight')
    const focus=i%3===0?ids[next+i]:f
    observeThreat(w,m,focus,a,set);referenceThreat(old,ref,focus,b)
    for(const id of ids){assert.deepEqual(w.players[id].book,old.players[id].book);assert.deepEqual(w.players[id].skills,old.players[id].skills)}
   }
  }
 }
 // New seat only after previous pass; rebuild, no persistent stale result.
 first.driver=ids[63];assert.equal(inMobVehicle(w,ids[63],initialMobVehicleOccupants(w)),true)
})
