import test from 'node:test'
import assert from 'node:assert/strict'
import {encodeColumnXor,decodeColumnXor,type NumericColumnPatch} from '../network/column-xor.ts'
import {columnPrefix,columnSnapshots,columnSnapshotReader,columnsXorRequested} from '../network/column-snapshots.ts'
const norm=<T>(v:T):T=>JSON.parse(JSON.stringify(v))
const b64=(a:number[])=>btoa(String.fromCharCode(...a))
test('exact finite IEEE values, optional null, full and sparse canonical indexes, no mutation',()=>{
 const old=[[0,Number.MIN_VALUE,Number.MAX_VALUE,null,-1e-300,Math.PI,-42,0],Array(130).fill(0)]
 const patch:NumericColumnPatch[]=[[0,0,[Number.MIN_VALUE,0,-Number.MAX_VALUE,4.2,null,Math.PI,-41.99999999999,0]],[1,1,[0,1/3,129,-1e-300]]]
 const before=norm(old),wire=encodeColumnXor(patch,old);assert(wire)
 assert.deepEqual(decodeColumnXor(wire,old),patch)
 assert.deepEqual(old,before)
 assert.equal(encodeColumnXor([[0,1,[0,Infinity]]],old),undefined)
 assert.equal(encodeColumnXor([[1,1,[0,0]]],old),undefined)
 const normalized:NumericColumnPatch[]=[[0,0,[0,1,1,1]]]
 assert.deepEqual(decodeColumnXor(encodeColumnXor(normalized,[[-1,null,3,7]]),[[-1,null,3,7]]),normalized)
})
test('strict canonical base64, varints, bounds, tag and duplicate indexes fail closed',()=>{
 const old=[[1,2,3],[0,0,0]]
 assert.deepEqual(decodeColumnXor([[0,1,'AAA=']],old),[[0,1,[0,null]]])
 for(const raw of [
  [],[[0,1,'AAB=']], // nonzero padding bits, same decoded bytes
  [[0,1,'AAA!']],[[0,1,'A'.repeat(1024)]],[[0,1,'AAA']],
  [[0,1,b64([128,0,0])]], // overlong row varint
  [[0,1,b64([3,0])]], // outside old row count
  [[0,1,b64([0,2])]], // unchanged sparse row
  [[0,1,b64([0,95,255])]], // XOR range outside 8 bytes
  [[0,1,b64([0,32,0])]], // noncanonical zero XOR
  [[0,1,b64([0,1,0,0,0,0,0,0,0,0])]], // raw number when old not null
  [[0,1,'AAA='],[0,1,'AAA=']],[[2,1,'AAA=']],[[0,2,'AAA=']],
  [[0,1,b64([0,0,0,0])]], // sparse mode when too many rows
  [[0,0,b64([2,2,2])]], // no actual change
 ])assert.equal(decodeColumnXor(raw,old),undefined,JSON.stringify(raw))
 // Explicit previous null -> finite, including subnormal. Reject NaN/Inf or -0.
 for(const bytes of [[0x7f,0xf0,0,0,0,0,0,0],[0x7f,0xf8,0,0,0,0,0,1],[0x80,0,0,0,0,0,0,0]])
  assert.equal(decodeColumnXor([[0,1,b64([0,1,...bytes])]],[[null,1,2]]),undefined)
})
const local=(t:number,id='own')=>({events:[{seq:t,type:'step',x:2,y:3}],projectiles:[{x:2,y:4}],fires:[{x:1,y:2}],drops:t===3?[{id:'secret-'+id}]:[],blood:[],insights:{hints:['local:'+id]},fourthBed:t!==4?{ownEscort:id==='own',x:4}:undefined,inputAck:t,roomCapacity:0})
function world(t:number){
 const actors=Array.from({length:t===4?25:24},(_,i)=>['p'+i,{profile:{call:'real'+i,look:{x:i}},x:i+t/117.1,y:2*i+t/118.7,hp:100-t/13,water:90-t/34,food:90-t/37,energy:100-t/91,alertness:t/17,motion:{yaw:.3+t/37,pace:t/13,distance:t/171,step:t/113,crouch:0},vital:{life:1,waterCost:t/12,wet:t/13,cold:t/91,lastSample:t},job:t===3?{label:'actual work',start:2,until:5}:undefined}])
 const mobs=Array.from({length:32},(_,i)=>({uid:'z'+i,x:10+i+t/11.9,y:20+i+t/19.7,hp:100-i-t/117,cool:t%2,strike:t===3&&i===2?{start:t,target:'p0',x:.3,y:-.2,hit:false}:undefined}))
 if(t===5)mobs.reverse()
 const roadVehicles=[{id:'r1',x:1+t/97,y:7+t/17,yaw:.3+t/91,speed:t/20,fuelMl:7000-t},{id:'r2',x:10,y:15,yaw:.2,speed:0,fuelMl:4321}]
 return {t,players:Object.fromEntries(actors),mobs,roadVehicles,geo:{blocked:[],changes:t===2?{door:{open:true}}:{}},static:'x'.repeat(8000)}
}
const packet=(prefix:string,t:number,id='own')=>JSON.parse(prefix+','+JSON.stringify(local(t,id)).slice(1))
test('mixed exact prior columns, new XOR, structural full, alternate base and no metadata leakage',()=>{
 const room=columnSnapshots(),normalRoom=columnSnapshots(),normal=columnSnapshotReader(),xor=columnSnapshotReader(undefined,true)
 let previous:number|undefined,xors=0,old:any
 for(let t=1;t<=6;t++){
  const w=world(t),projected=columnPrefix(w)!;assert(projected)
  const capture=room.capture(projected,t,true)!,baseline=normalRoom.capture(projected,t)!
  const a=capture.prefixFor(previous,false),b=capture.prefixFor(previous,true)
  assert.equal(a,baseline.prefixFor(previous),'old accepted ordinary column bytes exact')
  const rp=packet(b,t),before=norm(rp),x=xor.read(rp),y=normal.read(packet(a,t,'peer'))
  assert.deepEqual(x,{...norm(w),...norm(local(t))});assert.deepEqual(y,{...norm(w),...norm(local(t,'peer'))})
  assert.deepEqual(rp,before);assert(!Object.hasOwn(x!,'columnXor')&&!Object.hasOwn(x!,'columnXorV1'))
  if(rp.columnXorV1===1)xors++
  if(t===4||t===5)assert(Array.isArray(rp.columnFull)&&!rp.columnXor)
  if(old){old.players.p0.motion.distance=999;assert.notEqual(x!.players.p0.motion.distance,999)}
  old=x;previous=t
 }
 assert(xors>=2,'actual native candidate negotiated on same shape')
 const r=columnSnapshots(),first=r.capture(columnPrefix(world(1)),1,true)!,second=r.capture(columnPrefix(world(2)),2,true)!
 const reader=columnSnapshotReader(undefined,true);assert(reader.read(packet(first.prefixFor(undefined,true),1)))
 r.capture(columnPrefix(world(3)),3,true)
 const later=r.capture(columnPrefix(world(4)),4,true)!
 assert.deepEqual(reader.read(packet(later.prefixFor(1,true),4)),{...norm(world(4)),...norm(local(4))})
 assert.deepEqual(columnSnapshotReader(undefined,true).read(packet(second.prefixFor(undefined,true),2)),{...norm(world(2)),...norm(local(2))},'full refresh and old server exact')
})
test('unnegotiated XOR and bad actual packet require one fresh full baseline',()=>{
 const room=columnSnapshots(),one=room.capture(columnPrefix(world(1)),1,true)!,two=room.capture(columnPrefix(world(2)),2,true)!
 const first=packet(one.prefixFor(undefined,true),1),delta=packet(two.prefixFor(1,true),2)
 assert.equal(delta.columnXorV1,1)
 for(const change of [
  (p:any)=>{p.columnXorV1=2},
  (p:any)=>{delete p.columnXorV1},
  (p:any)=>{p.columnDelta=[]},
  (p:any)=>{p.snapshotBase=0},
  (p:any)=>{p.columnXor[0][2]='AAB='},
  (p:any)=>{p.snapshotPatch.push({op:'add',path:'/columnXorV1',value:1})}
 ]){
  let requests=0;const r=columnSnapshotReader(()=>requests++,true);assert(r.read(first))
  const bad=structuredClone(delta);change(bad);assert.equal(r.read(bad),undefined);assert.equal(r.read(bad),undefined);assert.equal(requests,1)
  assert.deepEqual(r.read(packet(two.prefixFor(undefined,true),2)),{...norm(world(2)),...norm(local(2))})
 }
 let calls=0;const old=columnSnapshotReader(()=>calls++);assert(old.read(first));assert.equal(old.read(delta),undefined);assert.equal(calls,1)
 assert(columnsXorRequested(new URLSearchParams('snapshot=1&columns=1&columnsXor=1'),true))
 for(const q of ['columns=1&columnsXor=1','snapshot=1&columnsXor=1','snapshot=1&columns=1&columnsXor=1&pose=1','snapshot=1&columns=1&columnsXor=1&flow=1','snapshot=1&columns=1&columnsXor=1&aoi=1'])assert(!columnsXorRequested(new URLSearchParams(q),true))
 assert(!columnsXorRequested(new URLSearchParams('snapshot=1&columns=1&columnsXor=1'),false))
})
