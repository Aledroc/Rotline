import assert from 'node:assert/strict'
import test from 'node:test'
import {clear,district,spawnHero,tick,type Mob} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import {populationStep,type PopulationGroup} from '../infected/population.ts'
import {migrate,restore} from '../persistence.ts'
import {commonFrame} from '../inventory/public.ts'
import {emit} from '../sound/events.ts'
import {hear} from '../sound/propagation.ts'
import {change,setOpen,traversable} from '../worldgen/scene.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {cellId} from '../worldgen/spatial.ts'

const scene=buildScene('training')
function fixture(open:boolean){
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 const plan=scene.plans.get(w.sites[3].plan!)!
 const side=plan.walls.find(e=>e.kind==='door'&&e.a.y===975)!
 setOpen(w,side,open)
 const body:Mob={x:1010,y:962,level:0,hp:70,cool:0,populationGroup:'15,15',populationSlot:0}
 populate(w,body,'resident')
 const group:PopulationGroup={id:'15,15',cell:'15,15',kind:'residential',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[group.id]:group},last:0}
 return {w,p,body,group,side}
}
function shot(w:ReturnType<typeof fixture>['w']){
 w.t=1;emit(w,{x:1013.7,y:971,level:0,type:'shot',t:w.t,radius:32})
 return w.events.at(-1)!
}

test('Дальний слух · дверь учитывается в момент звука, а не при позднем обновлении группы',()=>{
 for(const openAtShot of [false,true]){
  const {w,body,group,side}=fixture(openAtShot)
  const cue=shot(w),expected=hear(w,cue,body)
  assert.equal(!!expected,openAtShot)
  populationStep(w)
  const signal=w.population!.signals![0]
  assert.equal(!!signal.arrivals?.[group.id]?.members?.['0'],openAtShot)
  const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
  next.players.p.online=true
  setOpen(next,side,!openAtShot)
  next.t=500;populationStep(next)
  const goal=next.population!.groups[group.id].goal
  if(openAtShot){
   assert.ok(goal)
   assert.equal(goal.gate,expected!.gate)
   assert.equal(goal.x,expected!.x)
   assert.equal(goal.y,expected!.y)
   assert.notDeepEqual({x:goal.x,y:goal.y},{x:cue.x,y:cue.y})
  }else assert.equal(goal,undefined)
  assert.equal(next.population!.groups[group.id].dormant[0].lootRoot,body.lootRoot)
  assert.ok(restore(JSON.parse(JSON.stringify(next)),'training',scene).population)
 }
})

test('Дальний слух · прежний v14 с неразрешённым сигналом восстанавливается',()=>{
 const {w,group}=fixture(true)
 shot(w);populationStep(w)
 const old=JSON.parse(JSON.stringify(w))
 old.version=14
 delete old.population.signals[0].arrivals
 const unchanged=JSON.stringify(old)
 const next=restore(old,'training',scene)
 assert.equal(next.version,20)
 assert.equal(JSON.stringify(old),unchanged)
 assert.throws(()=>migrate(next,14),/Несовместимый мир/)
 next.players.p.online=true
 next.t=5;populationStep(next)
 assert.ok(next.population!.signals![0].arrivals?.[group.id]?.members?.['0'])
 next.t=500;populationStep(next)
 assert.ok(next.population!.groups[group.id].goal)
})

test('Дальний слух · просроченный сигнал v14 не оживает при восстановлении',()=>{
 const {w,group}=fixture(true)
 shot(w);populationStep(w)
 const old=JSON.parse(JSON.stringify(w))
 old.version=14;old.t=1001
 delete old.population.signals[0].arrivals
 delete old.population.groups[group.id].dormant[0].remoteGoal
 const next=restore(old,'training',scene)
 next.players.p.online=true
 next.t=1005;populationStep(next)
 assert.deepEqual(next.population!.signals,[])
 assert.equal(next.population!.groups[group.id].goal,undefined)
 assert.equal(next.population!.groups[group.id].dormant[0].remoteGoal,undefined)
})

