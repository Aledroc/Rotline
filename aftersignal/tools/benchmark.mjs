import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'
import {firstView,attachView,tilesMessage,streamState} from '../worldgen/sync.ts'
import {directions} from '../worldgen/transport.ts'
import {traversable} from '../worldgen/scene.ts'
import {worldFrame,commonFrame} from '../inventory/public.ts'
import {readyActor} from '../inventory/state.ts'
import {view} from '../inventory/access.ts'
import {district,spawnHero,stepRoom} from '../sim.ts'
import {deflateRawSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'

const results=[]
const rounded=x=>Math.round(x*1000)/1000
const timed=fn=>{
 const start=performance.now(),value=fn()
 return {value,ms:rounded(performance.now()-start)}
}
function benchmark(n,fn){
 const runs=[]
 for(let i=0;i<n+25;i++){
  const t=timed(()=>fn(i)).ms
  if(i>=25)runs.push(t)
 }
 runs.sort((a,b)=>a-b)
 const pct=q=>runs[Math.ceil(q*runs.length)-1]
 return {n,p50:pct(.50),p95:pct(.95),max:runs.at(-1)}
}
const size=value=>Buffer.byteLength(JSON.stringify(value))
for(const key of [OSM[0].map.id,OSM[1].fill.id,'55.79,49.12~city']){
 globalThis.gc?.()
 const initial=process.memoryUsage().heapUsed
 const {value:scene,ms:prepare}=timed(()=>buildScene(key))
 const w=district(key,scene),inputs=new Map()
 for(let i=0;i<4;i++){
  const id='00000000-0000-0000-0000-'+String(i).padStart(12,'0')
  w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i)
  readyActor(w,id)
  inputs.set(id,{x:0,y:0,run:false,slow:false})
 }
 const p=Object.values(w.players)[0]
 const {ms:initialAssembly}=timed(()=>attachView(scene,firstView(scene)))
 const {value:tiles,ms:stream}=timed(()=>tilesMessage(scene,streamState(),p))
 const {value:route,ms:graph}=timed(()=>directions(scene,w,w.sites[1],4,'car'))
 assert.ok(route.path)
 const navigation=benchmark(25,i=>directions(scene,w,w.sites[1],2+i%3,'car'))
 const path=scene.map.routes[2]
 const collision100=benchmark(100,i=>{
  for(let j=0;j<100;j++){
   const k=(i+j)%(path.length-1)
   traversable(scene,w,path[k],path[k+1],'cart')
  }
 })
 const step=benchmark(1200,i=>{
  const angle=i*.12
  for(const [j,d] of [...inputs.values()].entries()){
   d.x=Math.sin(angle+j);d.y=Math.cos(angle+j)
  }
  stepRoom(w,inputs)
  const common=commonFrame(w)
  for(const id of inputs.keys())worldFrame(w,id,common,i)
 })
 const first=inputs.keys().next().value
 const logical=worldFrame(w,first)
 const inventory=JSON.stringify({inventory:view(w,first)})
 assert.ok(!logical.includes(w.store.seed)&&!inventory.includes(w.store.seed))
 globalThis.gc?.()
 const stats={key,prepare,graph,initialAssembly,stream,step,collision100,navigation,
  initialBytes:Buffer.byteLength(tiles),compressedBytes:deflateRawSync(tiles).byteLength,
  saveBytes:size(w),inventoryBytes:Buffer.byteLength(inventory),inventoryDeflated:deflateRawSync(inventory).byteLength,rawBytesSec:Buffer.byteLength(logical)*20,deflateBytesSec:deflateRawSync(logical).byteLength*20,
  heapMiB:rounded((process.memoryUsage().heapUsed-initial)/1048576),totalHeapMiB:rounded(process.memoryUsage().heapUsed/1048576)}
 results.push(stats)
 console.log(JSON.stringify(stats))
 assert.ok(stats.step.p95<35,'Тик превысил 35 мс')
 assert.ok(stats.initialBytes<8e6,'Область более 8 МБ')
}
if(process.env.PROFILE_REPORT)writeFileSync(process.env.PROFILE_REPORT,JSON.stringify({node:process.version,platform:process.platform,results},null,2))
