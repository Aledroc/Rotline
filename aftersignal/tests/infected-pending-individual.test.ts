import assert from 'node:assert/strict'
import test from 'node:test'
import {district,spawnHero,type Input} from '../sim.ts'
import {populationStep,preparePopulation,type PopulationGroup} from '../infected/population.ts'
import {emit} from '../sound/events.ts'
import {buildScene} from '../worldgen/loader.ts'
import {planAt,setOpen,traversable} from '../worldgen/scene.ts'
import {floorOf} from '../interiors/layout.ts'
import {world as worldPoint} from '../interiors/geometry.ts'
import {cellId} from '../worldgen/spatial.ts'
import {migrate,restore} from '../persistence.ts'
import {commonFrame} from '../inventory/public.ts'

const scene=buildScene('training')
function fixture(){
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500});w.mobs=[];w.settlement.day={rain:0,tempC:16}
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:2,pending:[0,1],dormant:[],dead:[],heading:0,fatigue:0,
  pendingMembers:{'0':{x:250,y:352,level:0,place:'resident'},'1':{x:195,y:352,level:0,place:'resident'}}}
 w.population={version:1,groups:{[group.id]:group},last:0}
 return {w,p,group}
}

test('Резерв · отдельные позиции слышат и перемещаются независимо после перезапуска',()=>{
 const {w,group}=fixture()
 assert.equal(traversable(scene,w,group.pendingMembers!['0'],{x:314,y:352,level:0}),true)
 w.t=1;emit(w,{x:280,y:352,level:0,type:'glass',radius:32,t:w.t});populationStep(w)
 assert.ok(group.pendingMembers!['0'].goal)
 assert.equal(group.pendingMembers!['1'].goal,undefined)
 assert.ok(w.population!.signals![0].arrivals![group.id].members!['0'])
 assert.equal(w.population!.signals![0].arrivals![group.id].members!['1'],undefined)
 const saved=JSON.parse(JSON.stringify(w)),copy=JSON.stringify(saved),next=restore(saved,'training',scene)
 assert.equal(JSON.stringify(saved),copy)
 next.players.p.online=true;next.t=500;populationStep(next)
 const members=next.population!.groups[group.id].pendingMembers!
 assert.equal(members['0'].x,314)
 assert.equal(members['1'].x,195)
 const again=restore(JSON.parse(JSON.stringify(next)),'training',scene)
 assert.deepEqual(again.population!.groups[group.id].pendingMembers,members)
 next.t=501;emit(next,{x:320,y:352,level:0,type:'glass',radius:32,t:next.t});populationStep(next)
 assert.equal(members['0'].goal?.seq,2)
 assert.equal(members['1'].goal,undefined)
 assert.equal(commonFrame(next).includes('pendingMembers'),false)
})

test('Резерв · активация не передаёт чужой сигнал и не дублирует слоты',()=>{
 const {w,p,group}=fixture()
 w.t=1;emit(w,{x:280,y:352,level:0,type:'glass',radius:32,t:w.t});populationStep(w)
 Object.assign(p,{x:350,y:352})
 const inputs=new Map<string,Input>([['p',{x:0,y:0,run:false,slow:false,viewRadius:1}]])
 for(let t=5;t<=50&&w.mobs.length<2;t+=5){w.t=t;populationStep(w,inputs)}
 assert.equal(w.mobs.length,2)
 const heard=w.mobs.find(m=>m.populationSlot===0)!,silent=w.mobs.find(m=>m.populationSlot===1)!
 assert.equal(heard.heard?.seq,1)
 assert.equal(silent.heard,undefined)
 assert.deepEqual(group.pending,[])
 assert.deepEqual(group.pendingMembers,{})
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(next.mobs.length,2)
 assert.equal(new Set(next.mobs.map(m=>m.uid)).size,2)
})