test('Дальний слух · маршрут и вещи опубликованного v14 переходят без потери',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 const body:Mob={x:224,y:352,level:0,hp:70,cool:0,populationGroup:'3,5',populationSlot:0,arms:[45,0]}
 populate(w,body,'resident')
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0,
  goal:{x:288,y:352,level:0,until:1000}}
 w.mobs=[];w.population={version:1,groups:{[group.id]:group},last:0}
 const old=JSON.parse(JSON.stringify(w))
 old.version=14
 const unchanged=JSON.stringify(old),items=[...w.store!.roots[body.lootRoot!].contents]
 const next=restore(old,'training',scene)
 assert.equal(next.version,20)
 assert.equal(JSON.stringify(old),unchanged)
 next.players.p.online=true
 next.t=500;populationStep(next)
 const moved=next.population!.groups[group.id].dormant[0]
 assert.equal(moved.x,288)
 assert.equal(moved.uid,body.uid)
 assert.deepEqual(moved.arms,[45,0])
 assert.deepEqual(next.store!.roots[body.lootRoot!].contents,items)
 assert.equal(next.store!.roots[body.lootRoot!].where?.x,288)
 assert.throws(()=>migrate(next,14),/Несовместимый мир/)
})

test('Дальний слух · цель v14 сохраняется для известного и ещё не созданного участников',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 const body:Mob={x:224,y:352,level:0,hp:70,cool:0,populationGroup:'3,5',populationSlot:1}
 populate(w,body,'resident')
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:2,pending:[0],dormant:[body],dead:[],heading:0,fatigue:0,
  goal:{x:288,y:352,level:0,until:1000}}
 w.mobs=[];w.population={version:1,groups:{[group.id]:group},last:0}
 const old=JSON.parse(JSON.stringify(w));old.version=14
 const next=restore(old,'training',scene)
 next.players.p.online=true
 next.t=500;populationStep(next)
 const migrated=next.population!.groups[group.id]
 assert.equal(migrated.cell,'4,5')
 assert.equal(migrated.dormant[0].x,288)
 assert.equal(migrated.dormant[0].uid,body.uid)
 assert.equal(next.store!.roots[body.lootRoot!].where?.x,288)
 assert.deepEqual(migrated.pending,[0])
})

test('Дальний слух · повреждённое подтверждение группы отклоняется',()=>{
 const {w,group}=fixture(true)
 shot(w);populationStep(w)
 const damaged=JSON.parse(JSON.stringify(w))
 damaged.population.signals[0].arrivals[group.id].members['0'].cost=-1
 assert.throws(()=>restore(damaged,'training',scene),/Повреждены сигналы/)
 const wrongFloor=JSON.parse(JSON.stringify(w))
 wrongFloor.population.signals[0].level='1'
 assert.throws(()=>restore(wrongFloor,'training',scene),/Повреждены сигналы/)
})

test('Дальний слух · при возврате тело получает слышимый проём и свои прежние вещи',()=>{
 const {w,p,body,group,side}=fixture(true)
 const cue=shot(w),expected=hear(w,cue,body,true)!,publicArrival=hear(w,cue,body)!,root=body.lootRoot!
 assert.equal(expected.gate,publicArrival.gate);assert.equal(expected.cost,publicArrival.cost)
 assert.equal(publicArrival.steps,undefined)
 const items=[...w.store!.roots[root].contents]
 populationStep(w)
 setOpen(w,side,false)
 w.t=500;populationStep(w)
 Object.assign(p,{x:1040,y:940})
 w.t=505;populationStep(w)
 assert.equal(w.mobs.length,1)
 assert.equal(w.mobs[0].uid,body.uid)
 assert.deepEqual(w.mobs[0].heard,{x:expected.x,y:expected.y,level:expected.level,
  until:665,seq:cue.seq,gate:expected.gate,...(expected.steps?{steps:expected.steps}:{})})
 assert.deepEqual(w.store!.roots[root].contents,items)
 assert.equal(w.population!.groups[group.id].goal!.gate,expected.gate)
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(restored.mobs[0].heard?.gate,expected.gate)
 assert.deepEqual(restored.store!.roots[root].contents,items)
})

