import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {between,grow,SpatialIndex,touches} from '../worldgen/spatial.ts'
import {intersects} from '../worldgen/shape.ts'

// A microbenchmark of repeated windows around an authored two-floor building.
// Not the actual 32/64-client live-server result. Compare with the pre-cache
// query (including the existing one-bucket fast path), not a full linear scan.
const walls=[]
function wall(level,x,y,u,v){
 const a={x,y},b={x:u,y:v}
 walls.push({id:walls.length,level,a,b,bounds:between(a,b),solid:walls.length%7!==0})
}
for(let level=0;level<2;level++){
 for(let x=997;x<1023;x+=2){
  wall(level,x,957,x+2,957);wall(level,x,975,x+2,975)
  wall(level,x,964,x+2,964);wall(level,x,968,x+2,968)
 }
 for(let y=957;y<975;y+=2){
  wall(level,997,y,997,y+2);wall(level,1023,y,1023,y+2)
  wall(level,1007,y,1007,y+2);wall(level,1016,y,1016,y+2)
 }
}
const index=new SpatialIndex(walls,12,128)
function oldQuery(b){
 const x0=Math.floor(b.left/index.size),y0=Math.floor(b.bottom/index.size)
 const x1=Math.max(x0,Math.ceil(b.right/index.size)-1),y1=Math.max(y0,Math.ceil(b.top/index.size)-1)
 if(x0===x1&&y0===y1){
  const bucket=index.buckets.get(x0+','+y0)
  if(!bucket?.length)return []
  if(bucket.length===1)return touches(b,bucket[0].bounds)?[bucket[0]]:[]
  const found=new Set()
  for(const v of bucket)if(touches(b,v.bounds))found.add(v)
  return [...found]
 }
 const found=new Set()
 for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++){
  const bucket=index.buckets.get(x+','+y)
  if(bucket)for(const v of bucket)if(touches(b,v.bounds))found.add(v)
 }
 return [...found]
}
const players=Array.from({length:64},(_,i)=>({x:1007+(i%8)*1.6,y:962+Math.floor(i/8)*1.4,level:0}))
const mobs=Array.from({length:120},(_,i)=>({x:998+(i%12)*2.5,y:956+Math.floor(i/12)*2.6,level:0}))
let state=0x94a2ce15
function random(){state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>0)/4294967296}
const rays=mobs.flatMap(a=>players.map(b=>({a,b,q:grow(between(a,b),.09)})))
const mixed=Array.from({length:10000},()=>{
 const a={x:random()*2048,y:random()*2048,level:0},b={x:a.x+random()*30-15,y:a.y+random()*30-15,level:0}
 return {a,b,q:grow(between(a,b),.09)}
})
const blocker=(a,b)=>s=>s.level===a.level&&s.solid&&intersects(a,b,s.a,s.b)
const old=(a,b,q)=>oldQuery(q).some(blocker(a,b))
const current=(a,b,q)=>index.some(q,blocker(a,b))
const queryOld=(a,b,q)=>oldQuery(q).reduce((h,s)=>(Math.imul(h,31)+s.id)|0,0)
const queryNew=(a,b,q)=>index.query(q).reduce((h,s)=>(Math.imul(h,31)+s.id)|0,0)
function run(fn,which,n){
 let hash=0
 const start=performance.now()
 for(let i=0;i<n;i++)for(const {a,b,q} of which)hash=(Math.imul(hash,31)+Number(fn(a,b,q)))|0
 return {ms:(performance.now()-start)/n,hash}
}
function bench(label,old,current,work,n){
 const base=[],opt=[]
 for(const {a,b,q} of work)assert.equal(current(a,b,q),old(a,b,q))
 run(old,work,3);run(current,work,3)
 for(let i=0;i<3;i++){
  let a,b
  if(i%2){b=run(current,work,n);a=run(old,work,n)}
  else{a=run(old,work,n);b=run(current,work,n)}
  assert.equal(a.hash,b.hash)
  base.push(a.ms);opt.push(b.ms)
 }
 console.log(JSON.stringify({label,queries:work.length,iterations:n,referenceMs:base,cachedMs:opt}))
}
bench('ordered query repeated local windows',queryOld,queryNew,rays,25)
bench('exact blocker first hit, repeated local windows',old,current,rays,25)
bench('cold sparse queries',old,current,mixed,15)
