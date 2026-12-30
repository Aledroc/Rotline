import assert from 'node:assert/strict'
import test from 'node:test'
import {district,spawnHero,tick,type Input,type Mob} from '../sim.ts'
import {followStock,populate} from '../infected/origin.ts'
import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {hear} from '../sound/propagation.ts'
import {soundRoute} from '../infected/sound-route.ts'
import {populationStep,type PopulationGroup} from '../infected/population.ts'
import {commonFrame,worldFrame} from '../inventory/public.ts'
import {migrate,restore} from '../persistence.ts'
import {buildScene} from '../worldgen/loader.ts'
import {setOpen,traversable} from '../worldgen/scene.ts'
import {cellId} from '../worldgen/spatial.ts'

const scene=buildScene('training')
function fixture(open=false){
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 const plan=scene.plans.get(w.sites[4].plan!)!
 const stair=floorOf(scene,plan)!.fixtures.find(v=>v.link)!
 const upper=scene.plans.get(stair.link!.find(id=>scene.plans.get(id)?.level===1)!)!
 const door=floorOf(scene,upper)!.walls.find(v=>v.id.endsWith('/partition/17'))!
 setOpen(w,door,open)
 Object.assign(p,{x:stair.stand.x+1.5,y:stair.stand.y,level:0})
 const body:Mob={x:1077,y:996.72,level:1,hp:73,cool:0,arms:[12,0]}
 populate(w,body,'resident');body.form='ordinary';w.mobs=[body]
 const inputs=new Map<string,Input>([['p',{x:0,y:0,run:false,slow:false}]])
 emit(w,{x:p.x,y:p.y,level:0,type:'glass',radius:58,t:w.t})
 return {w,p,body,stair,door,inputs}
}
function advance(w:ReturnType<typeof fixture>['w'],body:Mob,inputs:Map<string,Input>,limit=500){
 for(let i=0;i<limit&&body.level!==0;i++){
  const before={...body}
  tick(w,inputs)
  if(body.level===before.level)assert.ok(traversable(scene,w,before,body),'заражённый пересёк преграду')
 }
}

test('Звук · дверь и лестница раскрываются последовательно без координат источника',()=>{
 const {w,p,body,stair,door,inputs}=fixture()
 const arrival=hear(w,w.events[0],body)!
 assert.equal(arrival.gate,door.id)
 assert.equal(arrival.steps?.length,2)
 assert.equal(arrival.steps![0].gate,door.id)
 assert.equal(arrival.steps![1].gate,stair.id)
 assert.equal(arrival.steps![1].nextLevel,0)
 assert.notDeepEqual({x:arrival.steps![1].x,y:arrival.steps![1].y},{x:p.x,y:p.y})
 const root=body.lootRoot!,items=[...w.store!.roots[root].contents]
 advance(w,body,inputs)
 assert.equal(body.level,0)
 assert.equal(w.geo!.changes[door.id].broken,true)
 assert.equal(w.store!.roots[root].where?.level,0)
 assert.deepEqual(w.store!.roots[root].contents,items)
 assert.equal(JSON.parse(worldFrame(w,'p',commonFrame(w))).mobs[0].heard,undefined)
})

test('Звук · две закрытые двери проходятся перед лестницей',()=>{
 const {w,body,stair,inputs}=fixture()
 body.x=1077;body.y=998.28;followStock(w,body)
 const arrival=hear(w,w.events[0],body)!
 assert.equal(arrival.steps?.length,3)
 assert.ok(arrival.steps![0].gate.endsWith('/partition/2'))
 assert.ok(arrival.steps![1].gate.endsWith('/partition/17'))
 assert.equal(arrival.steps![2].gate,stair.id)
 advance(w,body,inputs,550)
 assert.equal(body.level,0)
 assert.equal(w.geo!.changes[arrival.steps![0].gate].broken,true)
 assert.equal(w.geo!.changes[arrival.steps![1].gate].broken,true)
})

test('Звук · тяжёлая дверь не забывается во время длительного взлома',()=>{
 const {w,body,door,inputs}=fixture(),wasHeavy=door.heavy
 tick(w,inputs)
 assert.equal(body.heard?.gate,door.id)
 door.heavy=true
 try{
  advance(w,body,inputs,550)
  assert.ok(w.t>160)
  assert.equal(w.geo!.changes[door.id].broken,true)
  assert.equal(body.level,0)
 }finally{door.heavy=wasHeavy}
})