test('Дальний слух · ранняя активация не теряет уже услышанный сигнал',()=>{
 const {w,p,body,side}=fixture(true)
 const cue=shot(w),expected=hear(w,cue,body)!
 populationStep(w)
 setOpen(w,side,false)
 Object.assign(p,{x:1040,y:940})
 w.t=5;populationStep(w)
 assert.equal(w.mobs.length,1)
 assert.equal(w.mobs[0].heard?.seq,cue.seq)
 assert.equal(w.mobs[0].heard?.gate,expected.gate)
 assert.equal(w.mobs[0].heard?.x,expected.x)
 assert.equal(w.mobs[0].heard?.y,expected.y)
})

test('Дальний слух · при активации сохраняется более новый из двух сигналов',()=>{
 for(const existing of ['older','newer'] as const){
  const {w,p,body,side}=fixture(true)
  shot(w);populationStep(w)
  if(existing==='newer'){
   w.t=2;emit(w,{x:900,y:900,level:0,t:w.t,type:'step',radius:1})
   populationStep(w)
  }
  body.heard={x:900,y:900,level:0,until:900,seq:existing==='older'?0:2}
  setOpen(w,side,false)
  w.t=500;populationStep(w)
  Object.assign(p,{x:1040,y:940})
  w.t=505;populationStep(w)
  assert.equal(w.mobs.length,1)
  assert.equal(w.mobs[0].heard?.seq,existing==='older'?1:2)
 }
})

test('Дальний слух · ушедший в другую ячейку не узнаёт чужой сигнал группы',()=>{
 const {w,p,group}=fixture(true)
 const remote:Mob={x:1500,y:1500,level:0,hp:85,cool:0,populationGroup:group.id,populationSlot:1}
 assert.ok(clear(w,remote))
 populate(w,remote,'resident')
 group.budget=2;group.dormant.push(remote)
 Object.assign(p,{x:500,y:500})
 shot(w);populationStep(w)
 w.t=500;populationStep(w)
 assert.ok(group.goal)
 Object.assign(p,{x:1800,y:1500})
 const inputs=new Map([['p',{x:0,y:0,run:false,slow:false,viewRadius:256}]])
 w.t=505;populationStep(w,inputs)
 assert.equal(w.mobs.length,1)
 assert.equal(w.mobs[0].uid,remote.uid)
 assert.equal(w.mobs[0].heard,undefined)
})

test('Дальний слух · активный свидетель сохраняет услышанное при последующей выгрузке',()=>{
 const {w,body,group,side}=fixture(true)
 group.dormant=[];w.mobs=[body]
 const cue=shot(w),expected=hear(w,cue,body)!
 const inputs=new Map([['p',{x:0,y:0,run:false,slow:false}]])
 tick(w,inputs)
 assert.equal(body.heard?.seq,cue.seq)
 assert.equal(body.heard?.cost,expected.cost)
 assert.equal(w.population!.signals![0].arrivals![group.id].members!['0'].gate,expected.gate)
 w.t=5;populationStep(w,inputs)
 assert.equal(group.dormant[0].uid,body.uid)
 setOpen(w,side,false)
 w.t=500;populationStep(w,inputs)
 assert.equal(group.goal?.gate,expected.gate)
 assert.equal(group.goal?.x,expected.x)
 assert.equal(group.goal?.y,expected.y)
})

