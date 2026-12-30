import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {setOpen} from '../worldgen/scene.ts'
import {emit} from '../sound/events.ts'
import {populationStep} from '../infected/population.ts'
import {performance} from 'node:perf_hooks'

// Diagnostic only. Distant members share the same cell near a police station;
// each sample includes a newly emitted shot and acoustic propagation.
const scene=buildScene('training'),results=[],same=process.env.POP_BENCH_SAME==='1'
for(const count of [1,10,30,120]){
 const samples=[]
 for(let trial=0;trial<6;trial++){
  const w=district('training',scene),plan=scene.plans.get(w.sites[3].plan)
  const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)
  setOpen(w,side,true)
  const groups={}
  for(let i=0;i<count;i++){
   const id=(3+Math.floor(i/24))+',5'
   const group=groups[id]??={id,cell:'15,15',kind:'residential',budget:0,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
   group.dormant.push({x:1010+(same?0:(i%10)*.02),y:962+(same?0:Math.floor(i/10)*.02),level:0,hp:100,cool:0,
    populationGroup:id,populationSlot:group.dormant.length})
   group.budget++
  }
  w.mobs=[];w.t=1;w.population={version:1,groups,last:0}
  emit(w,{x:1013.7,y:971,level:0,type:'shot',t:w.t,radius:58})
  const start=performance.now()
  populationStep(w)
  const elapsed=performance.now()-start
  if(trial)samples.push(elapsed)
 }
 samples.sort((a,b)=>a-b)
 results.push({count,p50:Math.round(samples[2]*100)/100,p95:Math.round(samples[4]*100)/100,samples:5})
}
console.log(JSON.stringify({scene:'training/police',description:same?'new event, exactly coincident bodies':'new event, off-screen bodies within 25 cm',results}))
