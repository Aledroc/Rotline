import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {performance} from 'node:perf_hooks'
import {buildScene} from '../worldgen/loader.ts'
import {OSM} from '../worldgen/catalog.ts'
import {district} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {hear} from '../sound/propagation.ts'
import {setOpen,change} from '../worldgen/scene.ts'

// This one diagnostic is copied unchanged to the known baseline worktree.
// Compare full Arrival JSON, not only number of listeners or rounded costs.
const key=OSM[0].map.id,scene=buildScene(key),world=district(key,scene)
world.settlement.day={rain:0,tempC:16}
const house=scene.plans.get('osm/way/1056616220@0/0/0'),f=floorOf(scene,house)
const a={x:1815.7851255431026,y:180.56875017323424,level:0},b={x:1808.3102721995585,y:170.96375925828104,level:0}
const sources=[{...a,type:'shot'},{...b,type:'glass'},{...house.approach,level:0,type:'step'},{x:a.x+42,y:a.y+15,level:0,type:'hurt'},{x:a.x-28,y:a.y+15,level:0,type:'grasp'},{x:a.x+10,y:a.y+7,level:0,type:'bash'},{...a,type:'shot',radius:0}]
const listeners=[...f.fixtures.slice(0,20).map(v=>v.stand),...Array.from({length:45},(_,i)=>({x:house.anchor.x-34+i%9*8,y:house.anchor.y-16+Math.floor(i/9)*8,level:0})),{x:a.x+58,y:a.y,level:0}]
const lower=scene.plans.get('osm/way/246468131@0/0/0'),upper=scene.plans.get('osm/way/246468131@1/0/0')
const step0=floorOf(scene,lower).fixtures.find(v=>v.link?.includes(upper.id)),step1=floorOf(scene,upper).fixtures.find(v=>v.link?.includes(lower.id))
assert.ok(step0&&step1,'real two-level residential stair')
const routeResults=[]
for(const mode of [0,1,2]){
 world.settlement.day={rain:mode===2?1:0,tempC:16}
 for(const e of [...house.walls,...f.walls]){
  if(e.kind==='door')setOpen(world,e,mode!==0)
  if(e.kind==='window')change(world,e.id,{curtain:mode===1,windowBoards:mode===2?18:0})
 }
 for(const source of sources)for(const listener of listeners)routeResults.push(hear(world,{...source,t:120,seq:1},listener,true))
 routeResults.push(hear(world,{...step0.stand,type:'horn',t:120,seq:2},step1.stand,true),hear(world,{...step1.stand,type:'horn',t:120,seq:3},step0.stand,true))
}
assert.ok(routeResults.some(x=>x)&&routeResults.some(x=>!x))
const digest=createHash('sha256').update(JSON.stringify(routeResults)).digest('hex')
function sample(n){
 let hits=0,hash=0
 const start=performance.now()
 for(let i=0;i<n;i++)for(const raw of sources){const cue={...raw,t:i,seq:i};for(const l of listeners){const r=hear(world,cue,l,true);if(r){hits++;hash=(Math.imul(hash,31)+Math.round(r.cost*1000))|0}}}
 return {hits,hash,ms:(performance.now()-start)/n}
}
sample(3)
const measured=Array.from({length:3},()=>sample(15))
console.log('ROTLINE_HEARING_EXACT '+JSON.stringify({digest,pairs:routeResults.length,hits:routeResults.filter(Boolean).length,measured}))