test('Резерв · миграция v18 оставляет старую общую цель и отклоняет откат',()=>{
 const {w,group}=fixture()
 delete group.pendingMembers
 group.goal={x:280,y:352,level:0,until:1000,seq:0}
 const raw=JSON.parse(JSON.stringify(w));raw.version=18
 const saved=JSON.stringify(raw),next=restore(raw,'training',scene)
 assert.equal(JSON.stringify(raw),saved)
 assert.equal(next.version,19)
 assert.deepEqual(next.population!.groups[group.id].goal,raw.population.groups[group.id].goal)
 assert.equal(next.population!.groups[group.id].pendingMembers,undefined)
 assert.throws(()=>migrate(next,18),/Несовместимый мир/)
 const corrupt=JSON.parse(JSON.stringify(w));corrupt.population.groups[group.id].pendingMembers={'7':{x:250,y:352,place:'resident'}}
 assert.throws(()=>restore(corrupt,'training',scene),/Повреждены позиции резерва/)
})

test('Резерв · уже проверенная комната не получает нового жителя',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 const plan=scene.plans.get(w.sites[4].plan!)!,floor=floorOf(scene,plan)!
 const point=floor.goals.map(goal=>worldPoint(floor.frame,goal.local,floor.level))
  .find(candidate=>planAt(scene,candidate)?.id===plan.id&&traversable(scene,w,candidate,candidate))!
 assert.ok(point)
 const id=cellId(point),group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0,
  pendingMembers:{'0':{...point,place:4}}}
 w.mobs=[];w.population={version:1,groups:{[id]:group},last:0}
 w.sites[4].open=true
 Object.assign(p,{x:point.x+50,y:point.y})
 const inputs=new Map<string,Input>([['p',{x:0,y:0,run:false,slow:false,viewRadius:1}]])
 w.t=5;populationStep(w,inputs)
 assert.deepEqual(group.pending,[0])
 assert.equal(w.mobs.length,0)
 assert.deepEqual(group.pendingMembers!['0'],{...point,place:4})
})

test('Резерв · позиции новых миров воспроизводимы по семени',()=>{
 const create=()=>{
  const w=district('training',scene);w.mobs=[];w.store!.seed='individual-pending-test'
  w.settlement.day={rain:0,tempC:16};preparePopulation(w)
  w.t=1;emit(w,{x:224,y:352,level:0,type:'horn',radius:80,t:1});populationStep(w)
  return w
 }
 const one=create(),two=create()
 const positions=(w:ReturnType<typeof create>)=>Object.entries(w.population!.groups)
  .filter(([,g])=>Object.keys(g.pendingMembers??{}).length)
  .map(([id,g])=>[id,g.pendingMembers])
 assert.ok(positions(one).length>0)
 assert.ok(positions(one).some(([,members])=>Object.keys(members!).length>1))
 assert.deepEqual(positions(one),positions(two))
 const saved=restore(JSON.parse(JSON.stringify(one)),'training',scene)
 assert.deepEqual(positions(saved),positions(one))
})

test('Резерв · личный слух фиксирует состояние двери в момент события',()=>{
 for(const openAtSound of [false,true]){
  const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
  Object.assign(p,{x:1500,y:1500});w.mobs=[]
  const plan=scene.plans.get(w.sites[3].plan!)!
  const door=plan.walls.find(edge=>edge.kind==='door'&&edge.a.y===975)!
  setOpen(w,door,openAtSound)
  const id='15,15',group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0,
   pendingMembers:{'0':{x:1010,y:962,level:0,place:'resident'}}}
  w.population={version:1,groups:{[id]:group},last:0}
  w.t=1;emit(w,{x:1013.7,y:971,level:0,type:'shot',radius:32,t:1});populationStep(w)
  assert.equal(!!group.pendingMembers!['0'].goal,openAtSound)
  const before=JSON.parse(JSON.stringify(w))
  setOpen(w,door,!openAtSound)
  const next=restore(before,'training',scene)
  setOpen(next,door,!openAtSound)
  assert.equal(!!next.population!.groups[id].pendingMembers!['0'].goal,openAtSound)
 }
})
