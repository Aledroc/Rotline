import test from 'node:test'
import assert from 'node:assert/strict'
import {roomSnapshots,snapshotReader} from '../network/snapshots.ts'

const prefix=(o:object)=>JSON.stringify(o).slice(0,-1)
function wire(common:string,local:object){return JSON.parse(common+','+JSON.stringify(local).slice(1))}
const local=(t:number,id:string)=>({projectiles:t===2?[{x:1,y:2}]:[],events:[{seq:t,kind:'test'}],fires:[],blood:[],insights:{hints:['local:'+id]},drops:t===2?[{id:'secret-'+id}]:[],inputAck:t,roomCapacity:0})
function state(t:number,n=4){
 const players:Record<string,unknown>={}
 for(let i=0;i<n;i++)players['00000000-0000-0000-0000-'+String(i).padStart(12,'0')]={
  x:i+t*.1,y:i%7+t*.02,online:i!==3||t!==4,
  profile:{name:'test'+i,appearance:{hair:1,skin:0,colors:['olive','brown','gray']}},
  bag:{tools_01:1,wear_01:1,pantry_01:2},vital:{life:1,down:t===3&&i===0?{until:99}:undefined,hp:100},
  body:Array.from({length:12},(_,k)=>({label:'zone-'+k,loss:0,pain:0})),
  motion:{pace:1,step:t*.04,yaw:.5}}
 const mobs=Array.from({length:t===5?119:120},(_,i)=>({uid:'z'+i,x:10+i+t*.01,y:i%9,hp:i===3&&t>2?30:100,form:i%4?'ordinary':'limping',strike:t===3&&i===2?{start:t}:undefined}))
 return JSON.parse(JSON.stringify({t,players,mobs,region:'training',rules:{mode:'default'},sites:Array.from({length:8},(_,i)=>({x:i*10,y:i*7,name:'Site '+i})),publicStatic:Array.from({length:40},(_,i)=>({id:i,name:'public building '+i,roof:'tile',layout:[12,23,34]}))}))
}
test('exact mixed full/delta snapshots, isolated recipient state, old full-frame compatibility',()=>{
 const room=roomSnapshots(),a=snapshotReader(),b=snapshotReader()
 let sentA:number|undefined,sentB:number|undefined,used=0
 for(let t=1;t<=9;t++){
  const world=state(t,t>=7?5:4),raw=prefix(world),s=room.capture(raw,t,true)!
  const aWire=wire(s.compact&&sentA===s.base?s.compact:s.full,local(t,'A'))
  if(aWire.snapshotPatch)used++
  const bWire=wire(s.compact&&sentB===s.base?s.compact:s.full,local(t,'B'))
  const A=a.read(aWire)!,B=b.read(bWire)!
  assert.deepEqual(A,{...world,...local(t,'A')});assert.deepEqual(B,{...world,...local(t,'B')})
  assert(!JSON.stringify(aWire).includes('local:B'));assert(!JSON.stringify(bWire).includes('secret-A'))
  if(aWire.snapshotPatch)assert(!JSON.stringify(aWire.snapshotPatch).includes('local:'))
  // Simulate renderer/cache mutation: detached next snapshot still exact.
  A.mobs[0].x=-99999;A.players[Object.keys(A.players)[0]].vital.hp=-1
  sentA=sentB=t
  const old=wire(raw,local(t,'legacy'));assert.equal(old.snapshotV1,undefined)
  assert.deepEqual(snapshotReader().read(old),old)
 }
 assert(used>0)
 assert.equal(room.capture(prefix(state(10)),10,false),undefined)
})
test('backpressure, gap, malformed patch, reconnect and periodic keyframes resync',()=>{
 const room=roomSnapshots(),fresh=state(1),first=room.capture(prefix(fresh),1,true)!
 let requests=0
 const reader=snapshotReader(()=>requests++)
 assert.deepEqual(reader.read(wire(first.full,local(1,'A'))),{...fresh,...local(1,'A')})
 room.capture(prefix(state(2)),2,true)
 const w=state(3),third=room.capture(prefix(w),3,true)!
 assert(third.compact&&third.base===2)
 const bad=wire(third.compact,local(3,'A'))
 assert.equal(reader.read(bad),undefined);assert.equal(reader.read(bad),undefined);assert.equal(requests,1)
 // Server's last queued tick=1, base=2 -> it chooses full.
 const lastQueued:number=Number('1')
 const fallback=third.base===lastQueued?third.compact:third.full
 assert.deepEqual(reader.read(wire(fallback,local(3,'A'))),{...w,...local(3,'A')})
 const fourth=room.capture(prefix(state(4)),4,true)!
 assert(fourth.compact)
 const malformed={...wire(fourth.compact,local(4,'A')),snapshotPatch:[{op:'add',path:'/__proto__/rotlineBug',value:true}]}
 assert.equal(reader.read(malformed),undefined)
 assert.equal(({} as Record<string,unknown>).rotlineBug,undefined);assert.equal(requests,2)
 // A slow recipient can decode an alternate shared base without repeated large keyframes.
 const slow=snapshotReader();assert.deepEqual(slow.read(wire(first.full,local(1,'A'))),{...fresh,...local(1,'A')})
 const alternate=fourth.compactFor(1);assert(alternate)
 assert.deepEqual(slow.read(wire(alternate,local(4,'A'))),{...state(4),...local(4,'A')})
 const start=snapshotReader();assert.deepEqual(start.read(wire(fourth.full,local(4,'A'))),{...state(4),...local(4,'A')})
 const later=room.capture(prefix(state(104)),104,true)!
 assert.equal(later.compact,undefined)
 assert.deepEqual(start.read(wire(later.full,local(104,'A'))),{...state(104),...local(104,'A')})
})

