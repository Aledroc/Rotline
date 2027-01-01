/** Small in-memory leases for opt-in asynchronous map previews. No account,
 * map URL, source bytes or operator credentials enter the token. Legacy
 * requests and actual game admission use the same underlying district loader. */
export const previewPollMs=1200,previewLeaseMs=10000,previewTotalMs=145000
const maxRegions=8,maxSubscribers=32
export const previewTicketValid=(s:string)=>/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(s)
export type PreviewFault={error:string,code:string,status?:number}
export function previewFault(error:unknown):PreviewFault{
 const e=error as Error&{code?:unknown,status?:unknown}|undefined
 return {error:e instanceof Error?e.message:'Не удалось загрузить карту',code:typeof e?.code==='string'?e.code:'UNAVAILABLE',...(typeof e?.status==='number'?{status:e.status}:{})}
}
type Loading={status:'queued'|'building',retryMs:number}
type Reply<T>={kind:'pending',body:Loading}|{kind:'ready',body:T}|{kind:'error',body:PreviewFault}
export function previewJobs<T,U=T>(load:(key:string,signal:AbortSignal)=>Promise<T>,loaderStatus:(key:string)=>string|undefined,options:{now?:()=>number,leaseMs?:number,project?:(value:T)=>U}={}){
 const now=options.now??(()=>Date.now()),leaseMs=options.leaseMs??previewLeaseMs,project=options.project??((value:T)=>value as unknown as U)
 type Job={controller:AbortController,leases:Map<string,number>,result?:Exclude<Reply<U>,{kind:'pending'}>}
 const jobs=new Map<string,Job>(),released=new Map<string,number>();let count=0,timer:ReturnType<typeof setTimeout>|undefined
 function erase(key:string,job:Job){
  if(job.leases.size)return
  jobs.delete(key);job.controller.abort()
 }
 function prune(){
  const t=now()
  for(const [id,end] of released)if(end<=t)released.delete(id)
  for(const [key,job] of jobs){for(const [ticket,end] of job.leases)if(end<=t){job.leases.delete(ticket);count--}erase(key,job)}
 }
 function schedule(){
  if(timer!==undefined){clearTimeout(timer);timer=undefined}
  let end=Infinity;for(const t of released.values())end=Math.min(end,t);for(const job of jobs.values())for(const t of job.leases.values())end=Math.min(end,t)
  if(Number.isFinite(end)){timer=setTimeout(()=>{timer=undefined;prune();schedule()},Math.max(1,end-now()));timer.unref?.()}
 }
 function release(key:string,ticket:string){
  prune();const job=jobs.get(key);if(job?.leases.delete(ticket)){count--;erase(key,job)}
  // DELETE may overtake an aborted older GET on a multiplexed connection.
  // A bounded short tombstone prevents that stale ticket from rejoining.
  const id=key+'\0'+ticket;released.delete(id);released.set(id,now()+leaseMs)
  if(released.size>maxSubscribers*4)released.delete(released.keys().next().value!)
  schedule()
 }
 async function poll(key:string,ticket:string):Promise<Reply<U>>{
  prune();let job=jobs.get(key)
  if(released.has(key+'\0'+ticket))return {kind:'error',body:{code:'CANCELLED',error:'Предпросмотр уже отменён.'}}
  if((!job?.leases.has(ticket)&&count>=maxSubscribers)||(!job&&jobs.size>=maxRegions))return {kind:'error',body:{code:'BUSY',error:'Слишком много предпросмотров OSM. Выберите район позже.'}}
  if(!job){
   job={controller:new AbortController(),leases:new Map()};jobs.set(key,job)
   const current=job
   // Start/join synchronously so the first reply reports the real loader
   // queue status. Already rejected BUSY or cached success settles before
   // the short microtask below; no needless long HTTP request or retry.
   try{load(key,current.controller.signal).then(value=>{if(current.controller.signal.aborted)return;try{current.result={kind:'ready',body:project(value)}}catch(error){current.result={kind:'error',body:previewFault(error)}}},error=>{current.result={kind:'error',body:previewFault(error)}})}catch(error){current.result={kind:'error',body:previewFault(error)}}
  }
  if(!job.leases.has(ticket))count++
  job.leases.set(ticket,now()+leaseMs);schedule()
  await Promise.resolve()
  if(job.result)return job.result
  return {kind:'pending',body:{status:loaderStatus(key)==='queued'?'queued':'building',retryMs:previewPollMs}}
 }
 function close(){if(timer!==undefined)clearTimeout(timer);timer=undefined;for(const job of jobs.values())job.controller.abort();jobs.clear();released.clear();count=0}
 return {poll,release,close}
}
