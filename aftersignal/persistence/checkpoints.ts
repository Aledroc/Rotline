import {replaceSave} from '../replace-save.ts'
import {randomUUID} from 'node:crypto'
import {writeFile} from 'node:fs/promises'
import {existsSync,unlinkSync} from 'node:fs'
import {performance} from 'node:perf_hooks'

type Candidate={generation:number,data:string}
type Options={
 write?:(path:string,data:string)=>Promise<void>,
 completed?:(ms:number,committed:boolean)=>void,
 failed?:(error:unknown)=>void
}
/** Ordinary periodic checkpoints only. Critical state and WAL commits retain
 * their existing synchronous durability contract. One writer, latest pending
 * snapshot, unique temp file and generation barrier against stale rename. */
export function periodicCheckpoints(file:string,options:Options={}){
 const temporary=file+'.checkpoint-'+randomUUID()+'.tmp'
 const write=options.write??((path,data)=>writeFile(path,data,{flush:true}))
 let generation=0,barrier=0,pending:Candidate|undefined,running=false
 const idleWaiters: Array<()=>void>=[]
 function removeTemp(){if(existsSync(temporary))unlinkSync(temporary)}
 async function drain(){
  if(running)return
  running=true
  try{
   while(pending){
    const candidate=pending;pending=undefined
    const start=performance.now()
    try{
     await write(temporary,candidate.data)
     const current=candidate.generation>barrier
     // The generation check and atomic rename are one synchronous JS turn.
     // A critical save or room close invalidates older in-flight work.
     if(current)replaceSave(file,temporary)
     else removeTemp()
     options.completed?.(performance.now()-start,current)
    }catch(error){
     try{removeTemp()}catch{}
     options.failed?.(error)
    }
   }
  }finally{
   running=false
   if(pending)void drain()
   else for(const done of idleWaiters.splice(0))done()
  }
 }
 return {
  schedule(data:string){pending={generation:++generation,data};void drain()},
  invalidate(){barrier=++generation;pending=undefined},
  idle(){return running||pending?new Promise<void>(resolve=>idleWaiters.push(resolve)):Promise.resolve()}
 }
}
