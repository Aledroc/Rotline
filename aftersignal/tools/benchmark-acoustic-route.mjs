import {performance} from 'node:perf_hooks'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {planAt,traversable} from '../worldgen/scene.ts'
import {emit} from '../sound/events.ts'
import {hear} from '../sound/propagation.ts'

// Diagnostic only: listener sound search, no actor movement, network or disk.
const scene=buildScene('training'),w=district('training',scene)
const plan=scene.plans.get(w.sites[4].plan),stair=floorOf(scene,plan).fixtures.find(v=>v.link)
const upper=scene.plans.get(stair.link.find(id=>scene.plans.get(id)?.level===1)),listeners=[]
for(let y=987;y<=1005&&listeners.length<120;y+=.8)for(let x=1073;x<=1106&&listeners.length<120;x+=.8){
 const q={x,y,level:1}
 if(planAt(scene,q)?.id===upper.id&&traversable(scene,w,q,q))listeners.push(q)
}
if(listeners.length!==120)throw Error('Недостаточно точек слушателей')
emit(w,{x:stair.stand.x+1.5,y:stair.stand.y,level:0,type:'glass',radius:58,t:w.t})
const cue=w.events[0],runs=[]
let last,coldMs=0
for(let i=0;i<6;i++){
 const start=performance.now(),results=listeners.map(q=>hear(w,cue,q)),ms=performance.now()-start
 last={heard:results.filter(Boolean).length,chains:results.filter(a=>a?.steps).length,
  costSum:Math.round(results.reduce((sum,a)=>sum+(a?.cost??0),0)*1000)/1000}
 if(i)runs.push(Math.round(ms*100)/100)
 else coldMs=Math.round(ms*100)/100
}
console.log(JSON.stringify({version:w.version,listeners:listeners.length,coldMs,warmRunsMs:runs,...last,
 network:false,disk:false,routing:false}))
