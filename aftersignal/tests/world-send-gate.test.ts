import test from 'node:test'
import assert from 'node:assert/strict'
import {WorldSendGate} from '../network/world-send-gate.ts'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
import type {Cue} from '../sound/events.ts'
const cue=(seq:number,t:number,x=seq):Cue=>({seq,t,x,y:5,level:0,type:'noise',cost:2})
const prefix=(t:number)=>JSON.stringify({t,players:{p:{x:t}},mobs:[{uid:'z',x:t}],padding:'native common immutable'.repeat(100)}).slice(0,-1)
const wire=(p:string,events:readonly Cue[])=>JSON.parse(p+',"events":'+JSON.stringify(events)+'}')

test('one local pending writer, retain exact audible cues and latest delta from actual sent base',()=>{
 const gate=new WorldSendGate(),room=roomSnapshots(),read=snapshotReader()
 const c1=cue(1,1),c2=cue(2,2),c3=cue(3,3),c4=cue(4,4)
 const s1=room.capture(prefix(1),1,true)!;let token=gate.queued(1,100,gate.packetCues([c1]))!;assert.equal(read.read(wire(s1.full,[c1]))!.t,1)
 assert.equal(gate.pending,token);assert.throws(()=>gate.queued(2,101,[]),/pending/)
 room.capture(prefix(2),2,true);assert.ok(gate.retain([c1,c2]))
 room.capture(prefix(3),3,true);assert.ok(gate.retain([c2,c3]))
 // Current position/visibility may differ; already observed cue stays exact.
 const actualNew=cue(3,3,300);assert.equal(gate.completed(token),true)
 const s4=room.capture(prefix(4),4,true)!,latest=s4.compactFor(1);assert.ok(latest)
 const cues=gate.packetCues([actualNew,c4]);assert.deepEqual(cues,[c2,c3,c4])
 const old=token;token=gate.queued(4,250,cues)!;assert.equal(gate.completed(old),false);assert.equal(gate.pending,token)
 const actual=read.read(wire(latest,cues))!;assert.equal(actual.t,4);assert.deepEqual(actual.players,{p:{x:4}});assert.deepEqual(actual.events,cues)
 assert.equal(gate.completed(token),true)
 assert.deepEqual(gate.packetCues([c4]),[c4],'normal active repeats unchanged; native reader dedup remains')
})
test('bounded cue overflow explicitly falls back to original send and loses no collected event',()=>{
 const gate=new WorldSendGate(2),token=gate.queued(1,0,[])!
 assert.ok(gate.retain([cue(1,2),cue(2,2)]))
 assert.equal(gate.retain([cue(3,3),cue(4,3)]),false);assert.equal(gate.enabled,false)
 const recovered=gate.packetCues([cue(3,3),cue(4,3)])
 assert.deepEqual(recovered.map(c=>c.seq),[1,2,3,4])
 assert.equal(gate.queued(3,60,recovered),undefined,'explicit old path, not unbounded retained frames')
 assert.equal(gate.completed(token),true);assert.deepEqual(gate.packetCues([cue(5,4)]),[cue(5,4)])
})

test('ordinary transient bypass retains pending callback token and exact previously audible cue',()=>{
 const gate=new WorldSendGate(),token=gate.queued(10,100,[cue(1,10)])!
 assert.ok(gate.retain([cue(2,11)]))
 const actual=gate.packetCues([cue(3,12)])
 assert.deepEqual(actual.map(c=>c.seq),[2,3])
 gate.ordinaryQueued(actual)
 assert.equal(gate.pending,token);assert.equal(gate.enabled,true)
 assert.equal(gate.completed(token),true)
 assert.deepEqual(gate.packetCues([cue(3,12),cue(4,13)]).map(c=>c.seq),[3,4])
})
