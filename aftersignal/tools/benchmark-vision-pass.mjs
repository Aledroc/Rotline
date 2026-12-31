import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {inflatePlan} from '../worldgen/plan-codec.ts'
import {createScene,newVisionMemo,traversable} from '../worldgen/scene.ts'
import {shapeBounds} from '../worldgen/shape.ts'

// Actual OSM building geometry, not a server simulation or performance acceptance.
const raw=JSON.parse(gunzipSync(readFileSync(new URL('../geo/city.json.gz',import.meta.url)))).base
const scene=createScene({...raw,plans:raw.plans.map(inflatePlan),roads:[],masks:[],fuelStations:[],overview:{header:raw.header,paths:[],footprints:[],water:[],green:[]}})
const geo={id:raw.header.id,version:raw.header.version,source:raw.header.source,seed:raw.header.seed,interiors:scene.interiorVersion,changes:{},blocked:[]}
const world={geo,sites:raw.places.map((p,i)=>({...p,id:'site'+i,open:false,empty:false}))}
const plan=scene.plans.get('osm/way/1056616220@0/0/0')
const actors=Array.from({length:64},(_,i)=>({x:plan.anchor.x-6+i%8*1.6,y:plan.anchor.y-6+Math.floor(i/8)*1.6,level:0}))
const mobs=Array.from({length:120},(_,i)=>({x:plan.anchor.x-14+i%12*2.5,y:plan.anchor.y-12+Math.floor(i/12)*2.6,level:0}))
const all=[...actors,...mobs]
const rays=mobs.flatMap(a=>actors.filter(b=>Math.hypot(a.x-b.x,a.y-b.y)<24).map(b=>[a,b]))
function run(fast,n){
 let hash=0
 const start=performance.now()
 for(let i=0;i<n;i++){
  const memo=fast?newVisionMemo(scene,all):undefined
  for(const [a,b] of rays)hash=(Math.imul(hash,31)+Number(traversable(scene,world,a,b,'vision','',memo)))|0
 }
 return {hash,ms:(performance.now()-start)/n}
}
for(const [a,b] of rays){const memo=newVisionMemo(scene,all);assert.equal(traversable(scene,world,a,b,'vision','',memo),traversable(scene,world,a,b,'vision'))}
run(false,3);run(true,3)
for(let i=0;i<3;i++){
 const a=i%2?run(true,20):run(false,20),b=i%2?run(false,20):run(true,20)
 assert.equal(a.hash,b.hash)
 console.log(JSON.stringify({rays:rays.length,old:(i%2?b:a).ms,exact:(i%2?a:b).ms,hash:a.hash}))
}
