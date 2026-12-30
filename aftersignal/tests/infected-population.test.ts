import assert from 'node:assert/strict'
import test from 'node:test'
import {district,spawnHero,action,dist,visible,type Mob} from '../sim.ts'
import {populate} from '../infected/origin.ts'
import {populationStep,preparePopulation,type PopulationGroup} from '../infected/population.ts'
import {commonFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {buildScene} from '../worldgen/loader.ts'
import {cellId} from '../worldgen/spatial.ts'
import {planAt,traversable} from '../worldgen/scene.ts'
import {emit} from '../sound/events.ts'

const scene=buildScene('training')
test('Резерв · плотности режимов воспроизводимы и старые миры остаются без резерва',()=>{
 const sums:number[]=[]
 for(const mode of ['first','common','silence'] as const){
  const w=district('training',scene)
  assert.equal(w.population,undefined)
  w.mobs=[];w.store!.seed='population-test';w.rules.mode=mode
  preparePopulation(w)
  const groups=Object.values(w.population!.groups)
  assert.ok(groups.some(g=>g.kind==='residential'))
  assert.ok(groups.some(g=>g.kind==='sparse'))
  sums.push(groups.reduce((sum,g)=>sum+g.budget,0))
  const other=district('training',scene)
  other.mobs=[];other.store!.seed='population-test';other.rules.mode=mode
  preparePopulation(other)
  assert.deepEqual(other.population,w.population)
 }
 assert.ok(sums[0]<sums[1]&&sums[1]<sums[2])
 const old=JSON.parse(JSON.stringify(district('training',scene)))
 old.version=13
 const original=JSON.stringify(old)
 const restored=restore(old,'training',scene)
 assert.equal(restored.population,undefined)
 assert.equal(restored.mobs.length,old.mobs.length)
 assert.equal(restored.version,14)
 assert.equal(JSON.stringify(old),original)
})

test('Новый мир · исходные встречи входят в бюджет ячейки',()=>{
 for(const mode of ['first','common','silence'] as const){
  const w=district('training',scene,{mode,spread:'normal'})
  assert.ok(w.population)
  assert.ok(w.mobs.every(m=>m.populationGroup&&m.populationSlot!==undefined))
  const before=JSON.parse(JSON.stringify(w))
  const restored=restore(before,'training',scene)
  assert.equal(restored.version,14)
  assert.equal(restored.rules.mode,mode)
  assert.deepEqual(restored.population,w.population)
 }
})

test('Резерв · граница, точные вещи и травмы, рестарт, гибель без повторного появления',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 w.mobs=[]
 const z:Mob={x:927,y:910,hp:70,cool:0,arms:[45,0],legs:[0,12]}
 populate(w,z,'resident')
 const group:PopulationGroup={id:'14,14',cell:'14,14',kind:'residential',budget:1,pending:[],dormant:[z],dead:[],heading:0,fatigue:0}
 z.populationGroup=group.id;z.populationSlot=0
 w.population={version:1,groups:{[group.id]:group},last:0}
 const stock=w.store!.roots[z.lootRoot!],items=[...stock.contents]
 Object.assign(p,{x:1040,y:1000})
 w.t=5;populationStep(w)
 assert.equal(w.mobs.length,1)
 assert.equal(group.dormant.length,0)
 assert.equal(w.mobs[0],z)
 Object.assign(p,{x:1500,y:1500})
 w.t=10;populationStep(w)
 assert.equal(w.mobs.length,0)
 assert.equal(group.dormant[0],z)
 assert.deepEqual(stock.contents,items)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(JSON.stringify(commonFrame(next)).includes('populationGroup'),false)
 assert.equal(commonFrame(next).includes('"population"'),false)
 const saved=next.population!.groups[group.id]
 assert.equal(saved.dormant[0].hp,70)
 assert.deepEqual(saved.dormant[0].arms,[45,0])
 assert.deepEqual(saved.dormant[0].legs,[0,12])
 next.players.p.online=true
 Object.assign(next.players.p,{x:1040,y:1000})
 next.t=15;populationStep(next)
 assert.equal(next.mobs.length,1)
 assert.equal(next.mobs[0].lootRoot,z.lootRoot)
 assert.deepEqual(next.store!.roots[z.lootRoot!].contents,items)
 const survivor=next.mobs[0]
 survivor.hp=1
 Object.assign(next.players.p,{x:survivor.x+.7,y:survivor.y,cool:0,ammo:0})
 action(next,'p','hit',{x:-1,y:0})
 assert.equal(next.mobs.length,0)
 assert.deepEqual(saved.dead,[0])
 assert.equal(next.store!.roots[z.lootRoot!].unavailable,false)
 Object.assign(next.players.p,{x:1500,y:1500})
 next.t=20;populationStep(next)
 Object.assign(next.players.p,{x:1040,y:1000})
 next.t=25;populationStep(next)
 assert.equal(next.mobs.length,0)
 assert.equal(saved.pending.length,0)
 assert.equal(saved.dormant.length,0)
 const again=restore(JSON.parse(JSON.stringify(next)),'training',scene)
 assert.deepEqual(again.population!.groups[group.id].dead,[0])
 assert.equal(cellId(z),group.cell)
 const damaged=JSON.parse(JSON.stringify(next))
 damaged.population.groups[group.id].pending.push(0)
 assert.throws(()=>restore(damaged,'training',scene),/Повтор заражённого/)
})

