/** Two CPU workers total. One slot is always available to a packaged map when
 * live Overpass is slow. An additional live request may wait; arbitrary map
 * clicks must not accumulate unbounded work. Only completed scenes enter LRU. */
export function districtLoads<T>(build:(key:string,local:boolean)=>Promise<T>){
 const ready=new Map<string,T>(),pending=new Map<string,Promise<T>>()
 type Job={key:string,local:boolean,resolve:(value:T)=>void,reject:(e:unknown)=>void}
 const waiting:Job[]=[];let active=0,live=0
 function dispatch(){
  while(active<2){
   let i=live?-1:waiting.findIndex(job=>!job.local)
   if(i<0)i=waiting.findIndex(job=>job.local)
   if(i<0)return
   const [job]=waiting.splice(i,1)
   active++;if(!job.local)live++
   const release=()=>{pending.delete(job.key);active--;if(!job.local)live--;dispatch()}
   Promise.resolve().then(()=>build(job.key,job.local)).then(value=>{
    ready.set(job.key,value)
    if(ready.size>3)ready.delete(ready.keys().next().value!)
    release();job.resolve(value)
   },error=>{release();job.reject(error)})
  }
 }
 return (key:string,classify:boolean|(()=>boolean)):Promise<T>=>{
  if(ready.has(key)){const value=ready.get(key)!;ready.delete(key);ready.set(key,value);return Promise.resolve(value)}
  const existing=pending.get(key);if(existing)return existing
  const local=typeof classify==='function'?classify():classify
  if(local?waiting.filter(j=>j.local).length>=4:waiting.some(j=>!j.local))return Promise.reject(Error('Регион временно недоступен: подготовка других районов'))
  let job!:Job
  const task=new Promise<T>((resolve,reject)=>{job={key,local,resolve,reject}})
  pending.set(key,task);waiting.push(job);dispatch()
  return task
 }
}
