import assert from 'node:assert/strict'
import {deflateRawSync,constants} from 'node:zlib'
import {performance} from 'node:perf_hooks'
import {compare} from '../vendor/json-patch/index.mjs'
import {compactSiblingReplacements} from '../tests/compact-sibling-replaces.ts'
import {snapshotReader} from '../network/snapshots.ts'
import {commonFrame,worldFrame} from '../inventory/public.ts'
import {interaction,action,tick} from '../sim.ts'
import {naturalFleet} from '../tests/road-density-fixture.ts'
import {makeFleetStress} from '../tests/fleet-stress-fixture.ts'
const base=naturalFleet()
const bytes=v=>Buffer.byteLength(v)
// Native ws default zlib level/independent message; permessage-deflate
// removes the final 00 00 ff ff sync-flush marker. This micro measures
// representation/receiver CPU, NOT a socket-capacity claim.
const compressed=v=>bytes(v)<1024?bytes(v):deflateRawSync(v,{level:constants.Z_DEFAULT_COMPRESSION,finishFlush:constants.Z_SYNC_FLUSH}).length-4
const percentile=(v,p)=>{const a=[...v].sort((a,b)=>a-b);return a.length?Math.round(a[Math.max(0,Math.ceil(a.length*p)-1)]*1000)/1000:0}
const time=fn=>{const t=performance.now(),value=fn();return {value,ms:performance.now()-t}}
const actor='00000000-0000-4000-8000-000000000001'
// A small explicit barrier check: structural array edit, deeper/ancestor
// changes and two non-adjacent runs must not be coalesced unsafely.
const before={t:1,players:{[actor]:{motion:{yaw:1,step:2,pace:3,crouch:0}}},mobs:[{x:1,y:2},{x:3,y:4}],roadVehicles:[]}
const next=structuredClone(before);next.t=2;next.players[actor].motion.step=20;next.players[actor].motion.pace=30;next.mobs.splice(0,1);next.mobs[0].x=5;next.mobs[0].y=6
const original=compare(before,next,false),proposed=compactSiblingReplacements(original,before)
assert.ok(proposed.filter(o=>o.path.startsWith('/mobs')).every(o=>original.some(a=>JSON.stringify(a)===JSON.stringify(o))),'structural mob array stays exact original ops')
for(const ops of [original,proposed]){const r=snapshotReader();r.read({...before,snapshotV1:1,snapshotTick:1});assert.deepEqual(r.read({snapshotV1:1,snapshotTick:2,snapshotBase:1,snapshotPatch:ops}),next)}
const results=[]
for(const count of [16,32,64]){
 const ids=Array.from({length:count},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0')),fixture=makeFleetStress(base,ids,true),{world:w,slots}=fixture
 const inputs=new Map(ids.map(id=>[id,{x:0,y:0,run:false,slow:false}]))
 for(const slot of slots.filter(s=>s.id)){
  const a=interaction(w,slot.id);assert.ok(a&&!a.reason);assert.notEqual(action(w,slot.id,'KeyE',{x:0,y:0},false,undefined,Math.random,undefined,a.context),false)
 }
 const originalReader=snapshotReader(),candidateReader=snapshotReader(),observer=fixture.footIds[0],wireFull=commonFrame(w)+',"snapshotV1":1,"snapshotTick":'+w.t+worldFrame(w,observer,'',0,0)
 assert.ok(originalReader.read(JSON.parse(wireFull)));assert.ok(candidateReader.read(JSON.parse(wireFull)))
 let prev=JSON.parse(commonFrame(w)+'}'),rawOld=0,rawNew=0,wireOld=0,wireNew=0,opsOld=0,opsNew=0,changed=0,samples=0
 const timings={compare:[],compact:[],decodeOld:[],decodeNew:[],deflateOld:[],deflateNew:[]}
 for(let t=0;t<80;t++){
  const phase=t%52,drive=phase<18?1:phase<24?0:phase<42?-1:0
  for(const slot of slots.filter(s=>s.id))inputs.set(slot.id,{x:slot.input.x*drive,y:slot.input.y*drive,run:false,slow:false})
  for(const [i,id] of fixture.footIds.entries())inputs.set(id,{x:(i%2?1:-1)*(Math.floor(t/24)%2?-.7:.7),y:0,run:false,slow:false})
  tick(w,inputs)
  const common=commonFrame(w),current=JSON.parse(common+'}'),old=time(()=>compare(prev,current,false)),candidate=time(()=>compactSiblingReplacements(old.value,prev))
  const start='{"snapshotV1":1,"snapshotTick":'+current.t+',"snapshotBase":'+prev.t+',"snapshotPatch":',suffix=worldFrame(w,observer,'',t,0)
  const beforeWire=start+JSON.stringify(old.value)+suffix,afterWire=start+JSON.stringify(candidate.value)+suffix,expected=JSON.parse(common+suffix)
  // Alternate timing order on the very same actual native tick, not on
  // separately evolved worlds. Both client decoders process every packet.
  const decode=(reader,payload)=>time(()=>reader.read(JSON.parse(payload)))
  let a,b,da,db
  if(t%2){b=decode(candidateReader,afterWire);a=decode(originalReader,beforeWire);db=time(()=>compressed(afterWire));da=time(()=>compressed(beforeWire))}
  else{a=decode(originalReader,beforeWire);b=decode(candidateReader,afterWire);da=time(()=>compressed(beforeWire));db=time(()=>compressed(afterWire))}
  assert.deepEqual(a.value,expected);assert.deepEqual(b.value,expected,'candidate decoded exact actual public and private frame');assert.equal(JSON.stringify(a.value),JSON.stringify(b.value),'exact serialized decoded bytes including unchanged key order');assert.ok(bytes(afterWire)<=bytes(beforeWire),'candidate never expands serialized frame')
  if(t>=20){samples++;rawOld+=bytes(beforeWire);rawNew+=bytes(afterWire);wireOld+=da.value;wireNew+=db.value;opsOld+=old.value.length;opsNew+=candidate.value.length;if(old.value!==candidate.value)changed++;timings.compare.push(old.ms);timings.compact.push(candidate.ms);timings.decodeOld.push(a.ms);timings.decodeNew.push(b.ms);timings.deflateOld.push(da.ms);timings.deflateNew.push(db.ms)}
  prev=current
 }
 const row={count,samples,changed,rawOld,rawNew,wireOld,wireNew,opsOld,opsNew,rawSave:1-rawNew/rawOld,wireSave:1-wireNew/wireOld,opSave:1-opsNew/opsOld,ms:Object.fromEntries(Object.entries(timings).map(([k,v])=>[k,{p50:percentile(v,.5),p95:percentile(v,.95),p99:percentile(v,.99)}]))}
 results.push(row);console.log('ROTLINE_SIBLING_MICRO '+JSON.stringify(row))
}
const qualified=results.every(r=>r.wireSave>=-.01&&r.ms.compact.p95<=1.2)&&results.filter(r=>r.count>=32).some(r=>r.opSave>=.10&&(r.wireSave>=.04||r.ms.compact.p95<=.6&&r.ms.decodeNew.p95<=r.ms.decodeOld.p95*.85))
console.log('ROTLINE_SIBLING_DECISION '+JSON.stringify({qualified,meaning:qualified?'Exact actual-frame micro qualifies for real paired 16/32/64 sockets; not production accepted':'Reject or no meaningful measured benefit; no production or protocol change'}))