test('Резерв · появление только вне видимости и не в уже осмотренном здании',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 w.mobs=[];w.store!.seed='birth-test'
 const group:PopulationGroup={id:'14,14',cell:'14,14',kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0}
 w.population={version:1,groups:{[group.id]:group},last:0}
 const home=scene.plans.get(w.sites[0].plan!)!
 w.geo!.changes[home.id+'/already-searched']={rev:1}
 Object.assign(p,{x:1040,y:1000})
 for(let i=1;i<=20&&!w.mobs.length;i++){w.t=i*5;populationStep(w)}
 assert.equal(w.mobs.length,1)
 const z=w.mobs[0]
 assert.ok(dist(p,z)>=18)
 assert.equal(visible(w,p,z),false)
 assert.notEqual(planAt(scene,z)?.id,home.id)
 assert.ok(z.lootRoot&&w.store!.roots[z.lootRoot].unavailable)
 assert.deepEqual(group.pending,[])
 assert.equal(z.populationSlot,0)
})

test('Резерв · возвращение следует за текущей ячейкой, а не ячейкой происхождения',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 w.mobs=[]
 const far:Mob={x:1500,y:1500,hp:100,cool:0},near:Mob={x:927,y:910,hp:70,cool:0}
 const group:PopulationGroup={id:'5,5',cell:'5,5',kind:'residential',budget:2,pending:[],dormant:[far,near],dead:[],heading:0,fatigue:0}
 for(const [slot,mob] of [far,near].entries()){
  populate(w,mob,'resident');mob.populationGroup=group.id;mob.populationSlot=slot
 }
 w.population={version:1,groups:{[group.id]:group},last:0}
 Object.assign(p,{x:1040,y:1000})
 w.t=5;populationStep(w)
 assert.deepEqual(w.mobs,[near])
 assert.deepEqual(group.dormant,[far])
 assert.equal(restore(JSON.parse(JSON.stringify(w)),'training',scene).mobs[0].uid,near.uid)
})

test('Дальние группы · громкий сигнал сохраняется до десятиминутного обновления пути',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 w.mobs=[]
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0}
 w.population={version:1,groups:{[group.id]:group},last:0}
 w.t=1;emit(w,{x:288,y:352,level:0,t:w.t,type:'horn'})
 populationStep(w)
 assert.equal(w.population.signals?.length,1)
 populationStep(w)
 assert.equal(w.population.signals?.length,1,'событие не повторяется в каждом тике')
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 next.players.p.online=true
 next.t=495;populationStep(next)
 assert.equal(next.population!.groups[group.id].cell,'3,5')
 next.t=500;populationStep(next)
 const moved=next.population!.groups[group.id]
 assert.equal(moved.cell,'4,5')
 assert.equal(moved.fatigue,2)
 assert.equal(moved.heading,0)
 assert.equal(moved.goal?.x,288)
 assert.deepEqual(next.population!.signals,[])
 const again=restore(JSON.parse(JSON.stringify(next)),'training',scene)
 assert.deepEqual(again.population!.groups[group.id],moved)
})

