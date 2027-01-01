import {monitorEventLoopDelay,performance} from 'node:perf_hooks'
import type {SimStage} from './sim-detail.ts'

type Metric = {count:number,p50:number,p95:number,p99:number,max:number}
export type ProfileStage = 'tick'|'flowPending'|'flowSkipped'|'cadenceActive'|'cadenceSkipped'|'snapshotComparisons'|'snapshotChains'|'inputToFrame'|'socketQueuedBytes'|'simulation'|'checkpoint'|'serialize'|'write'|'frame'|'network'|'checkpointAsync'|`sim.${SimStage}`
const round=(n:number)=>Math.round(n*100)/100
function summarize(values:number[]):Metric {
 const list=values.slice().sort((a,b)=>a-b)
 const percentile=(q:number)=>round(list[Math.max(0,Math.ceil(list.length*q)-1)]??0)
 return {count:list.length,p50:percentile(.5),p95:percentile(.95),p99:percentile(.99),max:round(list.at(-1)??0)}
}

/** Opt-in measurements only; no gameplay, rate, or save guarantees change. */
export function createTickProfiler(){
 if(process.env.ROTLINE_PROFILE!=='1')return undefined
 const stage=new Map<ProfileStage,number[]>(),delay=monitorEventLoopDelay({resolution:10})
 delay.enable()
 let ticks=0,bytes=0,start=performance.now(),overBudget=0,activeRooms=0,activeClients=0,activeMobs=0
 function sample(name:ProfileStage,ms:number){
  const values=stage.get(name)??[]
  values.push(ms);stage.set(name,values)
 }
 return {
  sample,
  wire(n:number){bytes+=n},
  population(rooms:number,clients:number,mobs:number){
   activeRooms=Math.max(activeRooms,rooms);activeClients=Math.max(activeClients,clients);activeMobs=Math.max(activeMobs,mobs)
  },
  tick(ms:number){
   sample('tick',ms);ticks++
   if(ms>50)overBudget++
   if(ticks<100)return
   const elapsed=(performance.now()-start)/1000
   console.log('ROTLINE_PROFILE '+JSON.stringify({
    ticks,wallSeconds:round(elapsed),overBudget,activeRooms,activeClients,activeMobs,
    stages:Object.fromEntries([...stage].map(([key,values])=>[key,summarize(values)])),
    eventLoopP95:round(delay.percentile(95)/1e6),eventLoopMax:round(delay.max/1e6),
    frameBytesPerSecond:Math.round(bytes/elapsed),heapMiB:round(process.memoryUsage().heapUsed/1048576),rssMiB:round(process.memoryUsage.rss()/1048576)
   }))
   stage.clear();delay.reset();ticks=bytes=overBudget=activeRooms=activeClients=activeMobs=0;start=performance.now()
  }
 }
}
