import test from 'node:test'
import assert from 'node:assert/strict'
import {columnPrefix,columnPatch,columnSnapshots,columnSnapshotReader,columnsRequested} from '../network/column-snapshots.ts'
import {roomSnapshots} from '../network/snapshots.ts'
const local=(t:number,id='own')=>({events:[{seq:t,type:'step',x:2,y:3}],projectiles:t===2?[{x:2,y:1,kind:'arrow'}]:[],fires:[{x:1,y:2}],drops:t===3?[{id:'secret-'+id}]:[],blood:[],insights:{hints:['local:'+id]},fourthBed:t!==4?{ownEscort:id==='own',x:4}:undefined,motionGrant:{v:1,tick:t,ack:t},inputAck:t,roomCapacity:0})
const norm=<T>(v:T):T=>JSON.parse(JSON.stringify(v))
const wire=(base:string,t:number,id='own')=>JSON.parse(base+','+JSON.stringify(local(t,id)).slice(1))
function actor(i:number,t:number){return {profile:{call:'real'+i,look:{x:i}},x:i+t*.1,y:2*i,hp:100-t/3,food:90-t*.04,water:85-t*.02,energy:100-i*.02,alertness:t/7,panic:i%2?7.4:undefined,morale:62,cleanliness:0,rest:t,motion:{yaw:.3,pace:t%5,distance:t*.001,step:t/8,crouch:0,quiet:false},vital:{life:1,waterCost:1e-8*t,wet:t*.13,cold:.3,heat:undefined,lastSample:t},job:t===3?{label:'actual work',start:2,until:5}:undefined,body:Array.from({length:12},(_,i)=>({loss:i===3?t:0,episode:1}))}}
function world(t:number){
 const ids=t===4?['b','c']:t===5?['c','a','b']:['b','a']
 const mobs=Array.from({length:t===4?3:4},(_,i)=>({uid:'z'+i,x:10+i+t/11,y:20+i,hp:100-i,cool:t%2,strike:t===3&&i===2?{start:t,target:'a',x:.3,y:-.2,hit:false}:undefined}))
 if(t===5)mobs.reverse()
 const roadVehicles=[{id:'r1',x:1,y:7+t/17,yaw:.3,speed:t/20,fuelMl:7000-t,serviceOpen:t===3},{id:'r2',x:10,y:15,yaw:.2,speed:0,fuelMl:4321}]
 if(t===5)roadVehicles.reverse()
 return {t,eventSerial:t,players:Object.fromEntries(ids.map((id,i)=>[id,actor(i,t)])),mobs,roadVehicles,geo:{blocked:[],changes:t===2?{door:{open:true}}:{}},static:'x'.repeat(8000)}
}
test('real finite hot numbers and all ordinary/private fields exact; source/input/output independently retained',()=>{
 const room=columnSnapshots(),read=columnSnapshotReader(),peer=columnSnapshotReader()
 let prev:number|undefined,old:any
 for(let t=1;t<=6;t++){
  const source=world(t),copy=norm(source),p=columnPrefix(source);assert(p)
  assert.deepEqual(norm(source),copy,'public projection does not mutate live nested motion/vital/strike')
  const s=room.capture(p,t)!;const packet=wire(s.prefixFor(prev),t)
  const priorRaw=norm(packet),a=read.read(packet),b=peer.read(wire(s.prefixFor(prev),t,'peer'))
  assert.deepEqual(a,{...copy,...norm(local(t))},'all old real remote values and full local suffix')
  assert.deepEqual(b,{...copy,...norm(local(t,'peer'))})
  assert.deepEqual(packet,priorRaw,'decoder does not mutate incoming packet')
  assert.equal(Object.hasOwn(a!,'columnsV1'),false)
  if(old){assert.notEqual(a!.players.b,old.players.b);old.players.b.motion.distance=999;old.mobs[0].x=-1;assert.notEqual(a!.players.b.motion.distance,999)}
  if(t===2)assert(Array.isArray(packet.columnDelta)&&packet.columnDelta.length)
  if(t===4||t===5)assert(Array.isArray(packet.columnFull),'new identity/order uses entire current columns')
  old=a;prev=t
 }
})
test('actual last sent alternate base, refresh, absent optional marker and unchanged legacy/pose contract',()=>{
 const room=columnSnapshots(),read=columnSnapshotReader(),a=world(1),p=columnPrefix(a)!
 const first=room.capture(p,1)!;assert.deepEqual(read.read(wire(first.prefixFor(undefined),1)),{...norm(a),...norm(local(1))})
 room.capture(columnPrefix(world(2)),2)
 const s=room.capture(columnPrefix(world(3)),3)!
 const packet=wire(s.prefixFor(1),3);assert.equal(packet.snapshotBase,1)
 assert.deepEqual(read.read(packet),{...norm(world(3)),...norm(local(3))})
 const fresh=wire(s.prefixFor(undefined),3)
 assert.deepEqual(columnSnapshotReader().read(fresh),{...norm(world(3)),...norm(local(3))})
 const old=roomSnapshots(),w4=world(4),full=old.capture(JSON.stringify(w4).slice(0,-1),4,true)!
 assert.deepEqual(read.read(wire(full.full,4)),{...norm(w4),...norm(local(4))})
 const w5=world(5),next=old.capture(JSON.stringify(w5).slice(0,-1),5,true)!
 assert.deepEqual(read.read(wire(next.compactFor(4)??next.full,5)),{...norm(w5),...norm(local(5))})
 assert.deepEqual(columnSnapshotReader().read({...norm(w5),...norm(local(5))}),{...norm(w5),...norm(local(5))})
})
test('missing/malformed columns, duplicate indices and injected common fields request exact refresh once',()=>{
 const room=columnSnapshots(),first=room.capture(columnPrefix(world(1)),1)!,second=room.capture(columnPrefix(world(2)),2)!
 const base=wire(first.prefixFor(undefined),1),delta=wire(second.prefixFor(1),2)
 assert(Array.isArray(delta.columnDelta))
 for(const change of [
  (p:any)=>{delete p.columnDelta},
  (p:any)=>{p.columnsV1=2},
  (p:any)=>{p.columnDelta=[[0,1,[1,5,1,6]]]},
  (p:any)=>{p.columnDelta=[[0,1,[999,5]]]},
  (p:any)=>{p.columnDelta=[[0,1,[0,null]]]},
  (p:any)=>{p.columnDelta=[[0,1,[0,3]],[0,1,[1,4]]]},
  (p:any)=>{p.snapshotPatch.push({op:'add',path:'/players/a/x',value:100})},
  (p:any)=>{p.snapshotPatch.push({op:'add',path:'/columnsV1',value:1})},
  (p:any)=>{p.snapshotBase=0}
 ]){
  let requests=0;const r=columnSnapshotReader(()=>requests++)
  assert(r.read(base));const bad=structuredClone(delta);change(bad)
  assert.equal(r.read(bad),undefined);assert.equal(r.read(bad),undefined);assert.equal(requests,1)
  assert.deepEqual(r.read(wire(second.prefixFor(undefined),2)),{...norm(world(2)),...norm(local(2))})
 }
})
test('explicit opt-in only, unavailable/oversize and unsupported values fail to ordinary exact full',()=>{
 assert(columnsRequested(new URLSearchParams('snapshot=1&columns=1'),true))
 for(const q of ['columns=1','snapshot=1&columns=1&pose=1','snapshot=1&columns=1&aoi=1','snapshot=1&columns=1&flow=1'])assert(!columnsRequested(new URLSearchParams(q),true))
 assert(!columnsRequested(new URLSearchParams('snapshot=1&columns=1'),false))
 const a=world(1),bad=structuredClone(a) as any;bad.players.a.motion.distance=NaN;assert.equal(columnPrefix(bad),undefined)
 bad.players.a.motion.distance=0;bad.players.a.water=null;assert.equal(columnPrefix(bad),undefined)
 bad.players.a.water=0;bad.mobs[0].x=undefined;assert.equal(columnPrefix(bad),undefined)
 const large={...a,mobs:Array.from({length:1100},(_,i)=>({uid:'z'+i,x:i,y:i,hp:100}))};assert.equal(columnPrefix(large),undefined)
 const missing=structuredClone(a) as any;delete missing.mobs[0].uid;const one=columnPrefix(missing)!,two=columnPrefix(missing)!
 assert.equal(columnPatch(one,two),undefined,'unknown identity always full columns, not guessed reuse')
 const noRoad=structuredClone(a) as any;delete noRoad.roadVehicles
 const s=columnSnapshots().capture(columnPrefix(noRoad),1)!;const frame=columnSnapshotReader().read(wire(s.prefixFor(undefined),1))
 assert.deepEqual(frame,{...norm(noRoad),...norm(local(1))});assert(!Object.hasOwn(frame!,'roadVehicles'))
})