test('Звук · закрытие услышанной двери перед подходом учитывается',()=>{
 const {w,body,door,inputs}=fixture(true)
 tick(w,inputs)
 assert.equal(body.heard?.steps?.[0].gate,door.id)
 setOpen(w,door,false)
 advance(w,body,inputs)
 assert.equal(w.geo!.changes[door.id].broken,true)
 assert.equal(body.level,0)
})

test('Звук · новый сигнал отменяет незавершённую цепочку',()=>{
 const {w,body,inputs}=fixture()
 for(let i=0;i<10;i++)tick(w,inputs)
 assert.ok(body.heard?.steps)
 emit(w,{x:body.x,y:body.y,level:1,type:'noise',radius:5,t:w.t})
 tick(w,inputs)
 assert.equal(body.heard?.steps,undefined)
 advance(w,body,inputs,300)
 assert.equal(body.level,1)
})

test('Звук · цепочка и личные вещи переживают перезапуск',()=>{
 const {w,body,inputs}=fixture()
 for(let i=0;i<60;i++)tick(w,inputs)
 assert.ok(body.doorAttack)
 const saved=JSON.parse(JSON.stringify(w)),copy=JSON.stringify(saved),root=body.lootRoot!
 const next=restore(saved,'training',scene)
 assert.equal(JSON.stringify(saved),copy)
 assert.throws(()=>migrate(next,16),/Несовместимый мир/)
 next.players.p.online=true
 const restored=next.mobs[0]
 assert.deepEqual(restored.heard?.steps,body.heard?.steps)
 advance(next,restored,inputs)
 assert.equal(restored.level,0)
 assert.equal(next.store!.roots[root].where?.level,0)
})

test('Звук · подменённый вектор не направляет через чужую стену',()=>{
 const {w,body,inputs}=fixture(true)
 tick(w,inputs)
 assert.ok(body.heard?.steps)
 Object.assign(body,{x:1074.3,y:994.9});followStock(w,body)
 assert.ok(soundRoute(w,body)?.point)
 body.heard!.steps![0].toward={x:1,y:0}
 assert.equal(soundRoute(w,body),undefined)
 body.heard!.steps![0].toward={x:0,y:1}
 assert.equal(soundRoute(w,body),undefined)
})

test('Звук · обновление резерва не возвращает уже пройденный проём',()=>{
 const {w,body,stair,inputs}=fixture(),id=cellId(body)
 body.populationGroup=id;body.populationSlot=0
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
 w.population={version:1,groups:{[id]:group},last:0}
 for(let i=0;i<350&&body.heard?.nextLevel!==0;i++)tick(w,inputs)
 assert.equal(body.heard?.nextLevel,0)
 assert.equal(body.remoteGoal?.gate,stair.id)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(saved.mobs[0].remoteGoal?.nextLevel,0)
 w.t=500;populationStep(w,inputs)
 assert.equal(body.remoteGoal?.gate,stair.id)
 assert.equal(body.remoteGoal?.nextLevel,0)
})

test('Звук · завершённый сигнал не возвращается после перехода и перезапуска',()=>{
 const {w,body,inputs}=fixture(),id=cellId(body)
 body.populationGroup=id;body.populationSlot=0
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
 w.population={version:1,groups:{[id]:group},last:0}
 advance(w,body,inputs)
 assert.equal(body.level,0)
 assert.equal(body.remoteGoal,undefined)
 assert.equal(body.remoteConsumed,1)
 assert.equal(JSON.parse(commonFrame(w)+'}').mobs[0].remoteConsumed,undefined)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 next.players.p.online=true;next.t=500;populationStep(next,inputs)
 assert.equal(next.mobs[0].remoteGoal,undefined)
 assert.equal(next.mobs[0].remoteConsumed,1)
})

test('Звук · повреждённая цепочка и повторённый сигнал отклоняются при загрузке',()=>{
 const {w,body,inputs}=fixture(),id=cellId(body)
 body.populationGroup=id;body.populationSlot=0
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
 w.population={version:1,groups:{[id]:group},last:0}
 tick(w,inputs)
 const invalidDirection=JSON.parse(JSON.stringify(w))
 invalidDirection.population.signals[0].arrivals[id].members['0'].steps[0].toward={x:0,y:0}
 assert.throws(()=>restore(invalidDirection,'training',scene),/Повреждены сигналы/)
 const invalidDestination=JSON.parse(JSON.stringify(w))
 invalidDestination.mobs[0].remoteGoal.steps[1].nextLevel=7
 assert.throws(()=>restore(invalidDestination,'training',scene),/Потеряны вещи заражённого/)
 const invalidConsumed=JSON.parse(JSON.stringify(w))
 invalidConsumed.mobs[0].remoteConsumed=w.eventSerial+1
 assert.throws(()=>restore(invalidConsumed,'training',scene),/Потеряны вещи заражённого/)
})

