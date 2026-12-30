import {district,spawnHero,tick} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {emit} from '../sound/events.ts'
import {chooseForm} from '../infected/forms.ts'
import {performance} from 'node:perf_hooks'

// Diagnostic, not a pass/fail budget. Every repetition emits a new event and
// constructs independent bodies. Positions deliberately form a close cluster.
const scene=buildScene('training')
const results=[]
for(const count of [1,10,30,120]){
 const samples=[],cpu=[]
 for(let trial=0;trial<6;trial++){
  const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
  Object.assign(p,{x:1013.7,y:971})
  w.mobs=Array.from({length:count},(_,i)=>({x:1010+(i%10)*.01,y:966+Math.floor(i/10)*.01,hp:100,cool:0,form:chooseForm('benchmark','body-'+i)}))
  const inputs=new Map([['p',{x:0,y:0,run:false,slow:false}]])
  emit(w,{x:p.x,y:p.y,type:'shot',t:w.t,radius:58})
  const usage=process.cpuUsage()
  const start=performance.now()
  tick(w,inputs)
  const elapsed=performance.now()-start
  const used=process.cpuUsage(usage)
  if(trial){samples.push(elapsed);cpu.push((used.user+used.system)/1000)}
 }
 samples.sort((a,b)=>a-b)
 cpu.sort((a,b)=>a-b)
 results.push({count,p50:Math.round(samples[2]*100)/100,p95:Math.round(samples[4]*100)/100,cpuP95:Math.round(cpu[4]*100)/100,samples:5})
}
console.log(JSON.stringify({node:process.version,scene:'training/police',description:'new event, bodies within 10 cm',results}))
