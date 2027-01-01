import test from 'node:test'
import assert from 'node:assert/strict'
import {EventLane,eventLaneReader,eventLaneRequested,criticalPresentation,eventLaneMaxBatches,eventLaneMaxBytes} from '../network/event-lane.ts'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
import {newCues,type Cue} from '../sound/events.ts'
import type {PreparedContact} from '../sound/contact.ts'
const cue=(seq:number,t=seq,type='step'):Cue=>({seq,t,type,x:1,y:2,level:0})
const prep:PreparedContact={distance:2,radius:8,dx:1,dy:2,kind:'stepGrass',clear:true}
const state=(tick:number,ack=1,signature='same',projectiles=false,hp=100)=>({tick,ack,signature,projectiles,hp})
const gate=(tick:number,overrides:Partial<Parameters<EventLane['reason']>[0]>={})=>({...state(tick),criticalTick:1,privateScreen:false,...overrides})
test('explicit v1 negotiation; only exact continuous number replacements may coalesce',()=>{
 assert(eventLaneRequested(new URLSearchParams('snapshot=1&eventLane=1'),true))
 for(const q of ['eventLane=1','snapshot=1&eventLane=1&pose=1','snapshot=1&eventLane=1&flow=1','snapshot=1&eventLane=1&aoi=1'])assert(!eventLaneRequested(new URLSearchParams(q),true))
 assert(!eventLaneRequested(new URLSearchParams('snapshot=1&eventLane=1'),false))
 const replace=(path:string,value:unknown=1)=>({op:'replace',path,value})
 assert.equal(criticalPresentation(['/t','/eventSerial','/players/a/x','/players/a/hp','/players/a/vital/waterCost','/players/a/body/3/remaining','/mobs/9/strike/x','/roadVehicles/4/fuelMl','/sites/1/speed'].map(v=>replace(v))),false)
 for(const path of ['/players/a/vital/life','/players/a/vital/unsafeUntil','/players/a/body/3/episode','/players/a/job/until','/mobs/9/strike/start','/roadVehicles/4/driver','/roadVehicles/4/serviceOpen','/geo/changes/door','/campaign/fourthBed','/unrecognized'])assert(criticalPresentation([replace(path)]),path)
 assert(criticalPresentation([{op:'add',path:'/mobs/3/x',value:1}]))
 assert(criticalPresentation([replace('/players/a/hp',false)]))
})
test('actual last sent baseline, one-tick maximum, ACK/private/projectile and screen force, callback is local only',()=>{
 const lane=new EventLane()
 assert.equal(lane.reason(gate(1)),'initial')
 lane.sent(state(1));assert.equal(lane.reason(gate(2)),'coalesce')
 // Not marking a skipped state sent: its next exact frame is compulsory.
 assert.equal(lane.reason(gate(3)),'age')
 for(const [overrides,why] of [[{ack:2},'ack'],[{criticalTick:2},'critical'],[{signature:'hidden NPC now absent'},'private'],[{projectiles:true},'projectile'],[{privateScreen:true},'health'],[{hp:98.99},'health']] as const)
  assert.equal(lane.reason(gate(2,overrides)),why)
 lane.settled();assert.equal(lane.reason(gate(2)),'ready')
 lane.sent(state(2,1,'same',true));assert.equal(lane.reason(gate(3)),'projectile')
 lane.settled();lane.sent(state(3));assert.equal(lane.reason(gate(4,{criticalTick:4})),'critical','refresh/mandatory global critical')
})
test('reliable first observations, mutation-free prepared contact, authorized gaps vs packet gap, explicit bounded overflow',()=>{
 const lane=new EventLane(),read=eventLaneReader(),initial=[cue(4,4)]
 lane.initialize(initial);lane.sent(state(4));read.start(4,initial)
 let prepared=0
 const prepare=()=>{prepared++;return {...prep}}
 assert.equal(lane.collect(5,90,[...initial,cue(7,5,'hurt')],prepare,e=>e.type==='hurt').count,1)
 assert.equal(lane.collect(6,89,[cue(7,5,'hurt'),cue(11,6)],prepare,()=>false).count,1)
 assert.equal(lane.collect(7,89,[cue(7,5),cue(11,6)],prepare,()=>false).count,0)
 assert.equal(prepared,2);assert.equal(lane.cursor,11)
 const batch=JSON.parse(lane.take()!.packet),bad=structuredClone(batch)
 bad.eventBatches[0].seq=2;assert.equal(read.read(bad),undefined)
 const invalid=structuredClone(batch);invalid.eventBatches[0].contacts[0].cue.emitter='not public';assert.equal(read.read(invalid),undefined)
 const actual=read.read(batch)!;assert.equal(actual.length,2);assert.deepEqual(actual[0].contacts[0],{cue:cue(7,5,'hurt'),attacked:true,prepared:prep})
 assert.equal(actual[1].contacts[0].cue.seq,11,'private inaudible sequence gaps allowed')
 assert.equal(read.read(batch),undefined,'no batch replay')
 assert.equal(lane.queued,0);assert.equal(lane.bytes,0)
 const resumed=newCues(11);assert.deepEqual(resumed([cue(7),cue(11),cue(12)]),[cue(12)],'same recovery session does not replay known cue')
 for(let n=0;n<eventLaneMaxBatches;n++)assert(lane.collect(n+20,100,[cue(20+n)],prepare,()=>false).ok)
 assert(lane.bytes<=eventLaneMaxBytes);assert(!lane.collect(90,100,[cue(90)],prepare,()=>false).ok)
 assert.equal(lane.queued,eventLaneMaxBatches);assert.equal(lane.cursor,20+eventLaneMaxBatches-1,'overflow did not silently consume unseen cue')
})
test('lane metadata and the independent cue sequence survive actual RFC6902 skipped state and refresh',()=>{
 const room=roomSnapshots(),read=snapshotReader(),lane=new EventLane(),disc=eventLaneReader()
 const w=(t:number)=>({t,players:{a:{x:t,hp:100}},mobs:Array.from({length:50},(_,i)=>({uid:'z'+i,x:i,y:i,hp:100})),large:'x'.repeat(5000)})
 const prefix=(t:number)=>JSON.stringify(w(t)).slice(0,-1),wire=(raw:string,events:Cue[]=[])=>JSON.parse(raw+',"events":'+JSON.stringify(events)+',"eventLaneV1":1}')
 const s1=room.capture(prefix(1),1,true)!,initial=[cue(1)]
 assert.deepEqual(read.read(wire(s1.full,initial)),{...w(1),events:initial})
 lane.initialize(initial);lane.sent(state(1));disc.start(1,initial)
 room.capture(prefix(2),2,true,false,false,ops=>assert.equal(criticalPresentation(ops),false))
 assert.equal(lane.reason(gate(2)),'coalesce')
 lane.collect(2,100,[cue(2)],()=>prep,()=>false);assert.equal(disc.read(JSON.parse(lane.take()!.packet))![0].contacts[0].cue.seq,2)
 const s3=room.capture(prefix(3),3,true)!,alternate=s3.compactFor(1);assert(alternate)
 assert.deepEqual(read.read(wire(alternate)),{...w(3),events:[]})
 // Explicit full refresh reset only the state baseline, not the event reader.
 const s4=room.capture(prefix(4),4,true)!;assert.deepEqual(read.read(wire(s4.full)),{...w(4),events:[]})
 lane.collect(4,100,[cue(4)],()=>prep,()=>false);assert.equal(disc.read(JSON.parse(lane.take()!.packet))![0].contacts[0].cue.seq,4)
 const s5=room.capture(prefix(5),5,true)!;const malicious=wire(s5.compact!);malicious.snapshotPatch.push({op:'add',path:'/eventLaneV1',value:1})
 assert.equal(read.read(malicious),undefined)
})
