import assert from 'node:assert/strict'
import test from 'node:test'
import {district,spawnHero,tick,type Input,type Mob} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {commonFrame,worldFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {change} from '../worldgen/scene.ts'
import {buildScene} from '../worldgen/loader.ts'
import {cellId} from '../worldgen/spatial.ts'

const scene=buildScene('training')
function fixture(){
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 const plan=scene.plans.get(w.sites[4].plan!)!
 const stair=floorOf(scene,plan)!.fixtures.find(v=>v.link)!
 Object.assign(p,stair.stand)
 const body:Mob={...stair.stand,level:1,hp:73,cool:0,arms:[12,0]}
 populate(w,body,'resident');w.mobs=[body]
 const inputs=new Map<string,Input>([['p',{x:0,y:0,run:false,slow:false}]])
 emit(w,{...stair.stand,type:'glass',radius:32,t:w.t})
 const run=(count:number)=>{for(let i=0;i<count;i++)tick(w,inputs)}
 return {w,p,body,stair,inputs,run}
}

test('Лестница · активный заражённый слышит переход и проходит его за 1,2 секунды',()=>{
 const {w,body,run}=fixture(),root=body.lootRoot!,items=[...w.store!.roots[root].contents]
 run(24)
 assert.equal(body.level,1)
 assert.equal(body.heard?.nextLevel,0)
 assert.equal(JSON.parse(worldFrame(w,'p',commonFrame(w))).mobs[0].heard,undefined)
 run(1)
 assert.equal(body.level,0)
 assert.equal(body.heard,undefined)
 assert.equal(w.store!.roots[root].where?.level,0)
 assert.deepEqual(body.arms,[12,0])
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(next.mobs[0].uid,body.uid)
 assert.equal(next.mobs[0].level,0)
 assert.deepEqual(next.store!.roots[root].contents,items)
})

test('Лестница · оглушение прерывает переход и отсчёт начинается заново',()=>{
 const {w,body,run}=fixture()
 run(10);body.stagger=w.t+20
 run(20)
 assert.equal(body.level,1)
 run(23)
 assert.equal(body.level,1)
 run(2)
 assert.equal(body.level,0)
})

test('Лестница · обнаружение цели прерывает переход',()=>{
 const {p,body,run}=fixture()
 run(10)
 p.level=1
 body.sight={yaw:0,progress:{p:1}}
 run(1)
 assert.ok(body.strike)
 p.level=0
 run(48)
 assert.equal(body.level,1)
 run(1)
 assert.equal(body.level,0)
})

test('Лестница · повреждение площадки отменяет переход до восстановления',()=>{
 const {w,body,stair,run}=fixture()
 run(10);change(w,stair.id,{broken:true})
 run(30)
 assert.equal(body.level,1)
 change(w,stair.id,{broken:false})
 run(24)
 assert.equal(body.level,1)
 run(1)
 assert.equal(body.level,0)
})

test('Лестница · незавершённый переход после загрузки начинается заново',()=>{
 const {w,body,inputs,run}=fixture()
 run(20)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 next.players.p.online=true
 for(let i=0;i<24;i++)tick(next,inputs)
 assert.equal(next.mobs[0].level,1)
 tick(next,inputs)
 assert.equal(next.mobs[0].level,0)
 assert.equal(next.mobs[0].uid,body.uid)
})

test('Лестница · выгрузка прерывает незавершённый переход',()=>{
 const {w,p,body,stair,run}=fixture(),id=cellId(body)
 body.populationGroup=id;body.populationSlot=0
 const group={id,cell:id,kind:'residential' as const,budget:1,pending:[],dormant:[] as Mob[],dead:[],heading:0,fatigue:0}
 w.population={version:1,groups:{[id]:group},last:0}
 run(10);Object.assign(p,{x:1500,y:1500})
 run(5)
 assert.equal(group.dormant[0],body)
 assert.equal(body.level,1)
 Object.assign(p,stair.stand)
 group.dormant.pop();w.mobs.push(body)
 run(20)
 assert.equal(body.level,1)
 run(5)
 assert.equal(body.level,0)
})
