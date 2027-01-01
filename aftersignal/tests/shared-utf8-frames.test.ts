import test from 'node:test'
import assert from 'node:assert/strict'
import {Buffer} from 'node:buffer'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {commonState,commonFrame,worldFrame} from '../inventory/public.ts'
import {roomSnapshots} from '../network/snapshots.ts'
import {posePrefix} from '../network/pose-snapshots.ts'
import {columnPrefix,columnSnapshots} from '../network/column-snapshots.ts'
import {frameTextCache} from '../network/frame-text.ts'

const raw=(v:string|Buffer)=>typeof v==='string'?Buffer.from(v,'utf8'):v

test('exact actual full native, ordinary/pose/column delta and refresh bytes, private own motion and Unicode',()=>{
 const scene=buildScene('training'),w=district('training',scene)
 const ids=['utf8-a','utf8-b']
 for(const [i,id] of ids.entries()){
  const p=w.players[id]=spawnHero(w,'medic',i);readyActor(w,id);p.online=true
  p.profile={...p.profile,name:i?'Ёлка':'Дождь',call:i?'Север':'冬 ☔ 🧟'}
 }
 const ordinary=roomSnapshots(),poses=roomSnapshots(),columns=columnSnapshots()
 let previous:number|undefined,used=0,hits=0
 for(let i=0;i<5;i++){
  w.t++;w.players[ids[0]].x+=.03125;w.players[ids[1]].water-=.125
  const base=commonFrame(w),state=commonState(w)
  const snapshot=ordinary.capture(base,w.t,true)!
  const pose=posePrefix(state),column=columnPrefix(state)
  assert.ok(pose&&column)
  const poseState=poses.capture(pose.common,w.t,true,false,false)!
  const colState=columns.capture(column,w.t)!
  const prefixes=[base,snapshot.full,snapshot.compactFor(previous),
   poseState.full+pose.suffix,(poseState.compactFor(previous)??poseState.full)+pose.suffix,
   colState.prefixFor(undefined),colState.prefixFor(previous)].filter((v):v is string=>typeof v==='string')
  const cache=frameTextCache()
  for(const prefix of prefixes){
   const motion={v:1 as const,tick:w.t,ack:80+i,serial:1,life:1,control:{x:.5,y:0}}
   const a=cache.join(prefix,worldFrame(w,ids[0],'',80+i,64,motion))
   const b=cache.join(prefix,worldFrame(w,ids[1],'',23+i,64))
   const expectedA=worldFrame(w,ids[0],prefix,80+i,64,motion),expectedB=worldFrame(w,ids[1],prefix,23+i,64)
   assert.ok(raw(a).equals(Buffer.from(expectedA,'utf8')))
   assert.ok(raw(b).equals(Buffer.from(expectedB,'utf8')))
   assert.notDeepEqual(raw(a),raw(b))
   assert.deepEqual(JSON.parse(raw(a).toString('utf8')).motionGrant,motion)
   assert.equal(Object.hasOwn(JSON.parse(raw(b).toString('utf8')),'motionGrant'),false)
   assert.equal(JSON.parse(raw(b).toString('utf8')).inputAck,23+i)
   // Mutating a retained old outbound test buffer must not change another
   // recipient or the cache. Production never mutates any outbound buffer.
   if(Buffer.isBuffer(a)){used++;a[0]^=1;assert.ok(raw(b).equals(Buffer.from(expectedB)));assert.ok(raw(cache.join(prefix,worldFrame(w,ids[0],'',80+i,64,motion))).equals(Buffer.from(expectedA)))}
  }
  hits+=cache.stats().hits;assert(cache.stats().entries<=8&&cache.stats().retained<=512*1024)
  previous=w.t
 }
 assert(used>=20&&hits>=20,'real full/compact prefix shared across actual native private suffixes')
})

test('bounded cache, no private state and safe Unicode/byte/fallback boundaries',()=>{
 const cache=frameTextCache()
 const prefix=JSON.stringify({name:'Дождь 雨 🧟',escaped:'\ud800',body:'Я'.repeat(1500)}).slice(0,-1)
 const suffix=',"secret":"A ☔"}',other=',"secret":"B 🦋"}'
 const a=cache.join(prefix,suffix),b=cache.join(prefix,other)
 assert(Buffer.isBuffer(a)&&Buffer.isBuffer(b));assert.equal(a.toString('utf8'),prefix+suffix);assert.equal(b.toString('utf8'),prefix+other)
 assert.deepEqual(cache.stats(),{entries:1,retained:Buffer.byteLength(prefix),hits:1,frames:2,fallback:0})
 for(let i=0;i<7;i++){const p=prefix+i;assert.ok(raw(cache.join(p,suffix)).equals(Buffer.from(p+suffix)))}
 const over=prefix+'overflow';assert.equal(cache.join(over,suffix),over+suffix);assert.equal(cache.stats().entries,8)
 const large='Я'.repeat(300000),bounded=frameTextCache()
 assert.equal(bounded.join(large,suffix),large+suffix);assert.equal(bounded.stats().retained,0)
 const half='x'.repeat(1500)+'\ud83d',tail='\ude03'+suffix
 assert.equal(bounded.join(half,tail),half+tail)
 assert.equal(bounded.join('short',suffix),'short'+suffix)
 // A fresh logical tick has no previous prefix or private bytes.
 assert.deepEqual(frameTextCache().stats(),{entries:0,retained:0,hits:0,frames:0,fallback:0})
})
