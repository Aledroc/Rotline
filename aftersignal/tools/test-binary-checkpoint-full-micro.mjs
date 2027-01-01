import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {performance} from 'node:perf_hooks'
import {action,interaction,stepRoom} from '../sim.ts'
import {naturalFleet} from '../tests/road-density-fixture.ts'
import {makeFleetStress} from '../tests/fleet-stress-fixture.ts'
import {encodeBinaryCheckpoint,decodeBinaryCheckpoint,durableReplaceCheckpoint} from '../persistence/checkpoint-record.ts'
import {verify} from '../inventory/ledger.ts'

// Actual full durable World, not public replication data or a fabricated
// JSON size. Existing real 12-model scene and physical ledger, genuine
// native E context/stepRoom motion, weather, fire, infected and needs.
const source=naturalFleet(),root=mkdtempSync(join(tmpdir(),'rotline-binary-full-micro-')),results=[]
const percentile=(v,p)=>{const a=v.slice().sort((x,y)=>x-y);return Math.round(a[Math.ceil(p*a.length)-1]*1000)/1000}
const measure=fn=>{const a=performance.now(),value=fn();return {value,ms:performance.now()-a}}
try{
 for(const count of [16,32,64]){
  const ids=Array.from({length:count},(_,i)=>'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'))
  const {world:w,slots}=makeFleetStress(source,ids,true),inputs=new Map(ids.map(id=>[id,{x:0,y:0,run:false,slow:false}]))
  assert.ok(verify(w.store));const states=[structuredClone(w)]
  for(const slot of slots.filter(s=>s.id)){
   const h=interaction(w,slot.id);assert.ok(h&&!h.reason&&h.context,'actual physical boarding context')
   assert.notEqual(action(w,slot.id,'KeyE',{x:0,y:0},false,undefined,Math.random,undefined,h.context),false)
   inputs.set(slot.id,{...slot.input,run:false,slow:false})
  }
  assert.equal(+(!!w.driver)+w.roadVehicles.filter(v=>v.driver).length,12,'all actual independent seats occupied')
  for(let i=0;i<18;i++)stepRoom(w,inputs)
  states.push(structuredClone(w))
  for(const id of ids)inputs.set(id,{x:0,y:0,run:false,slow:false})
  for(let i=0;i<32;i++)stepRoom(w,inputs)
  states.push(structuredClone(w));assert.ok(verify(w.store),'actual full persisted ledger remains valid')
  const timings={json:[],binary:[],jsonWrite:[],binaryWrite:[],jsonTotal:[],binaryTotal:[]},sizes={json:0,binary:0},fileA=join(root,'legacy.json'),fileB=join(root,'record.json')
  let fallback=0
  for(const snapshot of states){
   const record=encodeBinaryCheckpoint(snapshot),json=JSON.stringify(snapshot)
   if(!record){fallback++;continue}
   assert.equal(JSON.stringify(decodeBinaryCheckpoint(record)),json,'entire actual complete state byte-equivalent to old normalized save')
   sizes.json+=Buffer.byteLength(json);sizes.binary+=record.length
  }
  if(fallback){results.push({count,fallback,qualified:false});console.log('ROTLINE_DURABLE_FULL_STATE_MICRO '+JSON.stringify(results.at(-1)));continue}
  // Four warmups + twelve alternating paired samples for EACH real
  // native complete state, include the production JSON graph guard, SHA,
  // fsync and atomic replacement. No alternative security/durability path.
  for(let pass=-4;pass<12;pass++)for(const [i,snapshot] of states.entries()){
   let a,b,wa,wb
   const old=()=>{a=measure(()=>JSON.stringify(snapshot));wa=measure(()=>durableReplaceCheckpoint(fileA,a.value))}
   const next=()=>{b=measure(()=>encodeBinaryCheckpoint(snapshot));assert.ok(b.value);wb=measure(()=>durableReplaceCheckpoint(fileB,b.value))}
   if((pass+i)&1){next();old()}else{old();next()}
   if(pass>=0){timings.json.push(a.ms);timings.binary.push(b.ms);timings.jsonWrite.push(wa.ms);timings.binaryWrite.push(wb.ms);timings.jsonTotal.push(a.ms+wa.ms);timings.binaryTotal.push(b.ms+wb.ms)}
  }
  const ms=Object.fromEntries(Object.entries(timings).map(([k,v])=>[k,{p50:percentile(v,.5),p95:percentile(v,.95),p99:percentile(v,.99)}]))
  const qualified=ms.binary.p50<=ms.json.p50*.90&&ms.binary.p95<=ms.json.p95*1.05&&ms.binaryTotal.p50<=ms.jsonTotal.p50*.95&&ms.binaryTotal.p95<=ms.jsonTotal.p95*1.10&&sizes.binary<sizes.json
  const result={count,states:states.length,items:Object.keys(w.store.items).length,roots:Object.keys(w.store.roots).length,mobs:w.mobs.length,vehicles:w.roadVehicles.length+1,exactFullState:3,actualPhysicalBoarded:12,sizes,ms,samples:timings.json.length,fallback,qualified}
  results.push(result);console.log('ROTLINE_DURABLE_FULL_STATE_MICRO '+JSON.stringify(result))
 }
 const qualified=results.length===3&&results.filter(r=>r.count>=32).every(r=>r.qualified)&&results[0].fallback===0&&results[0].ms.binaryTotal.p50<=results[0].ms.jsonTotal.p50*1.10
 console.log('ROTLINE_DURABLE_FULL_STATE_DECISION '+JSON.stringify({qualified,results,meaning:qualified?'Actual complete native World guard+record+sync write qualifies for paired experimental runtime; not a capacity claim':'Reject candidate before real rollout/profile; native complete state has no material safe serialization/durable benefit'}))
 assert.ok(qualified,'guard-inclusive actual full saved-state encoding/write must materially improve before experimental runtime')
}finally{rmSync(root,{recursive:true,force:true})}
