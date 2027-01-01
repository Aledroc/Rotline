import assert from 'node:assert/strict'
import test from 'node:test'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'
import {posePrefix,poseRequested} from '../network/pose-snapshots.ts'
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

test('native detached delta reuse preserves full input packet and isolated common baseline',()=>{
 const room=roomSnapshots(),read=poseReader()
 const input=states.map(raw=>{
  const clean=JSON.parse(JSON.stringify(raw)),{common,local}=splitFrame(clean),p=splitPose(common),s=room.capture(prefix(p.common),clean.t,true)
  return {clean,full:JSON.parse(packet(s.full,local,p.pose)),delta:s.compact?JSON.parse(packet(s.compact,local,p.pose)):undefined}
 })
 const untouched=structuredClone(input[0].full)
 const f=read.read(input[0].full);assert.deepEqual(f,input[0].clean);assert.deepEqual(input[0].full,untouched)
 // A game view can update its own detached presentation without touching
 // the native baseline. Both full and delta paths must retain exact next
 // roster and positions, even for unchanged fields.
 f.players.a.hp=1;f.mobs[0].uid='presentation-only'
 const d=read.read(input[1].delta);assert.deepEqual(d,input[1].clean)
 d.players.z.hp=2;d.mobs[0].hp=3;d.mobs.reverse();d.players.a.x=-999
 assert.deepEqual(read.read(input[2].delta),input[2].clean)
})

test('native exact production projection has explicit exclusive negotiation and ordinary full/compact parity',()=>{
 const query=(s)=>new URLSearchParams(s)
 for(const q of ['','snapshot=1','pose=1','snapshot=1&pose=1&flow=1','snapshot=1&pose=1&aoi=1'])assert.equal(poseRequested(query(q),true),false)
 assert.equal(poseRequested(query('snapshot=1&pose=1'),false),false)
 assert.equal(poseRequested(query('snapshot=1&pose=1'),true),true)
 const ordinary=roomSnapshots(),packed=roomSnapshots(),a=snapshotReader(),b=poseReader()
 for(const [i,raw] of states.entries()){
  const clean=JSON.parse(JSON.stringify(raw)),{common,local}=splitFrame(clean),plain=prefix(common),p=posePrefix(common)
  assert.ok(p)
  assert.deepEqual(JSON.parse(plain+'}'),common,'native common source unchanged')
  assert.deepEqual(JSON.parse(p.common+'}'),splitPose(common).common)
  const da=ordinary.capture(plain,clean.t,true),db=packed.capture(p.common,clean.t,true,false,false)
  assert.deepEqual(a.read(JSON.parse(packet(i?da.compact:da.full,local))),clean)
  assert.deepEqual(b.read(JSON.parse(packet((i?db.compact:db.full)+p.suffix,local))),clean)
 }
 assert.equal(posePrefix({...states[0],players:{a:{x:null,y:2}}}),undefined,'nonfinite/missing position not represented')
 const normal=roomSnapshots(),{common,local}=splitFrame(JSON.parse(JSON.stringify(states[0]))),native=normal.capture(prefix(common),common.t,true)
 assert.deepEqual(poseReader().read(JSON.parse(packet(native.full,local))),JSON.parse(JSON.stringify(states[0])),'new viewer old server ordinary full')
})