test('Дальний слух · разделённые участники идут на собственные сигналы и сохраняют вещи',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 const one:Mob={x:224,y:352,level:0,hp:70,cool:0,populationGroup:'3,5',populationSlot:0,arms:[45,0]}
 const two:Mob={x:700,y:352,level:0,hp:85,cool:0,populationGroup:'3,5',populationSlot:1,legs:[0,12]}
 populate(w,one,'resident');populate(w,two,'resident')
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:2,pending:[],dormant:[one,two],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[group.id]:group},last:0}
 const items=[...w.store!.roots[one.lootRoot!].contents,...w.store!.roots[two.lootRoot!].contents]
 w.t=1;emit(w,{x:288,y:352,level:0,t:w.t,type:'horn'})
 emit(w,{x:764,y:352,level:0,t:w.t,type:'horn'})
 populationStep(w)
 assert.ok(w.population.signals![0].arrivals![group.id].members!['0'])
 assert.equal(w.population.signals![0].arrivals![group.id].members!['1'],undefined)
 assert.ok(w.population.signals![1].arrivals![group.id].members!['1'])
 assert.equal(w.population.signals![1].arrivals![group.id].members!['0'],undefined)
 w.t=500;populationStep(w)
 assert.deepEqual({x:one.x,y:one.y},{x:288,y:352})
 assert.deepEqual({x:two.x,y:two.y},{x:764,y:352})
 assert.equal(one.remoteGoal?.seq,1)
 assert.equal(two.remoteGoal?.seq,2)
 assert.equal(w.store!.roots[one.lootRoot!].where?.x,one.x)
 assert.equal(w.store!.roots[two.lootRoot!].where?.x,two.x)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 const saved=next.population!.groups[group.id]
 assert.deepEqual(saved.dormant.map(m=>m.uid),[one.uid,two.uid])
 assert.deepEqual(saved.dormant[0].arms,[45,0])
 assert.deepEqual(saved.dormant[1].legs,[0,12])
 assert.deepEqual([...next.store!.roots[one.lootRoot!].contents,...next.store!.roots[two.lootRoot!].contents],items)
 next.players.p.online=true
 Object.assign(next.players.p,{x:1060,y:352})
 const inputs=new Map([['p',{x:0,y:0,run:false,slow:false,viewRadius:256}]])
 next.t=505;populationStep(next,inputs)
 assert.equal(next.mobs.length,1)
 assert.equal(next.mobs[0].uid,two.uid)
 assert.equal(next.mobs[0].heard?.seq,2)
 assert.equal(JSON.parse(commonFrame(next)+'}').mobs[0].remoteGoal,undefined)
})

test('Дальний слух · неслышавший участник той же ячейки не получает чужой проём',()=>{
 const {w,p,group}=fixture(true)
 const quiet:Mob={x:990,y:960,level:0,hp:100,cool:0,populationGroup:group.id,populationSlot:1}
 assert.ok(clear(w,quiet))
 populate(w,quiet,'resident')
 group.budget=2;group.dormant.push(quiet)
 const cue=shot(w)
 assert.equal(hear(w,cue,quiet),undefined)
 populationStep(w)
 assert.ok(w.population!.signals![0].arrivals![group.id].members!['0'])
 assert.equal(w.population!.signals![0].arrivals![group.id].members!['1'],undefined)
 w.t=500;populationStep(w)
 assert.ok(group.goal)
 assert.equal(quiet.remoteGoal,undefined)
 Object.assign(p,{x:690,y:960})
 const inputs=new Map([['p',{x:0,y:0,run:false,slow:false,viewRadius:256}]])
 w.t=505;populationStep(w,inputs)
 assert.equal(w.mobs.length,1)
 assert.equal(w.mobs[0].uid,quiet.uid)
 assert.equal(w.mobs[0].heard,undefined)
})

test('Дальний слух · совпадающие позиции делят вычисление, новое событие учитывает дверь',()=>{
 const {w,body,group,side}=fixture(true)
 const second:Mob={x:body.x,y:body.y,level:0,hp:100,cool:0,populationGroup:group.id,populationSlot:1}
 populate(w,second,'resident')
 group.budget=2;group.dormant.push(second)
 shot(w);populationStep(w)
 const first=w.population!.signals![0].arrivals![group.id].members!
 assert.deepEqual(first['0'],first['1'])
 setOpen(w,side,false)
 w.t=2;emit(w,{x:1013.7,y:971,level:0,type:'shot',t:w.t,radius:32})
 populationStep(w)
 assert.equal(w.population!.signals![1].arrivals?.[group.id],undefined)
})

