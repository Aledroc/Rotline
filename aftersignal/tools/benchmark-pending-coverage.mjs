import {district} from '../sim.ts'
import {populationStep} from '../infected/population.ts'
import {emit} from '../sound/events.ts'
import {hear} from '../sound/propagation.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {world as worldPoint} from '../interiors/geometry.ts'
import {planAt,traversable} from '../worldgen/scene.ts'
import {CELL,stream} from '../worldgen/spatial.ts'

// Diagnostic only: hypothetical points are samples, not saved population.
// Compare the current shared representative with six independently sampled
// positions to expose sensitivity to the unmodelled within-cell distribution.
const scene=buildScene('training')
let scenarios=0,samples=0,heard=0,falsePositive=0,falseNegative=0,inside=0,unplaced=0
for(let cx=3;cx<=27;cx+=8)for(let cy=3;cy<=27;cy+=8){
 const w=district('training',scene),id=`${cx},${cy}`
 w.store.seed='pending-coverage-v1'
 const group={id,cell:id,kind:'sparse',budget:6,pending:[0,1,2,3,4,5],dormant:[],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[id]:group},last:0}
 w.t=1;emit(w,{x:cx*CELL+4,y:cy*CELL+(scenarios%2?4:32),level:0,t:1,type:'glass',radius:32})
 populationStep(w)
 const cue=w.events.at(-1),shared=!!w.population.signals?.[0]?.arrivals?.[id]?.pending
 scenarios++
 for(let slot=0;slot<6;slot++){
  const random=stream(w.store.seed,'pending-coverage-experiment',id,slot)
  let point
  for(let i=0;i<32;i++){
   const candidate={x:cx*CELL+1+random()*(CELL-2),y:cy*CELL+1+random()*(CELL-2),level:0}
   if(traversable(scene,w,candidate,candidate)){point=candidate;break}
  }
  if(!point){unplaced++;continue}
  if(planAt(scene,point))inside++
  const individual=!!hear(w,cue,point)
  samples++;if(individual)heard++
  if(shared&&!individual)falsePositive++
  if(!shared&&individual)falseNegative++
 }
}
// Existing indoor goals provide a separate candidate pool. This checks only
// static standability, not occupancy, visibility, touched rooms or entrances.
const candidateWorld=district('training',scene)
let groundPlans=0,plansWithFloor=0,indoorGoals=0,standableGoals=0
for(const plan of scene.plans.values())if(plan.level===0){
 groundPlans++
 const floor=floorOf(scene,plan)
 if(!floor)continue
 plansWithFloor++
 for(const goal of floor.goals){
  indoorGoals++
  const point=worldPoint(floor.frame,goal.local,floor.level)
  if(traversable(scene,candidateWorld,point,point))standableGoals++
 }
}
console.log(JSON.stringify({scenarios,samples,heard,sharedOnly:falsePositive,sampleOnly:falseNegative,inside,unplaced,
 groundPlans,plansWithFloor,indoorGoals,standableGoals},null,2))