test('Дальние группы · известное тело проходит проверенный путь вместе с вещами',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 w.mobs=[]
 const z:Mob={x:224,y:352,hp:70,cool:0,arms:[45,0]}
 populate(w,z,'resident')
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:2,pending:[0],dormant:[z],dead:[],heading:0,fatigue:0}
 z.populationGroup=group.id;z.populationSlot=1
 w.population={version:1,groups:{[group.id]:group},last:0}
 const stock=w.store!.roots[z.lootRoot!],items=[...stock.contents]
 w.t=1;emit(w,{x:288,y:352,level:0,t:w.t,type:'horn'});populationStep(w)
 w.t=500;populationStep(w)
 assert.equal(group.cell,'4,5')
 assert.equal(group.goal?.x,288)
 assert.deepEqual({x:z.x,y:z.y},{x:288,y:352})
 assert.equal(stock.where?.x,288)
 assert.equal(stock.where?.y,352)
 assert.deepEqual(stock.contents,items)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(next.population!.groups[group.id].dormant[0].hp,70)
 assert.deepEqual(next.population!.groups[group.id].dormant[0].arms,[45,0])
})

test('Дальние группы · разделённые тела не стягиваются и не исчезают при маршруте',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 w.mobs=[]
 const z:Mob={x:927,y:910,hp:70,cool:0}
 populate(w,z,'resident')
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:1,pending:[],dormant:[z],dead:[],heading:0,fatigue:0}
 z.populationGroup=group.id;z.populationSlot=0
 w.population={version:1,groups:{[group.id]:group},last:0}
 w.t=1;emit(w,{x:288,y:352,level:0,t:w.t,type:'horn'});populationStep(w)
 w.t=500;populationStep(w)
 assert.equal(group.cell,'3,5')
 assert.deepEqual({x:z.x,y:z.y},{x:927,y:910})
 assert.equal(restore(JSON.parse(JSON.stringify(w)),'training',scene).population!.groups[group.id].dormant[0].uid,z.uid)
})

test('Дальние группы · известное тело не проходит через закрытую стену',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500})
 w.mobs=[]
 const z:Mob={x:1103,y:996,hp:70,cool:0}
 populate(w,z,'resident')
 const group:PopulationGroup={id:'17,15',cell:'17,15',kind:'residential',budget:1,pending:[],dormant:[z],dead:[],heading:0,fatigue:0}
 z.populationGroup=group.id;z.populationSlot=0
 w.population={version:1,groups:{[group.id]:group},last:0}
 assert.equal(traversable(scene,w,z,{x:z.x,y:z.y+64,level:0}),false)
 w.t=1;emit(w,{x:1120,y:1056,level:0,t:w.t,type:'horn'});populationStep(w)
 w.t=500;populationStep(w)
 assert.equal(group.cell,'17,15')
 assert.deepEqual({x:z.x,y:z.y},{x:1103,y:996})
 assert.equal(w.store!.roots[z.lootRoot!].where?.y,996)
})

test('Дальние группы · известное тело не переносится в активное кольцо',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:416,y:352})
 w.mobs=[]
 const z:Mob={x:224,y:352,hp:100,cool:0}
 populate(w,z,'resident')
 const group:PopulationGroup={id:'3,5',cell:'3,5',kind:'sparse',budget:1,pending:[],dormant:[z],dead:[],heading:0,fatigue:0}
 z.populationGroup=group.id;z.populationSlot=0
 w.population={version:1,groups:{[group.id]:group},last:0}
 w.t=1;emit(w,{x:288,y:352,level:0,t:w.t,type:'horn'});populationStep(w)
 w.t=500;populationStep(w)
 assert.equal(group.cell,'3,5')
 assert.equal(z.x,224)
 assert.equal(w.mobs.length,0)
})

test('Резерв · видимое тело за активным кольцом не исчезает с широкого экрана',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:224,y:352})
 w.mobs=[]
 const z:Mob={x:608,y:352,hp:70,cool:0}
 populate(w,z,'resident')
 const group:PopulationGroup={id:'9,5',cell:'9,5',kind:'sparse',budget:1,pending:[],dormant:[],dead:[],heading:0,fatigue:0}
 z.populationGroup=group.id;z.populationSlot=0
 w.population={version:1,groups:{[group.id]:group},last:0};w.mobs=[z]
 assert.equal(visible(w,p,z),true)
 const inputs=new Map([['p',{x:0,y:0,run:false,slow:false,viewRadius:400}]])
 w.t=5;populationStep(w,inputs)
 assert.deepEqual(w.mobs,[z])
 assert.deepEqual(group.dormant,[])
 inputs.get('p')!.viewRadius=256
 w.t=10;populationStep(w,inputs)
 assert.deepEqual(w.mobs,[])
 assert.deepEqual(group.dormant,[z])
 assert.equal(w.store!.roots[z.lootRoot!].where?.x,608)
 inputs.get('p')!.viewRadius=330
 w.t=15;populationStep(w,inputs)
 assert.deepEqual(w.mobs,[z])
 assert.deepEqual(group.dormant,[])
})