test('Дальний слух · новый член резерва получает сигнал своей ячейки при активации',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 const group:PopulationGroup={id:'14,14',cell:'14,14',kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[group.id]:group},last:0}
 w.t=1;emit(w,{x:962,y:928,level:0,t:w.t,type:'horn'})
 populationStep(w)
 assert.ok(w.population.signals![0].arrivals![group.id].pending)
 Object.assign(p,{x:1040,y:1000})
 for(let i=0;i<30&&!w.mobs.length;i++){w.t=500+i*5;populationStep(w)}
 assert.equal(w.mobs.length,1)
 assert.equal(w.mobs[0].heard?.seq,1)
 assert.equal(w.mobs[0].heard?.x,962)
 assert.equal(w.mobs[0].heard?.y,928)
 assert.deepEqual(group.pending,[])
})

test('Дальний слух · ещё не созданный член помнит сигнал до обновления группы',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 const group:PopulationGroup={id:'14,14',cell:'14,14',kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[group.id]:group},last:0}
 w.t=1;emit(w,{x:962,y:928,level:0,t:w.t,type:'horn'})
 populationStep(w)
 assert.equal(group.goal?.seq,1)
 Object.assign(p,{x:1040,y:1000})
 for(let i=1;i<=30&&!w.mobs.length;i++){w.t=i*5;populationStep(w)}
 assert.ok(w.t<500)
 assert.equal(w.mobs.length,1)
 const body=w.mobs[0],root=body.lootRoot!,items=[...w.store!.roots[root].contents]
 assert.equal(body.heard?.seq,1)
 assert.equal(body.remoteGoal?.seq,1)
 Object.assign(p,{x:1500,y:1500})
 w.t+=5;populationStep(w)
 assert.equal(group.dormant[0].uid,body.uid)
 w.t=500;populationStep(w)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(next.population!.groups[group.id].dormant[0].remoteGoal?.seq,1)
 assert.deepEqual(next.store!.roots[root].contents,items)
})

test('Дальний слух · дождь учитывается в момент события',()=>{
 for(const raining of [false,true]){
  const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
  Object.assign(p,{x:1500,y:1500})
  const body:Mob={x:224,y:352,level:0,hp:100,cool:0,populationGroup:'3,5',populationSlot:0}
  populate(w,body,'resident')
  const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
  w.mobs=[];w.population={version:1,groups:{[group.id]:group},last:0}
  w.settlement.day={rain:raining?1:0,tempC:16}
  w.t=1;emit(w,{x:302,y:352,level:0,t:w.t,type:'horn'})
  populationStep(w)
  assert.equal(!!w.population.signals![0].arrivals?.[group.id]?.members?.['0'],!raining)
  w.settlement.day={rain:raining?0:1,tempC:16}
  w.t=500;populationStep(w)
  assert.equal(!!body.remoteGoal,!raining)
 }
})

test('Дальний слух · известный заражённый проходит по услышанной лестнице с вещами',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 const plan=scene.plans.get(w.sites[4].plan!)!
 const step=floorOf(scene,plan)!.fixtures.find(v=>v.link)!.stand
 const body:Mob={...step,level:1,hp:100,cool:0,populationSlot:0}
 const id=cellId(body)
 body.populationGroup=id;populate(w,body,'resident')
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[id]:group},last:0}
 w.t=1;emit(w,{...step,level:0,t:w.t,type:'glass',radius:32})
 populationStep(w)
 const heard=w.population.signals![0].arrivals![id].members!['0']
 assert.equal(heard.level,1)
 assert.equal(heard.nextLevel,0)
 assert.equal(heard.cost,3)
 const root=body.lootRoot!,items=[...w.store!.roots[root].contents]
 w.t=500;populationStep(w)
 assert.equal(body.remoteGoal,undefined)
 assert.equal(body.level,0)
 assert.deepEqual({x:body.x,y:body.y},{x:step.x,y:step.y})
 assert.equal(w.store!.roots[root].where?.level,0)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(next.population!.groups[id].dormant[0].level,0)
 assert.deepEqual(next.store!.roots[root].contents,items)
})

