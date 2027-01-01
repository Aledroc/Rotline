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

test('Consecutive RFC6902 patch chain catches a lagging reader exactly without re-diffing world',()=>{
 const room=roomSnapshots(),read=snapshotReader(),first=state(1),s1=room.capture(prefix(first),1,true)!;read.read(wire(s1.full,local(1,'A')))
 for(let t=2;t<=3;t++)room.capture(prefix(state(t)),t,true)
 const fourth=state(4),s4=room.capture(prefix(fourth),4,true)!,before=s4.stats.comparisons,alt=s4.compactFor(1);assert.ok(alt)
 assert.deepEqual(read.read(wire(alt,local(4,'A'))),{...fourth,...local(4,'A')});assert.ok(s4.stats.chains>0);assert.equal(s4.stats.comparisons,before)
})

test('Structural edits are exact when composing repeated primitive replacements',async()=>{
 const {compactReplacementRuns}=await import('../network/snapshots.ts');const {applyPatch}=await import('../vendor/json-patch/index.mjs')
 const initial={list:[{x:1},{x:2}],players:{a:{x:1},b:{x:7}},branch:{n:2}},ops=[
 {op:'replace',path:'/list/0/x',value:3},{op:'replace',path:'/players/a/x',value:2},
 {op:'add',path:'/list/0',value:{x:9}},{op:'replace',path:'/list/0/x',value:10},
 {op:'replace',path:'/players/b/x',value:8},{op:'replace',path:'/players/a/x',value:4},
 {op:'replace',path:'/branch',value:7},{op:'replace',path:'/branch',value:{n:9}},
 {op:'replace',path:'/branch/n',value:10},{op:'remove',path:'/list/1'},
 {op:'replace',path:'/list/1/x',value:12},{op:'replace',path:'/players/a/x',value:5}
 ] as Parameters<typeof compactReplacementRuns>[0]
 const compact=compactReplacementRuns(ops);assert.ok(compact.length<ops.length)
 assert.deepEqual((applyPatch(structuredClone(initial),compact,true,true,true) as unknown as {newDocument:unknown}).newDocument,(applyPatch(structuredClone(initial),ops,true,true,true) as unknown as {newDocument:unknown}).newDocument)
})

test('Bounded exact patch history catches up after the large full baseline was evicted',()=>{
 const room=roomSnapshots(),read=snapshotReader(),world=(t:number)=>({...state(t),staticBlob:'x'.repeat(380000)})
 const first=room.capture(prefix(world(1)),1,true)!;read.read(wire(first.full,local(1,'A')))
 for(let t=2;t<=3;t++)room.capture(prefix(world(t)),t,true)
 const last=room.capture(prefix(world(4)),4,true)!,slow=last.compactFor(1);assert.ok(slow);assert.ok(last.stats.chains>0)
 assert.deepEqual(read.read(wire(slow,local(4,'A'))),{...world(4),...local(4,'A')})
})

test('optional recipient-only fourthBed updates immediately, disappears, and cannot enter common patches',()=>{
 const room=roomSnapshots(),a=snapshotReader(),b=snapshotReader();let resyncs=0
 const malformedReader=snapshotReader(()=>resyncs++)
 const npc={x:22,y:8,level:0,rev:1,phase:'waiting',found:false,ownEscort:false,canPause:false}
 const ownStory={...npc,rev:3,phase:'escorting',found:true,ownEscort:true,canPause:true,bedWhy:'Приведите Искру внутрь своей базы'}
 const peerStory={...npc,rev:3,phase:'escorting',found:true}
 const frames=[{a:{fourthBed:npc},b:{fourthBed:npc}},
  {a:{fourthBed:{...npc,found:true,rev:2}},b:{fourthBed:{...npc,found:true,rev:2}}},
  {a:{fourthBed:ownStory},b:{fourthBed:peerStory}},
  {a:{fourthBed:{...ownStory,x:23}},b:{}},
  {a:{fourthBed:{...ownStory,x:24}},b:{fourthBed:{...peerStory,x:24}}}]
 for(let i=0;i<frames.length;i++){
  const t=i+1,w=state(t),s=room.capture(prefix(w),t,true)!,base=i?s.compact:s.full;assert.ok(base)
  const A=wire(base,{...local(t,'A'),...frames[i].a}),B=wire(base,{...local(t,'B'),...frames[i].b})
  assert.deepEqual(a.read(A),{...w,...local(t,'A'),...frames[i].a})
  assert.deepEqual(b.read(B),{...w,...local(t,'B'),...frames[i].b})
  assert.ok(!JSON.stringify(B).includes('bedWhy'))
  if(!i)assert.ok(malformedReader.read(A))
  if(i)assert.ok(!A.snapshotPatch.some((op:{path:string})=>op.path.startsWith('/fourthBed')))
  if(i===1){
   const injected={...B,snapshotPatch:[...B.snapshotPatch,{op:'add',path:'/fourthBed',value:ownStory}]}
   assert.equal(malformedReader.read(injected),undefined)
   assert.equal(resyncs,1)
  }
 }
 const legacy=wire(prefix(state(6)),{...local(6,'B'),fourthBed:peerStory})
 assert.deepEqual(snapshotReader().read(legacy),legacy,'old full-frame semantics exact')
})
