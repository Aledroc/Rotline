import assert from 'node:assert/strict'
import test from 'node:test'
import {district,spawnHero,tick,type Input,type Mob} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import {populationStep,type PopulationGroup} from '../infected/population.ts'
import {cellId} from '../worldgen/spatial.ts'
import {advanceStair} from '../infected/stairs.ts'
import {soundRoute} from '../infected/sound-route.ts'
import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {hear} from '../sound/propagation.ts'
import {migrate,restore} from '../persistence.ts'
import {buildScene} from '../worldgen/loader.ts'
import {setOpen} from '../worldgen/scene.ts'

const scene=buildScene('training')
function fixture(){
 const w=district('training',scene),plan=scene.plans.get(w.sites[4].plan!)!
 const stair=floorOf(scene,plan)!.fixtures.find(v=>v.link)!
 const source={x:1077,y:998.28,level:1}
 const body:Mob={...stair.stand,hp:73,cool:0,arms:[12,0]}
 populate(w,body,'resident');w.mobs=[body]
 emit(w,{...source,type:'glass',radius:58,t:w.t})
 const arrival=hear(w,w.events[0],body)!
 body.heard={...arrival,until:500,seq:w.events[0].seq!}
 return {w,body,source,arrival}
}

test('Звук · после лестницы последовательно открываются двери, а не источник',()=>{
 const {w,body,source,arrival}=fixture()
 assert.equal(arrival.steps?.length,3)
 assert.equal(arrival.steps![0].nextLevel,1)
 assert.ok(arrival.steps![1].gate.endsWith('/partition/17'))
 assert.ok(arrival.steps![2].gate.endsWith('/partition/2'))
 assert.ok(arrival.steps!.every(step=>step.x!==source.x||step.y!==source.y))
 assert.equal(advanceStair(w,body),true)
 assert.equal(body.level,0)
 w.t=24
 assert.equal(advanceStair(w,body),true)
 assert.equal(body.level,1)
 assert.equal(body.heard?.gate,arrival.steps![1].gate)
 assert.notEqual(body.heard?.x,source.x)
 const saved=JSON.parse(JSON.stringify(w)),copy=JSON.stringify(saved)
 const next=restore(saved,'training',scene)
 assert.equal(JSON.stringify(saved),copy)
 assert.deepEqual(next.mobs[0].heard?.steps,body.heard?.steps)
 const door=floorOf(scene,scene.plans.get(w.sites[4].plan!.replace('@0','@1'))!)!.walls.find(v=>v.id===arrival.steps![1].gate)!
 setOpen(w,door,true)
 const step=body.heard!.steps![0]
 Object.assign(body,{x:step.x+step.toward!.x*.7,y:step.y+step.toward!.y*.7})
 assert.equal(soundRoute(w,body)?.advanced,true)
 assert.equal(body.heard?.gate,arrival.steps![2].gate)
 assert.equal(body.heard?.steps,undefined)
})

test('Звук · переход v17 не выдумывает новый маршрут и запрещает откат v18',()=>{
 const {w}=fixture(),old=JSON.parse(JSON.stringify(w))
 old.version=17
 delete old.mobs[0].heard.steps
 const before=JSON.stringify(old),next=restore(old,'training',scene)
 assert.equal(JSON.stringify(old),before)
 assert.equal(next.version,19)
 assert.equal(next.mobs[0].heard?.steps,undefined)
 assert.throws(()=>migrate(next,17),/Несовместимый мир/)
})

test('Звук · выгруженное тело продолжает путь после лестницы и перезапуска',()=>{
 const {w,body,arrival}=fixture(),id=cellId(body)
 body.populationGroup=id;body.populationSlot=0
 delete body.heard
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[],dormant:[body],dead:[],heading:0,fatigue:0}
 w.mobs=[];w.population={version:1,groups:{[id]:group},last:0}
 const player=w.players.p=spawnHero(w,'mechanic')
 Object.assign(player,{x:1500,y:1500})
 w.t=1;populationStep(w)
 assert.equal(body.remoteGoal?.steps?.length,3)
 const saved=JSON.parse(JSON.stringify(w))
 const bad=structuredClone(saved)
 bad.population.groups[id].dormant[0].remoteGoal.steps[1].level=7
 assert.throws(()=>restore(bad,'training',scene),/Потеряны вещи заражённого/)
 const next=restore(saved,'training',scene)
 next.players.p.online=true
 next.t=500;populationStep(next)
 const moved=next.population!.groups[id].dormant[0]
 assert.equal(moved.level,1)
 assert.equal(moved.remoteGoal?.gate,arrival.steps![1].gate)
 assert.equal(moved.remoteGoal?.steps?.length,2)
 assert.equal(moved.remoteConsumed,undefined)
 assert.equal(next.store!.roots[moved.lootRoot!].where?.level,1)
 const upper=scene.plans.get(w.sites[4].plan!.replace('@0','@1'))!
 const door=floorOf(scene,upper)!.walls.find(v=>v.id===arrival.steps![1].gate)!
 const openWorld=restore(JSON.parse(JSON.stringify(next)),'training',scene)
 openWorld.players.p.online=true
 const before={x:moved.x,y:moved.y,level:moved.level}
 next.t=1000;populationStep(next)
 assert.deepEqual({x:moved.x,y:moved.y,level:moved.level},before)
 setOpen(openWorld,door,true)
 openWorld.t=1000;populationStep(openWorld)
 assert.equal(openWorld.population!.groups[id].dormant[0].remoteGoal?.gate,arrival.steps![2].gate)
})

test('Звук · заражённый поднимается и взламывает дверь за лестницей в симуляции',()=>{
 const {w,body,source,arrival}=fixture()
 const player=w.players.p=spawnHero(w,'mechanic')
 Object.assign(player,source)
 const inputs=new Map<string,Input>([['p',{x:0,y:0,run:false,slow:false}]])
 for(let i=0;i<600&&!w.geo!.changes[arrival.steps![1].gate]?.broken;i++)tick(w,inputs)
 assert.equal(body.level,1)
 assert.equal(w.geo!.changes[arrival.steps![1].gate]?.broken,true)
})
