import {district,spawnHero,tick} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {commonFrame,worldFrame} from '../inventory/public.ts'
import {buildScene} from '../worldgen/loader.ts'
import {performance} from 'node:perf_hooks'

// Four stationary players in a new world with the highest population mode.
// This includes simulation and frame serialization, but no network or disk I/O.
const scene=buildScene('training'),w=district('training',scene,{mode:'silence',spread:'normal'})
const ids=['a','b','c','d'],inputs=new Map()
for(const [i,id] of ids.entries()){
 w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i)
 readyActor(w,id)
 inputs.set(id,{x:0,y:0,run:false,slow:false})
}
const times=[]
let maximumBodies=0,bytes=0
for(let i=0;i<1200;i++){
 const start=performance.now()
 tick(w,inputs)
 const base=commonFrame(w)
 for(const id of ids)bytes+=Buffer.byteLength(worldFrame(w,id,base))
 times.push(performance.now()-start)
 maximumBodies=Math.max(maximumBodies,w.mobs.length)
}
times.sort((a,b)=>a-b)
const round=n=>Math.round(n*100)/100
console.log(JSON.stringify({scene:'training',mode:w.rules.mode,players:4,ticks:times.length,
 p50:round(times[599]),p95:round(times[1139]),p99:round(times[1187]),max:round(times.at(-1)),
 maximumBodies,remainingBodies:w.mobs.length,averageRawBytesPerTick:Math.round(bytes/times.length),
 snapshotBytes:Buffer.byteLength(JSON.stringify(w)),hp:ids.map(id=>Math.ceil(w.players[id].hp))}))
