import assert from 'node:assert/strict'
import test from 'node:test'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
import {splitPose,splitFrame,packet,prefix,poseReader} from './pose-vector-micro.mjs'
const state=(t,players,mobs)=>({t,players,mobs,constant:'unchanging native metadata'.repeat(250),inputAck:t,events:[{seq:t}],fourthBed:t===2?{found:true}:undefined})
const a={x:123.45678901234567,y:4.000000000000001,hp:80},b={x:-12.503,y:9.83,hp:90},m1={uid:'z1',x:3.999999999999999,y:8.1,hp:100},m2={uid:'z2',x:-9.89,y:22.33,hp:85}
const states=[
 state(1,{z:a,a:b},[m1,m2]),
 state(2,{a:{...b,x:-12.42},z:{...a,y:4.200000000000001},k:{x:111.222333444555,y:23.1,hp:97}},[{...m2,x:-9.8},{...m1,y:8.6},{uid:'z3',x:500,y:-40,hp:100}]),
 state(3,{k:{x:111.3,y:23.1,hp:97},a:b},[m1,{uid:'z3',x:500.01,y:-40,hp:100}]),
 state(4,{a:{...b,y:10}},[{...m1,x:4.2}])]
test('exact vector positions with ordered actor identity, roster insertion/removal/reordering and native RFC6902',()=>{
 const room=roomSnapshots(),read=poseReader()
 for(const [i,raw] of states.entries()){
  const clean=JSON.parse(JSON.stringify(raw)),{common,local}=splitFrame(clean),r=splitPose(common),s=room.capture(prefix(r.common),clean.t,true)
  const base=i?s.compact:s.full;assert.ok(base,'native compact after structural transition')
  const decoded=read.read(JSON.parse(packet(base,local,r.pose)));assert.deepEqual(decoded,clean)
  assert.deepEqual(Object.keys(decoded.players).sort(),Object.keys(clean.players).sort())
  assert.deepEqual(decoded.mobs.map(m=>m.uid),clean.mobs.map(m=>m.uid))
 }
 assert.deepEqual(snapshotReader().read(states[0]),states[0],'legacy unchanged')
})
test('missing/malformed vector or gapped delta requires full resync; legacy full downgrade remains exact',()=>{
 const room=roomSnapshots();let requests=0;const r=poseReader(()=>requests++)
 const frames=states.map(raw=>{
  const clean=JSON.parse(JSON.stringify(raw)),{common,local}=splitFrame(clean),p=splitPose(common),s=room.capture(prefix(p.common),clean.t,true)
  return {clean,full:JSON.parse(packet(s.full,local,p.pose)),delta:s.compact?JSON.parse(packet(s.compact,local,p.pose)):undefined}
 })
 assert.deepEqual(r.read(frames[0].full),frames[0].clean)
 assert.equal(r.read(frames[2].delta),undefined);assert.equal(requests,1)
 assert.equal(r.read(frames[3].delta),undefined);assert.equal(requests,1)
 assert.deepEqual(r.read(frames[2].full),frames[2].clean)
 const bad={...frames[3].delta,playerXY:[1]};assert.equal(r.read(bad),undefined);assert.equal(requests,2)
 assert.deepEqual(r.read(frames[2].full),frames[2].clean)
 const {poseV1,playerXY,mobXY,...missing}=frames[3].delta
 assert.equal(r.read(missing),undefined);assert.equal(requests,3)
 const legacy={...frames[3].clean,snapshotV1:1,snapshotTick:frames[3].clean.t}
 assert.deepEqual(r.read(legacy),frames[3].clean)
})
