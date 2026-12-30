import {performance} from 'node:perf_hooks'
import {district,spawnHero,tick} from '../sim.ts'
import {preparePopulation} from '../infected/population.ts'
import {buildScene} from '../worldgen/loader.ts'
import {emit} from '../sound/events.ts'

// Diagnostic only: a short single-player scene without network or disk.
// This does not model the complete GDD-21 acceptance scene.
const scene=buildScene('training'),world=district('training',scene)
world.mobs=[];world.store.seed='pending-perf-fixed';preparePopulation(world)
const player=world.players.p=spawnHero(world,'mechanic')
Object.assign(player,{x:1013.7,y:971,level:0})
const inputs=new Map([['p',{x:0,y:0,run:false,slow:false}]])
const durations=[]
for(let i=0;i<80;i++){
 if(i%20===0)emit(world,{x:player.x,y:player.y,level:0,type:'horn',radius:80,t:world.t})
 const start=performance.now();tick(world,inputs);durations.push(performance.now()-start)
}
const groups=Object.values(world.population.groups)
const members=groups.reduce((n,g)=>n+Object.keys(g.pendingMembers??{}).length,0)
const entries=groups.reduce((n,g)=>n+Object.values(g.pendingMembers??{}).filter(m=>m.entry).length,0)
durations.sort((a,b)=>a-b)
const round=n=>Math.round(n*100)/100
console.log(JSON.stringify({scene:'training/police',players:1,ticks:durations.length,groups:groups.length,
 reserved:members,entryProofs:entries,live:world.mobs.length,p50Ms:round(durations[39]),p95Ms:round(durations[75]),
 maxMs:round(durations.at(-1)),heapMiB:round(process.memoryUsage().heapUsed/1048576),network:false,disk:false}))
