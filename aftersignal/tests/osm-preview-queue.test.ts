import test from 'node:test'
import assert from 'node:assert/strict'
import {districtLoads} from '../worldgen/district-loads.ts'
import {previewJobs,previewTotalMs,previewLeaseMs,previewTicketValid} from '../worldgen/preview-jobs.ts'
import {previewRequests} from '../worldgen/preview-request.ts'
const turn=()=>new Promise<void>(resolve=>setImmediate(resolve))
function loader(){const starts:string[]=[],ends=new Map<string,(fail?:boolean)=>void>();let running=0,peak=0
 const load=districtLoads<string>(key=>new Promise((resolve,reject)=>{starts.push(key);running++;peak=Math.max(peak,running);ends.set(key,fail=>{running--;fail?reject(Object.assign(Error('Провайдер OSM отказал (HTTP 429)'),{code:'HTTP',status:429})):resolve(key)})}))
 return {load,starts,ends,peak:()=>peak}
}
const ticket=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`
test('cancel queued only after last temporary subscriber; active and durable native loader retained, local second slot independent',async()=>{
 const {load,starts,ends,peak}=loader(),a=new AbortController(),b=new AbortController(),c=new AbortController()
 const first=load('active',false,a.signal);first.catch(()=>{})
 const stale1=load('stale',false,b.signal),stale2=load('stale',false,c.signal);stale1.catch(()=>{});stale2.catch(()=>{})
 await turn();assert.deepEqual(starts,['active']);assert.equal(load.status('stale'),'queued')
 b.abort();await assert.rejects(stale1,{name:'AbortError'});assert.equal(load.status('stale'),'queued')
 c.abort();await assert.rejects(stale2,{name:'AbortError'});assert.equal(load.status('stale'),undefined)
 const q=new AbortController(),latest=load('latest',false,q.signal),durable=load('latest',false);assert.equal(load('latest',false),durable);latest.catch(()=>{})
 q.abort();await assert.rejects(latest,{name:'AbortError'});assert.equal(load.status('latest'),'queued','legacy/world subscriber keeps job')
 const local=load('pinned',true);await turn();assert.deepEqual(starts,['active','pinned']);ends.get('pinned')!();assert.equal(await local,'pinned')
 a.abort();await assert.rejects(first,{name:'AbortError'});assert.equal(load.status('active'),'building');assert.deepEqual(starts,['active','pinned'],'active source not canceled or repeated')
 ends.get('active')!();await turn();assert.deepEqual(starts,['active','pinned','latest']);assert.equal(load.status('active'),'ready');ends.get('latest')!();assert.equal(await durable,'latest');assert.equal(await load('active',false),'active');assert.equal(peak(),2)
})
test('async 202 leases report actual queued/running, expire abandoned, share exact terminal error and do not start provider on each poll',async()=>{
 const {load,starts,ends}=loader();let now=100;const jobs=previewJobs((key,signal)=>load(key,false,signal),load.status,{now:()=>now,leaseMs:50})
 try{
  assert.ok(previewTicketValid(ticket(1)));assert.equal(previewTicketValid('../../world.json'),false)
  const a=await jobs.poll('first',ticket(1));if(a.kind!=='pending')assert.fail('expected pending');assert.equal(a.body.status,'building')
  await jobs.poll('first',ticket(2));const queued=await jobs.poll('stale',ticket(3));if(queued.kind!=='pending')assert.fail('expected queued');assert.equal(queued.body.status,'queued')
  await turn();assert.deepEqual(starts,['first'])
  now=140;await jobs.poll('first',ticket(1));await jobs.poll('first',ticket(2));now=151
  const latest=await jobs.poll('latest',ticket(4));if(latest.kind!=='pending')assert.fail('expected latest');assert.equal(latest.body.status,'queued');assert.equal(load.status('stale'),undefined,'expired abandoned queue released')
  const busy=await jobs.poll('overflow',ticket(5));if(busy.kind!=='error')assert.fail('expected busy');assert.equal(busy.body.code,'BUSY')
  jobs.release('first',ticket(1));assert.equal(load.status('first'),'building')
  ends.get('first')!();await turn();assert.deepEqual(starts,['first','latest']);const done=await jobs.poll('first',ticket(2));assert.equal(done.kind,'ready');assert.equal(done.body,'first')
  jobs.release('first',ticket(2));const delayed=await jobs.poll('first',ticket(2));if(delayed.kind!=='error')assert.fail('late canceled ticket');assert.equal(delayed.body.code,'CANCELLED');ends.get('latest')!(true);await turn();const failure=await jobs.poll('latest',ticket(4));assert.equal(failure.kind,'error');assert.deepEqual(failure.body,{error:'Провайдер OSM отказал (HTTP 429)',code:'HTTP',status:429});assert.deepEqual(await jobs.poll('latest',ticket(4)),failure);assert.deepEqual(starts,['first','latest'])
 }finally{jobs.close()}
})
test('bounds cover active plus queued 57s source budgets; dynamic timeout/selection abort does not change legacy behavior',async()=>{
 assert.ok(previewTotalMs>2*57000&&previewTotalMs<=150000&&previewLeaseMs>=3*1200)
 const work=previewRequests(70),a=work.begin('old',12)!;await new Promise<void>(resolve=>a.signal.addEventListener('abort',()=>resolve(),{once:true}));assert.equal(a.timedOut,true)
 const b=work.begin('latest')!;assert.equal(work.begin('latest'),undefined);assert.equal(b.timedOut,false);work.cancel();assert.equal(b.signal.aborted,true)
})
