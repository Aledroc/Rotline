import assert from 'node:assert/strict'
import test from 'node:test'
import {action,bed,district,spawnHero,stepRoom,type Mob} from '../sim.ts'
import {advancePopulationClock,populationDeath,populationStep,type Population,type PopulationGroup} from '../infected/population.ts'
import {populate,releaseStock} from '../infected/origin.ts'
import {restore} from '../persistence.ts'
import {scene} from './ward.ts'

test('Давление · тяжёлое столкновение откладывает новые появления, не удаляя живых',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1040,y:1000})
 w.mobs=[]
 const group:PopulationGroup={id:'14,14',cell:'14,14',kind:'residential',budget:7,pending:[6],dormant:[],dead:[],heading:0,fatigue:0}
 w.population={version:1,groups:{[group.id]:group},last:0}
 const bodies:Mob[]=[]
 for(let slot=0;slot<6;slot++){
  const body:Mob={x:927+slot*.1,y:910,hp:100,cool:0,populationGroup:group.id,populationSlot:slot}
  populate(w,body,'resident');bodies.push(body);w.mobs.push(body)
 }
 advancePopulationClock(w,1000)
 for(const body of bodies.slice(0,5)){
  releaseStock(w,body);populationDeath(w,body)
  w.mobs=w.mobs.filter(m=>m!==body)
 }
 const relief=w.population.relief![0]
 assert.ok(relief.until>=181000&&relief.until<=361000)
 assert.deepEqual(group.dead,[0,1,2,3,4])
 assert.equal(w.mobs[0],bodies[5])
 for(let i=1;i<=10;i++){w.t=i*5;populationStep(w)}
 assert.deepEqual(group.pending,[6])
 assert.equal(w.mobs.includes(bodies[5]),true)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.deepEqual(saved.population!.relief,w.population.relief)
 saved.players.p.online=true
 advancePopulationClock(saved,relief.until-(saved.population!.realMs??0)+1)
 for(let i=1;i<=30&&saved.population!.groups[group.id].pending.length;i++){
  saved.t+=5;populationStep(saved)
 }
 assert.deepEqual(saved.population!.groups[group.id].pending,[])
 assert.ok(saved.mobs.some(m=>m.uid===bodies[5].uid))
 assert.deepEqual(saved.population!.relief,[])
})

test('Давление · ускорение сна не сокращает реальное время передышки',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 w.mobs=[];Object.assign(p,bed(w));p.wake=1000
 w.population={version:1,groups:{},last:0,realMs:0,relief:[{x:p.x,y:p.y,level:0,until:180000}]}
 const inputs=new Map([['p',{x:0,y:0,run:false,slow:false}]])
 advancePopulationClock(w,50)
 stepRoom(w,inputs)
 assert.ok(w.t>1)
 assert.equal(w.population.realMs,50)
 assert.equal(w.population.relief!.length,1)
})

test('Давление · редкие и удалённые гибели не считаются тяжёлым столкновением',()=>{
 const w=district('training',scene)
 const group:PopulationGroup={id:'14,14',cell:'14,14',kind:'residential',budget:10,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
 w.population={version:1,groups:{[group.id]:group},last:0,realMs:0}
 const dead=(slot:number,x:number)=>populationDeath(w,{x,y:910,hp:0,cool:0,populationGroup:group.id,populationSlot:slot})
 dead(0,927)
 advancePopulationClock(w,31000)
 for(let slot=1;slot<5;slot++)dead(slot,927+slot)
 dead(5,1200)
 assert.equal(w.population.relief,undefined)
 dead(6,928)
 assert.equal((w.population as Population).relief?.length,1)
})

test('Давление · реальные боевые действия создают передышку один раз',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:930,y:910,ammo:0})
 w.mobs=[]
 const group:PopulationGroup={id:'14,14',cell:'14,14',kind:'residential',budget:5,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
 w.population={version:1,groups:{[group.id]:group},last:0,realMs:0}
 for(let slot=0;slot<5;slot++){
  const body:Mob={x:931+slot*.03,y:910,hp:1,cool:0,populationGroup:group.id,populationSlot:slot}
  populate(w,body,'resident');w.mobs.push(body)
 }
 for(let i=0;i<5;i++){
  p.cool=0
  action(w,'p','hit',{x:1,y:0})
  assert.equal(w.mobs.length,4-i)
 }
 assert.deepEqual(group.dead,[0,1,2,3,4])
 assert.equal(w.population.relief?.length,1)
 assert.equal(Object.values(w.store!.roots).filter(root=>root.kind==='remains'&&!root.unavailable).length,5)
})
