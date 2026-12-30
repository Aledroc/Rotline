import {performance} from 'node:perf_hooks'
import {writeFileSync} from 'node:fs'
import {district,spawnHero} from '../sim.ts'
import {populationStep} from '../infected/population.ts'
import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {buildScene} from '../worldgen/loader.ts'
import {setOpen} from '../worldgen/scene.ts'

// Synthetic worst-case queue at one open door. The packed positions are not
// a generated population, and the sample excludes rendering, network and disk.
const scene=buildScene('training'),runs=[]
for(let run=0;run<5;run++){
 const world=district('training',scene),player=world.players.p=spawnHero(world,'mechanic')
 Object.assign(player,{x:1500,y:1500});world.mobs=[];world.store.seed='pending-portals-v1';world.settlement.day={rain:0,tempC:16}
 const lower=scene.plans.get(world.sites[4].plan),stair=floorOf(scene,lower).fixtures.find(v=>v.link)
 const upper=scene.plans.get(stair.link.find(id=>scene.plans.get(id)?.level===1))
 const door=floorOf(scene,upper).walls.find(v=>v.id.endsWith('/partition/17'))
 setOpen(world,door,true)
 const groups={}
 for(let g=0;g<4;g++){
  const id=`${14+g},14`,pending=Array.from({length:30},(_,i)=>i),pendingMembers={}
  for(const slot of pending)pendingMembers[String(slot)]={x:1074.3+(slot%5)*.02,y:994.9+Math.floor(slot/5)*.02,level:1,place:4}
  groups[id]={id,cell:id,kind:'residential',budget:30,pending,dormant:[],dead:[],heading:0,fatigue:0,pendingMembers}
 }
 world.population={version:1,groups,last:0}
 world.t=1;emit(world,{x:stair.stand.x+1.5,y:stair.stand.y,level:0,type:'glass',radius:58,t:1})
 let start=performance.now();populationStep(world);const hearing=performance.now()-start
 world.t=500;start=performance.now();populationStep(world);const crossing=performance.now()-start
 const members=Object.values(groups).flatMap(g=>Object.values(g.pendingMembers))
 const advanced=members.filter(m=>m.goal?.nextLevel===0).length
 assertQueue(advanced)
 if(process.env.PENDING_TRACE)writeFileSync(process.env.PENDING_TRACE,JSON.stringify(members))
 runs.push({hearingMs:round(hearing),crossingMs:round(crossing),advanced})
}
function round(n){return Math.round(n*100)/100}
function assertQueue(advanced){if(advanced!==1)throw Error(`Expected one unobstructed crossing; got ${advanced}`)}
console.log(JSON.stringify({scene:'training/hospital',participants:120,groups:4,runs,synthetic:true,network:false,disk:false,render:false}))