test('Звук · v16 сохраняет услышанную дверь без выдуманной цепочки',()=>{
 const {w,body,door,inputs}=fixture(),id=cellId(body)
 body.populationGroup=id;body.populationSlot=0
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
 w.population={version:1,groups:{[id]:group},last:0}
 tick(w,inputs)
 const old=JSON.parse(JSON.stringify(w));old.version=16
 delete old.mobs[0].heard.steps
 delete old.mobs[0].remoteGoal.steps
 delete old.population.signals[0].arrivals[id].members['0'].steps
 const before=JSON.stringify(old),root=body.lootRoot!,items=[...w.store!.roots[root].contents]
 const next=restore(old,'training',scene)
 assert.equal(JSON.stringify(old),before)
 assert.equal(next.version,20)
 assert.equal(next.mobs[0].heard?.gate,door.id)
 assert.equal(next.mobs[0].heard?.steps,undefined)
 assert.equal(next.mobs[0].remoteGoal?.steps,undefined)
 assert.equal(next.mobs[0].uid,body.uid)
 assert.deepEqual(next.store!.roots[root].contents,items)
 assert.throws(()=>migrate(next,16),/Несовместимый мир/)
})

test('Звук · выгруженное тело проходит открытый проём и лестницу с вещами',()=>{
 const {w,p,body,stair,inputs}=fixture(true),id=cellId(body)
 Object.assign(body,{x:1074.3,y:994.9});followStock(w,body)
 body.populationGroup=id;body.populationSlot=0
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[id]:group},last:0}
 const root=body.lootRoot!,items=[...w.store!.roots[root].contents]
 Object.assign(p,{x:1500,y:1500})
 w.t=1;populationStep(w,inputs)
 assert.equal(body.remoteGoal?.steps?.length,2)
 w.t=500;populationStep(w,inputs)
 assert.equal(body.level,1)
 assert.equal(body.remoteGoal?.gate,stair.id)
 assert.equal(body.remoteGoal?.nextLevel,0)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 next.players.p.online=true;next.t=1000;populationStep(next,inputs)
 const moved=next.population!.groups[id].dormant[0]
 assert.equal(moved.level,0)
 assert.equal(moved.uid,body.uid)
 assert.equal(moved.remoteConsumed,1)
 assert.equal(next.store!.roots[root].where?.level,0)
 assert.deepEqual(next.store!.roots[root].contents,items)
})

test('Звук · выгруженный заражённый ждёт закрытый проём',()=>{
 const {w,p,body,door,inputs}=fixture(true),id=cellId(body)
 Object.assign(body,{x:1074.3,y:994.9});followStock(w,body)
 body.populationGroup=id;body.populationSlot=0
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[id]:group},last:0}
 Object.assign(p,{x:1500,y:1500})
 w.t=1;populationStep(w,inputs)
 const before={x:body.x,y:body.y,level:body.level}
 setOpen(w,door,false)
 w.t=500;populationStep(w,inputs)
 assert.deepEqual({x:body.x,y:body.y,level:body.level},before)
 assert.equal(body.remoteGoal?.steps?.length,2)
 setOpen(w,door,true)
 w.t=1000;populationStep(w,inputs)
 assert.equal(body.remoteGoal?.nextLevel,0)
 w.t=1500;populationStep(w,inputs)
 assert.equal(body.level,0)
})

test('Звук · выгруженное тело не пересекает препятствие к открытой двери',()=>{
 const {w,p,body,inputs}=fixture(true),id=cellId(body)
 body.populationGroup=id;body.populationSlot=0
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[id]:group},last:0}
 Object.assign(p,{x:1500,y:1500})
 w.t=1;populationStep(w,inputs)
 assert.equal(body.remoteGoal?.steps?.length,2)
 const before={x:body.x,y:body.y,level:body.level}
 w.t=500;populationStep(w,inputs)
 assert.deepEqual({x:body.x,y:body.y,level:body.level},before)
 assert.equal(body.remoteGoal?.steps?.length,2)
})
