/** Two CPU workers total. One slot is always available to a packaged map when
 * live Overpass is slow. An additional live request may wait; arbitrary map
 * clicks must not accumulate unbounded work. Only completed scenes enter LRU.
 * Cancel only a not-yet-started job whose last temporary preview left. A
 * started import finishes once (and may pin genuine bytes); game admission,
 * prewarm and legacy callers retain their durable claim. */
export function districtLoads<T>(build:(key:string,local:boolean,vector:boolean)=>Promise<T>){
 const ready=new Map<string,T>()
 type Job={key:string,vector:boolean,local:boolean,task:Promise<T>,resolve:(value:T)=>void,reject:(e:unknown)=>void,started:boolean,durable:boolean,subscribers:number}
 const pending=new Map<string,Job>(),waiting:Job[]=[];let active=0,live=0
 const abandoned=()=>new DOMException('Предпросмотр отменён','AbortError')
 function dispatch(){
  while(active<2){
   let i=live?-1:waiting.findIndex(job=>!job.local)
   if(i<0)i=waiting.findIndex(job=>job.local)
   if(i<0)return
   const [job]=waiting.splice(i,1)
   job.started=true;active++;if(!job.local)live++
   const release=()=>{pending.delete(job.key);active--;if(!job.local)live--;dispatch()}
   Promise.resolve().then(()=>build(job.key,job.local,job.vector)).then(value=>{
    ready.set(job.key,value)
    if(ready.size>3)ready.delete(ready.keys().next().value!)
    release();job.resolve(value)
   },error=>{release();job.reject(error)})
  }
 }
 function cancelQueued(job:Job){
  if(job.started||job.durable||job.subscribers)return
  const i=waiting.indexOf(job);if(i<0)return
  waiting.splice(i,1);pending.delete(job.key);job.reject(abandoned());dispatch()
 }
 function subscribe(job:Job,signal?:AbortSignal):Promise<T>{
  if(!signal){job.durable=true;return job.task}
  if(signal.aborted){cancelQueued(job);return Promise.reject(abandoned())}
  job.subscribers++
  return new Promise<T>((resolve,reject)=>{
   let settled=false
   const detach=()=>{if(settled)return false;settled=true;signal.removeEventListener('abort',cancel);job.subscribers--;return true}
   const cancel=()=>{if(!detach())return;reject(abandoned());cancelQueued(job)}
   signal.addEventListener('abort',cancel,{once:true})
   // Both branches consume the shared promise even if this caller has left.
   job.task.then(value=>{if(detach())resolve(value)},error=>{if(detach())reject(error)})
  })
 }
 function load(key:string,classify:boolean|(()=>boolean),signal?:AbortSignal,vector=false):Promise<T>{
  if(signal?.aborted)return Promise.reject(abandoned())
  if(ready.has(key)){const value=ready.get(key)!;ready.delete(key);ready.set(key,value);return Promise.resolve(value)}
  const existing=pending.get(key);if(existing)return subscribe(existing,signal)
  const local=typeof classify==='function'?classify():classify
  if(local?waiting.filter(j=>j.local).length>=4:waiting.some(j=>!j.local))return Promise.reject(Object.assign(Error('Регион временно недоступен: подготовка других районов'),{code:'BUSY'}))
  let resolve!:Job['resolve'],reject!:Job['reject']
  const task=new Promise<T>((yes,no)=>{resolve=yes;reject=no})
  const job:Job={key,vector,local,task,resolve,reject,started:false,durable:false,subscribers:0}
  pending.set(key,job);waiting.push(job)
  const result=subscribe(job,signal);dispatch();return result
 }
 return Object.assign(load,{status:(key:string):'queued'|'building'|'ready'|undefined=>ready.has(key)?'ready':pending.has(key)?pending.get(key)!.started?'building':'queued':undefined})
}