function stairFixture(level:0|1=1){
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 const plan=scene.plans.get(w.sites[4].plan!)!
 const lower=floorOf(scene,plan)!.fixtures.find(v=>v.link)!
 const upperPlan=scene.plans.get(lower.link!.find(id=>scene.plans.get(id)?.level===1)!)!
 const upper=floorOf(scene,upperPlan)!.fixtures.find(v=>v.link?.includes(plan.id)&&
  Math.hypot(v.stand.x-lower.stand.x,v.stand.y-lower.stand.y)<.01)!
 const body:Mob={...(level?upper:lower).stand,hp:73,cool:0,populationSlot:0,arms:[12,0]}
 const id=cellId(body);body.populationGroup=id;populate(w,body,'resident')
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[id]:group},last:0}
 return {w,p,body,group,lower,upper}
}

test('Дальний слух · лестница работает в обоих направлениях и сохраняет личность',()=>{
 for(const level of [0,1] as const){
  const {w,body,group,lower,upper}=stairFixture(level)
  const root=body.lootRoot!,items=[...w.store!.roots[root].contents],uid=body.uid
  w.t=1;emit(w,{...(level?lower:upper).stand,type:'glass',radius:32,t:w.t})
  populationStep(w)
  assert.equal(body.remoteGoal?.nextLevel,1-level)
  w.t=500;populationStep(w)
  assert.equal(body.level,1-level)
  assert.equal(body.uid,uid)
  assert.deepEqual(body.arms,[12,0])
  assert.equal(w.store!.roots[root].where?.level,1-level)
  const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
  assert.deepEqual(next.store!.roots[root].contents,items)
  assert.equal(next.population!.groups[group.id].dormant[0].uid,uid)
 }
})

test('Дальний слух · видимый переход откладывается до ухода игрока',()=>{
 const {w,p,body,lower}=stairFixture()
 Object.assign(p,{x:body.x,y:body.y,level:body.level})
 w.t=1;emit(w,{...lower.stand,type:'glass',radius:32,t:w.t});populationStep(w)
 w.t=500;populationStep(w)
 assert.equal(body.level,1)
 assert.equal(body.remoteGoal?.nextLevel,0)
 Object.assign(p,{x:1500,y:1500})
 w.t=1000;populationStep(w)
 assert.equal(body.level,0)
})

test('Дальний слух · повреждённая лестница задерживает переход до восстановления',()=>{
 const {w,body,lower}=stairFixture()
 w.t=1;emit(w,{...lower.stand,type:'glass',radius:32,t:w.t});populationStep(w)
 change(w,lower.id,{broken:true})
 w.t=500;populationStep(w)
 assert.equal(body.level,1)
 assert.equal(body.remoteGoal?.nextLevel,0)
 change(w,lower.id,{broken:false})
 w.t=1000;populationStep(w)
 assert.equal(body.level,0)
})

test('Дальний слух · преграда не пропускает тело к сохранённой лестнице',()=>{
 const {w,body,lower}=stairFixture()
 Object.assign(body,{x:1077,y:996.72,level:1})
 const root=w.store!.roots[body.lootRoot!]!
 root.where={x:body.x,y:body.y,level:1}
 const target={...lower.stand,level:1}
 assert.equal(traversable(scene,w,body,target),false)
 body.remoteGoal={...target,until:1500,gate:lower.id,nextLevel:0}
 w.t=500;populationStep(w)
 assert.deepEqual({x:body.x,y:body.y,level:body.level},{x:1077,y:996.72,level:1})
 assert.equal(root.where.level,1)
})

