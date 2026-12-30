import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {cells,SpatialIndex,touches} from '../worldgen/spatial.ts'

// Diagnostic microbenchmark: reproducible geometry, alternating order and
// identical query results. It does not replace the GDD-21 game scene.
let state=0x5ca1ab1e
const random=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296}
const values=Array.from({length:4000},(_,id)=>{
 const left=random()*2048,bottom=random()*2048,width=1+random()*30,height=1+random()*30
 return {id,bounds:{left,bottom,right:left+width,top:bottom+height}}
})
const index=new SpatialIndex(values,16)
const queries=Array.from({length:40000},()=>{
 const left=random()*2048,bottom=random()*2048,width=random()*20,height=random()*20
 return {left,bottom,right:left+width,top:bottom+height}
})
function reference(b){
 const found=new Set()
 for(const key of cells(b,index.size))for(const value of index.buckets.get(key)??[])
  if(touches(b,value.bounds))found.add(value)
 return [...found]
}
function run(query){
 let hash=0,total=0
 const start=performance.now()
 for(const box of queries)for(const value of query(box)){
  hash=(Math.imul(hash,31)+value.id)|0;total++
 }
 return {ms:performance.now()-start,hash,total}
}
// Warm up both implementations, then alternate their order to reduce drift.
const original=box=>reference(box),current=box=>index.query(box)
run(original);run(current)
const times={reference:[],current:[]}
for(let i=0;i<6;i++){
 const order=i%2?[['current',current],['reference',original]]:[['reference',original],['current',current]]
 const result={}
 for(const [name,fn] of order){result[name]=run(fn);times[name].push(result[name].ms)}
 assert.deepEqual([result.current.hash,result.current.total],[result.reference.hash,result.reference.total])
}
for(const name of Object.keys(times))times[name]=times[name].map(ms=>Math.round(ms*100)/100)
console.log(JSON.stringify({queries:queries.length,objects:values.length,rounds:6,timesMs:times}))
