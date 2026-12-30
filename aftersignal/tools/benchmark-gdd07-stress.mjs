import assert from 'node:assert/strict'
import {performance} from 'node:perf_hooks'
import {clear,district,spawnHero,tick} from '../sim.ts'
import {followStock,populate} from '../infected/origin.ts'
import {chooseForm} from '../infected/forms.ts'
import {readyActor} from '../inventory/state.ts'
import {commonFrame,worldFrame} from '../inventory/public.ts'
import {buildScene} from '../worldgen/loader.ts'
import {emit} from '../sound/events.ts'

// Diagnostic subset of GDD-21, not an acceptance test: this implementation
// has one van, not twelve simulated vehicles, and this omits network and disk.
const scene=buildScene('training'),w=district('training',scene)
w.store.seed='gdd07-stress-v1'
const ids=['a','b','c','d'],inputs=new Map(),centre={x:1013.7,y:971,level:0}
for(const [i,id] of ids.entries()){
 const hero=w.players[id]=spawnHero(w,i%2?'medic':'mechanic',i)
 Object.assign(hero,{x:centre.x+i*.15,y:centre.y,level:0})
 readyActor(w,id);inputs.set(id,{x:0,y:0,run:false,slow:false})
}
const positions=[]
for(let y=956;y<=982;y+=.8)for(let x=998;x<=1028;x+=.8){
 const point={x,y,level:0}
 if(Math.hypot(x-centre.x,y-centre.y)>3&&clear(w,point))positions.push(point)
}
assert.ok(positions.length>=120)
const bodies=w.mobs.slice(0,7)
for(let i=0;i<120;i++){
 const body=bodies[i]??{...positions[i],hp:100,cool:0}
 Object.assign(body,positions[i])
 if(body.lootRoot)followStock(w,body)
 else populate(w,body,'resident')
 body.form=chooseForm(w.store.seed,body.uid)
 bodies[i]=body
}
w.mobs=bodies
w.settlement.day={rain:1,tempC:16}
w.store.spots=[{x:1015,y:970,level:0,kind:'fire',until:1000},
 {x:1009,y:966,level:0,kind:'fire',until:1000}]
const times=[],wire=[],slow=[]
let maxActive=0
for(let i=0;i<120;i++){
 if(i%30===0)emit(w,{...centre,type:'shot',radius:58,t:w.t})
 const start=performance.now()
 tick(w,inputs)
 const simulation=performance.now()-start
 const base=commonFrame(w)
 for(const id of ids)wire.push(Buffer.byteLength(worldFrame(w,id,base)))
 const elapsed=performance.now()-start
 times.push(elapsed)
 if(elapsed>50)slow.push({tick:i+1,total:Math.round(elapsed*100)/100,simulation:Math.round(simulation*100)/100,
  events:[...new Set(w.events.map(e=>e.type))],bodies:w.mobs.length})
 maxActive=Math.max(maxActive,w.mobs.length)
}
times.sort((a,b)=>a-b)
const round=n=>Math.round(n*100)/100
console.log(JSON.stringify({scene:'training/police',players:4,active:maxActive,vehicles:1,rain:true,fires:2,
 ticks:times.length,p50:round(times[59]),p95:round(times[113]),p99:round(times[118]),max:round(times.at(-1)),
 avgRawBytesPerPlayerPerTick:Math.round(wire.reduce((a,b)=>a+b,0)/wire.length),
 survivors:ids.filter(id=>w.players[id].hp>0).length,network:false,disk:false,slow}))
