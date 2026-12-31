import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,tick} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {restore} from '../persistence.ts'
import {residentAt,residentSpeed,routineAt,residentStations,advanceResident} from '../community/resident.ts'
import {floorAt,traversable,change,isOpen,pointOf,planAt,type Position} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {distance2,segmentDistance2} from '../worldgen/shape.ts'
import {interiorPath} from '../interiors/navigation.ts'
import {roomOptions,useRoom,exactIntentOf,portalOptions} from '../interiors/actions.ts'
import {initialize} from '../inventory/state.ts'

const clock=(hour:number,minute=0)=>((hour*60+minute-1100+1440)%1440)*50
function fixture(){
 const scene=buildScene('training'),w=district('training',scene)
 w.mobs=[]
 const r=residentAt(w),stations=residentStations(w)
 assert.ok(r&&stations)
 return {w,scene,r,stations}
}
function talkPoint(w:ReturnType<typeof district>,scene:ReturnType<typeof buildScene>,p:Position){
 for(const radius of [1.05,1.25,.78])for(let i=0;i<16;i++){
  const a=i*Math.PI/8,q={x:p.x+Math.cos(a)*radius,y:p.y+Math.sin(a)*radius,level:p.level??0}
  if(planAt(scene,q)?.id===planAt(scene,p)?.id&&traversable(scene,w,q,q)&&traversable(scene,w,q,p,'hand'))return q
 }
 throw Error('No actual reachable talk spot')
}
const tickResident=(w:ReturnType<typeof district>)=>{w.t++;advanceResident(w)}
const idle={x:0,y:0,run:false,slow:false}
test('real fixture schedule, collision, one cached route and closed/locked gates',()=>{
 const {w,scene,r,stations}=fixture()
 assert.equal(r.station,'parts')
 assert.equal(routineAt(clock(9)),'work')
 assert.equal(routineAt(clock(17)),'parts')
 assert.equal(routineAt(clock(22)),'office')
 const f=floorAt(w,r)!
 const route=interiorPath(f,stations.parts.point,stations.office.point)!
 assert.ok(route.length>=2)
 const gate=f.walls.find(g=>g.kind==='door'&&route.slice(1).some((q,i)=>segmentDistance2(route[i],q,g.a,g.b)<.3**2))
 assert.ok(gate)
 // A keyed gate on an otherwise valid path is not a permission to open it.
 gate.key='test/key'
 w.t=clock(21)-1
 let last={x:r.x,y:r.y,level:r.level},walked=0,stopped=false,p95:number[]=[]
 for(let i=0;i<850;i++){
  const start=performance.now();tickResident(w);p95.push(performance.now()-start)
  assert.ok(distance(last,r)<=residentSpeed/20+1e-6,'no jump')
  assert.ok(traversable(scene,w,last,r,'walk'),'physical continuous step')
  last={x:r.x,y:r.y,level:r.level}
  if(r.motion.pace>0)walked++
  if(r.phase==='blocked'){stopped=true;break}
 }
 assert.ok(stopped&&walked>0)
 const blocked={x:r.x,y:r.y}
 for(let i=0;i<170;i++)tickResident(w)
 assert.deepEqual({x:r.x,y:r.y},blocked)
 assert.equal(isOpen(w,gate),false)
 assert.ok(!w.geo!.changes[gate.id]?.unlocked)
 // Actual unlock changes native passage revision and eventually permits movement.
 change(w,gate.id,{unlocked:true})
 let protectedClose=false
 const person=w.players.a=spawnHero(w,'mechanic')
 for(let i=0;i<750&&String(r.station)!=='office';i++){
  const start=performance.now();tickResident(w);p95.push(performance.now()-start)
  assert.ok(distance(last,r)<=residentSpeed/20+1e-6)
  assert.ok(traversable(scene,w,last,r,'walk'))
  if(!protectedClose&&isOpen(w,gate)&&distance2(r,gate.a,gate.b)<.39**2){
   Object.assign(person,talkPoint(w,scene,pointOf(gate)))
   const close:ReturnType<typeof portalOptions>[number]|undefined=portalOptions(w,'a',gate).find(o=>o.op==='close')
   if(close){assert.equal(close.reason,'Проход занят');protectedClose=true}
  }
  last={x:r.x,y:r.y,level:r.level}
 }
 assert.equal(r.station,'office');assert.equal(r.leg,undefined);assert.equal(r.phase,'working')
 assert.equal(protectedClose,true,'a player cannot close this door on the resident')
 assert.equal(w.sites[2].open,false,'external door not opened')
 assert.equal(stations.office.fixture.kind,'desk')
 p95.sort((a,b)=>a-b)
 console.log('resident route steps',walked,'tick p95 ms',p95[Math.floor(p95.length*.95)].toFixed(4),'max',p95.at(-1)!.toFixed(4))
})
test('actual contextual talk, moving checkpoint, exact restore and shared progress without inventory or story mutation',()=>{
 let {w,scene,r,stations}=fixture()
 const a=w.players.a=spawnHero(w,'mechanic'),b=w.players.b=spawnHero(w,'medic',1)
 Object.assign(a,talkPoint(w,scene,r))
 Object.assign(b,talkPoint(w,scene,stations.office.point))
 initialize(w)
 w.sent=true;w.campaign.supplies=2
 const before=JSON.stringify(w.store),progress=w.campaign.supplies,goal=w.campaign.won
 const talk=roomOptions(w,'a').find(o=>o.op==='resident-talk')
 assert.ok(talk)
 assert.equal(useRoom(w,'b',exactIntentOf(talk)),false,'remote talk rejected')
 assert.equal(useRoom(w,'a',exactIntentOf(talk)),true)
 assert.match(a.notice!.text,/Лев.*2 из 3.*бинт/)
 assert.equal(r.firstTalkAt,w.t)
 assert.equal(r.talkUntil,w.t+80)
 const prior={x:r.x,y:r.y}
 for(let i=0;i<20;i++)tickResident(w)
 assert.deepEqual({x:r.x,y:r.y},prior)
 assert.equal(JSON.stringify(w.store),before,'dialogue does not create items')
 assert.equal(w.campaign.supplies,progress);assert.equal(w.campaign.won,goal)
 w.t=clock(21)-1
 for(let i=0;i<70;i++)tickResident(w)
 assert.ok(r.leg)
 const saved=JSON.parse(JSON.stringify(w)),copy=JSON.parse(JSON.stringify(r))
 w=restore(saved,'training',scene);r=residentAt(w)!
 assert.equal(r.x,copy.x);assert.equal(r.y,copy.y)
 assert.deepEqual(r.leg,copy.leg)
 assert.equal(r.firstTalkAt,copy.firstTalkAt)
 assert.equal(r.motion.pace,0,'restart never guesses motion')
 for(let i=0;i<700&&r.leg;i++)tickResident(w)
 assert.equal(r.station,'office');assert.equal(r.leg,undefined)
 w.players.b.online=true
 const talk2=roomOptions(w,'b').find(o=>o.op==='resident-talk')
 assert.ok(talk2);assert.equal(useRoom(w,'b',exactIntentOf(talk2)),true)
 assert.match(w.players.b.notice!.text,/Лев.*дежурство.*2 из 3/)
 assert.equal(r.firstTalkAt,copy.firstTalkAt)
 // This actor acts in free mode before any global signal. Normal tick is wiring.
 w.sent=false;w.t=clock(8)-1;w.mobs=[]
 w.players.b.online=true
 tick(w,new Map([['b',idle]]))
 assert.equal(r.talkUntil<=w.t,true)
 assert.equal(residentAt(w)?.leg?.to,'work')
})