test('Дальний слух · дверь после лестницы остаётся последним услышанным проёмом',()=>{
 const {w,body,lower}=stairFixture()
 Object.assign(body,{x:1077,y:996.72,level:1})
 w.store!.roots[body.lootRoot!]!.where={x:body.x,y:body.y,level:1}
 w.t=1;emit(w,{...lower.stand,type:'glass',radius:58,t:w.t});populationStep(w)
 assert.ok(body.remoteGoal?.gate?.includes('/partition/'))
 assert.equal(body.remoteGoal?.nextLevel,undefined)
 w.t=500;populationStep(w)
 assert.equal(body.level,1)
})

test('Дальний слух · повреждённый переход и цель из сохранения отвергаются',()=>{
 const {w,body,group,lower}=stairFixture()
 w.t=1;emit(w,{...lower.stand,type:'glass',radius:32,t:w.t});populationStep(w)
 assert.equal(body.remoteGoal?.nextLevel,0)
 const invalidArrival=JSON.parse(JSON.stringify(w))
 invalidArrival.population.signals[0].arrivals[group.id].members['0'].nextLevel=3
 assert.throws(()=>restore(invalidArrival,'training',scene),/Повреждены сигналы/)
 const invalidGoal=JSON.parse(JSON.stringify(w))
 invalidGoal.population.groups[group.id].dormant[0].remoteGoal.nextLevel='0'
 assert.throws(()=>restore(invalidGoal,'training',scene),/Потеряны вещи заражённого/)
 const noGate=JSON.parse(JSON.stringify(w))
 delete noGate.population.groups[group.id].dormant[0].remoteGoal.gate
 assert.throws(()=>restore(noGate,'training',scene),/Потеряны вещи заражённого/)
})

test('Дальний слух · v15 сохраняет прежний проём без выдуманного этажа',()=>{
 const {w,body,group,lower}=stairFixture()
 w.t=1;emit(w,{...lower.stand,type:'glass',radius:32,t:w.t});populationStep(w)
 const raw=JSON.parse(JSON.stringify(w));raw.version=15
 delete raw.population.groups[group.id].dormant[0].remoteGoal.nextLevel
 delete raw.population.signals[0].arrivals[group.id].members['0'].nextLevel
 const unchanged=JSON.stringify(raw),root=body.lootRoot!,items=[...w.store!.roots[root].contents]
 const next=restore(raw,'training',scene)
 assert.equal(next.version,20)
 assert.equal(JSON.stringify(raw),unchanged)
 assert.throws(()=>migrate(next,15),/Несовместимый мир/)
 next.players.p.online=true;next.t=500;populationStep(next)
 const restored=next.population!.groups[group.id].dormant[0]
 assert.equal(restored.level,1)
 assert.equal(restored.remoteGoal?.nextLevel,undefined)
 assert.equal(restored.uid,body.uid)
 assert.deepEqual(next.store!.roots[root].contents,items)
})

test('Дальний слух · звук за границей карты не создаёт недопустимую цель сохранения',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 const body:Mob={x:2010,y:352,level:0,hp:100,cool:0,populationGroup:'31,5',populationSlot:0}
 assert.ok(clear(w,body))
 populate(w,body,'resident')
 const group:PopulationGroup={id:'31,5',cell:'31,5',kind:'sparse',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[group.id]:group},last:0}
 w.t=1;emit(w,{x:2048,y:352,level:0,t:w.t,type:'horn'})
 assert.ok(hear(w,w.events.at(-1)!,body))
 populationStep(w)
 assert.equal(body.remoteGoal,undefined)
 assert.equal(w.population.signals![0].arrivals?.[group.id],undefined)
 assert.ok(restore(JSON.parse(JSON.stringify(w)),'training',scene).population)
})
