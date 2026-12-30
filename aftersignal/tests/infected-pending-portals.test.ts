import assert from 'node:assert/strict'
import test from 'node:test'
import {district,spawnHero,visible,type Mob} from '../sim.ts'
import {populationStep,type PopulationGroup} from '../infected/population.ts'
import {populate} from '../infected/origin.ts'
import {soundPortal} from '../infected/sound-route.ts'
import {floorOf} from '../interiors/layout.ts'
import {emit} from '../sound/events.ts'
import {hear} from '../sound/propagation.ts'
import {buildScene} from '../worldgen/loader.ts'
import {change,setOpen,traversable} from '../worldgen/scene.ts'
import {cellId} from '../worldgen/spatial.ts'
import {commonFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'

const scene=buildScene('training')
function fixture(open=true){
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500});w.mobs=[];w.settlement.day={rain:0,tempC:16}
 const lower=scene.plans.get(w.sites[4].plan!)!
 const stair=floorOf(scene,lower)!.fixtures.find(v=>v.link)!
 const upper=scene.plans.get(stair.link!.find(id=>scene.plans.get(id)?.level===1)!)!
 const upperStair=floorOf(scene,upper)!.fixtures.find(v=>v.link&&v.stand.x===stair.stand.x&&v.stand.y===stair.stand.y)!
 const door=floorOf(scene,upper)!.walls.find(v=>v.id.endsWith('/partition/17'))!
 setOpen(w,door,open)
 const point={x:1074.3,y:994.9,level:1},id=cellId(point)
 const group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0,
  pendingMembers:{'0':{...point,place:4}}}
 w.population={version:1,groups:{[id]:group},last:0}
 w.t=1;emit(w,{x:stair.stand.x+1.5,y:stair.stand.y,level:0,type:'glass',radius:58,t:1})
 const expected=hear(w,w.events[0],point)!
 populationStep(w)
 return {w,p,group,stair,upperStair,door,expected}
}

test('Резерв · открытый проём и лестница сохраняют личный маршрут',()=>{
 const {w,group,stair,expected}=fixture()
 assert.equal(expected.steps?.length,2)
 assert.equal(group.pendingMembers!['0'].goal?.steps?.length,2)
 w.t=500;populationStep(w)
 const member=group.pendingMembers!['0']
 assert.equal(member.level,1)
 assert.equal(member.goal?.gate,stair.id)
 assert.equal(member.goal?.nextLevel,0)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 saved.players.p.online=true;saved.t=1000;populationStep(saved)
 const landed=saved.population!.groups[group.id].pendingMembers!['0']
 assert.equal(landed.level,0)
 assert.equal(landed.goal,undefined)
 assert.deepEqual(saved.population!.groups[group.id].pending,[0])
 assert.equal(commonFrame(saved).includes('pendingMembers'),false)
})

test('Резерв · закрытый после звука проём удерживает участника до открытия',()=>{
 const {w,group,door}=fixture(),member=group.pendingMembers!['0']
 const before={x:member.x,y:member.y,level:member.level}
 setOpen(w,door,false);w.t=500;populationStep(w)
 assert.deepEqual({x:member.x,y:member.y,level:member.level},before)
 setOpen(w,door,true);w.t=1000;populationStep(w)
 assert.notDeepEqual({x:member.x,y:member.y,level:member.level},before)
 assert.equal(member.goal?.nextLevel,0)
 w.t=1500;populationStep(w)
 assert.equal(member.level,0)
})

test('Резерв · повреждённая лестница не пропускает участника',()=>{
 const {w,group,upperStair}=fixture(),member=group.pendingMembers!['0']
 w.t=500;populationStep(w)
 const before={x:member.x,y:member.y,level:member.level}
 change(w,upperStair.id,{broken:true})
 w.t=1000;populationStep(w)
 assert.deepEqual({x:member.x,y:member.y,level:member.level},before)
 assert.equal(member.goal?.nextLevel,0)
})

test('Резерв · участник не пересекает проём в активной области',()=>{
 const {w,p,group}=fixture(),member=group.pendingMembers!['0']
 const before={x:member.x,y:member.y,level:member.level}
 Object.assign(p,before)
 w.t=500;populationStep(w)
 assert.deepEqual({x:member.x,y:member.y,level:member.level},before)
 assert.equal(w.mobs.length,0)
})

test('Резерв · препятствие между участником и открытым проёмом блокирует переход',()=>{
 const {w,group}=fixture(),member=group.pendingMembers!['0']
 Object.assign(member,{x:1077,y:998.28})
 delete member.goal
 // Resolve a new sound at this position so the first of two closed doors is
 // considered; reopening only the farther door cannot create a direct path.
 w.t=2;emit(w,{x:1075.5,y:991.325,level:0,type:'glass',radius:58,t:2})
 populationStep(w)
 assert.equal(group.pendingMembers!['0'].goal?.steps?.length,3)
 const before={x:member.x,y:member.y,level:member.level}
 w.t=500;populationStep(w)
 assert.deepEqual({x:member.x,y:member.y,level:member.level},before)
})

test('Резерв · подъём и следующий проём открываются последовательно',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500});w.mobs=[];w.settlement.day={rain:0,tempC:16}
 const lower=scene.plans.get(w.sites[4].plan!)!,stair=floorOf(scene,lower)!.fixtures.find(v=>v.link)!
 const upper=scene.plans.get(stair.link!.find(id=>scene.plans.get(id)?.level===1)!)!
 const door=floorOf(scene,upper)!.walls.find(v=>v.id.endsWith('/partition/17'))!
 setOpen(w,door,true)
 const id=cellId(stair.stand),group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0,
  pendingMembers:{'0':{...stair.stand,place:4}}}
 w.population={version:1,groups:{[id]:group},last:0}
 const source={x:1077,y:998.28,level:1}
 w.t=1;emit(w,{...source,type:'glass',radius:58,t:1});populationStep(w)
 const member=group.pendingMembers!['0']
 assert.equal(member.goal?.steps?.length,3)
 assert.equal(member.goal?.nextLevel,1)
 w.t=500;populationStep(w)
 assert.equal(member.level,1)
 assert.equal(member.goal?.gate,door.id)
 assert.notDeepEqual({x:member.goal?.x,y:member.goal?.y},{x:source.x,y:source.y})
 const loaded=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 loaded.players.p.online=true;loaded.t=1000;populationStep(loaded)
 const moved=loaded.population!.groups[id].pendingMembers!['0']
 assert.ok(moved.goal?.gate?.endsWith('/partition/2'))
 assert.equal(moved.goal?.steps,undefined)
 assert.notDeepEqual({x:moved.goal?.x,y:moved.goal?.y},{x:source.x,y:source.y})
})

test('Резерв · достигший этажа через лестницу может появиться за пределами видимости',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500});w.mobs=[];w.settlement.day={rain:0,tempC:16}
 const lower=scene.plans.get(w.sites[4].plan!)!,stair=floorOf(scene,lower)!.fixtures.find(v=>v.link)!
 const upper=scene.plans.get(stair.link!.find(id=>scene.plans.get(id)?.level===1)!)!
 const door=floorOf(scene,upper)!.walls.find(v=>v.id.endsWith('/partition/17'))!
 setOpen(w,door,true)
 const id=cellId(stair.stand),group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0,
  pendingMembers:{'0':{...stair.stand,place:4}}}
 w.population={version:1,groups:{[id]:group},last:0}
 w.t=1;emit(w,{x:1077,y:998.28,level:1,type:'glass',radius:58,t:1});populationStep(w)
 w.t=500;populationStep(w)
 assert.equal(group.pendingMembers!['0'].level,1)
 Object.assign(p,{x:1100,y:1015,level:0})
 w.t=505;populationStep(w)
 assert.equal(w.mobs.length,1)
 assert.equal(w.mobs[0].level,1)
 assert.equal(w.mobs[0].populationSlot,0)
 assert.equal(w.mobs[0].heard?.gate,door.id)
 assert.deepEqual(group.pending,[])
 assert.deepEqual(group.pendingMembers,{})
 assert.ok(w.store!.roots[w.mobs[0].lootRoot!])
})

test('Резерв · повторная проверка этажа после входа не создаёт скрытое тело',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500});w.mobs=[];w.settlement.day={rain:0,tempC:16}
 const lower=scene.plans.get(w.sites[4].plan!)!,stair=floorOf(scene,lower)!.fixtures.find(v=>v.link)!
 const upper=scene.plans.get(stair.link!.find(id=>scene.plans.get(id)?.level===1)!)!
 const door=floorOf(scene,upper)!.walls.find(v=>v.id.endsWith('/partition/17'))!
 setOpen(w,door,true)
 const id=cellId(stair.stand),group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0,
  pendingMembers:{'0':{...stair.stand,place:4}}}
 w.population={version:1,groups:{[id]:group},last:0}
 w.t=1;emit(w,{x:1077,y:998.28,level:1,type:'glass',radius:58,t:1});populationStep(w)
 w.t=500;populationStep(w)
 assert.equal(group.pendingMembers!['0'].level,1)
 assert.ok(group.pendingMembers!['0'].entry)
 // A new search after entry invalidates the remembered arrival permission.
 w.store!.searched[upper.id+'/checked-after-entry']=[]
 Object.assign(p,{x:1100,y:1015,level:0})
 w.t=505;populationStep(w)
 assert.equal(w.mobs.length,0)
 assert.deepEqual(group.pending,[0])
})

test('Резерв · наблюдение после входа отменяет появление в затронутой комнате',()=>{
 const w=district('training',scene),p=w.players.p=spawnHero(w,'mechanic')
 Object.assign(p,{x:1500,y:1500});w.mobs=[];w.settlement.day={rain:0,tempC:16}
 const lower=scene.plans.get(w.sites[4].plan!)!,stair=floorOf(scene,lower)!.fixtures.find(v=>v.link)!
 const upper=scene.plans.get(stair.link!.find(id=>scene.plans.get(id)?.level===1)!)!
 const door=floorOf(scene,upper)!.walls.find(v=>v.id.endsWith('/partition/17'))!
 setOpen(w,door,true)
 const id=cellId(stair.stand),group:PopulationGroup={id,cell:id,kind:'residential',budget:1,pending:[0],dormant:[],dead:[],heading:0,fatigue:0,
  pendingMembers:{'0':{...stair.stand,place:4}}}
 w.population={version:1,groups:{[id]:group},last:0}
 w.t=1;emit(w,{x:1077,y:998.28,level:1,type:'glass',radius:58,t:1});populationStep(w)
 w.t=500;populationStep(w)
 const member=group.pendingMembers!['0']
 assert.ok(member.entry)
 Object.assign(p,{x:member.x,y:member.y,level:1})
 w.t=501;populationStep(w)
 assert.equal(member.entry,undefined)
 assert.equal(w.mobs.length,0)
 Object.assign(p,{x:1100,y:1015,level:0})
 w.t=505;populationStep(w)
 assert.equal(w.mobs.length,0)
 assert.deepEqual(group.pending,[0])
})

test('Резерв · индекс наблюдения восстанавливается после обычного перезапуска',()=>{
 const {w,group}=fixture()
 w.t=500;populationStep(w)
 assert.ok(group.pendingMembers!['0'].entry)
 const saved=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 const member=saved.population!.groups[group.id].pendingMembers!['0'],p=saved.players.p
 p.online=true;Object.assign(p,{x:member.x,y:member.y,level:member.level})
 saved.t=501;populationStep(saved)
 assert.equal(member.entry,undefined)
 assert.equal(saved.mobs.length,0)
})

test('Резерв · игрок этажом ниже не осматривает помещение наверху',()=>{
 const {w,p,group}=fixture()
 w.t=500;populationStep(w)
 const member=group.pendingMembers!['0']
 assert.ok(member.entry)
 Object.assign(p,{x:member.x,y:member.y,level:0})
 w.t=501;populationStep(w)
 assert.ok(member.entry)
 Object.assign(p,{x:1100,y:1015,level:0})
 w.t=505;populationStep(w)
 assert.equal(w.mobs.length,1)
 assert.equal(w.mobs[0].level,1)
})

test('Резерв · любой из двух игроков может осмотреть место между обновлениями',()=>{
 const {w,group}=fixture(),other=w.players.q=spawnHero(w,'medic')
 Object.assign(other,{x:1502,y:1500})
 w.t=500;populationStep(w)
 const member=group.pendingMembers!['0']
 assert.ok(member.entry)
 Object.assign(other,{x:member.x,y:member.y,level:member.level})
 w.t=501;populationStep(w)
 assert.equal(member.entry,undefined)
 assert.equal(w.mobs.length,0)
})

test('Резерв · несуществующий этаж ожидающего участника отклоняется',()=>{
 const {w,group}=fixture()
 const damaged=JSON.parse(JSON.stringify(w))
 damaged.population.groups[group.id].pendingMembers['0'].level=99
 assert.throws(()=>restore(damaged,'training',scene),/Повреждены позиции резерва/)
})

test('Резерв · близкий игрок за глухой стеной не осматривает место',()=>{
 const {w,p,group}=fixture()
 w.t=500;populationStep(w)
 const member=group.pendingMembers!['0']
 assert.ok(member.entry)
 let hidden:{x:number,y:number,level:number}|undefined
 for(let dx=-14;dx<=14&&!hidden;dx+=2)for(let dy=-14;dy<=14;dy+=2){
  const point={x:member.x+dx,y:member.y+dy,level:1}
  if(Math.hypot(dx,dy)>2&&Math.hypot(dx,dy)<18&&traversable(scene,w,point,point)&&!visible(w,point,member)){
   hidden=point;break
  }
 }
 assert.ok(hidden)
 Object.assign(p,hidden)
 w.t=501;populationStep(w)
 assert.ok(member.entry)
 assert.equal(w.mobs.length,0)
})

test('Резерв · два участника проходят узкую дверь по очереди',()=>{
 const {w,group,stair}=fixture(),first=group.pendingMembers!['0']
 const second={x:1074.3,y:995.6,level:1,place:4}
 group.budget=2;group.pending.push(1);group.pendingMembers!['1']=second
 // Record another event after both participants have individual positions.
 w.t=2;emit(w,{x:stair.stand.x+1.5,y:stair.stand.y,level:0,type:'glass',radius:58,t:2})
 populationStep(w)
 assert.equal(first.goal?.steps?.length,2)
 assert.equal(group.pendingMembers!['1'].goal?.steps?.length,2)
 const before={x:second.x,y:second.y,level:second.level}
 w.t=500;populationStep(w)
 assert.equal(first.goal?.nextLevel,0)
 assert.deepEqual({x:second.x,y:second.y,level:second.level},before)
 w.t=1000;populationStep(w)
 assert.equal(first.level,0)
 assert.equal(group.pendingMembers!['1'].goal?.nextLevel,0)
 assert.equal(second.level,1)
 w.t=1500;populationStep(w)
 assert.equal(second.level,0)
 assert.ok(Math.hypot(first.x-second.x,first.y-second.y)>=.65)
})

test('Резерв · созданный и ожидающий участники не накладываются в проёме',()=>{
 const {w,group,stair}=fixture(),first=group.pendingMembers!['0']
 const body:Mob={x:1074.3,y:995.6,level:1,hp:70,cool:0,populationGroup:group.id,populationSlot:1}
 populate(w,body,4)
 group.budget=2;group.dormant.push(body)
 w.t=2;emit(w,{x:stair.stand.x+1.5,y:stair.stand.y,level:0,type:'glass',radius:58,t:2})
 populationStep(w)
 assert.equal(first.goal?.steps?.length,2)
 assert.equal(body.remoteGoal?.steps?.length,2)
 const before={x:body.x,y:body.y,level:body.level}
 w.t=500;populationStep(w)
 assert.equal(first.goal?.nextLevel,0)
 assert.deepEqual({x:body.x,y:body.y,level:body.level},before)
 w.t=1000;populationStep(w)
 assert.equal(first.level,0)
 assert.equal(body.remoteGoal?.nextLevel,0)
 assert.equal(w.store!.roots[body.lootRoot!].where?.level,1)
 w.t=1500;populationStep(w)
 assert.equal(body.level,0)
 assert.equal(w.store!.roots[body.lootRoot!].where?.level,0)
 assert.ok(Math.hypot(first.x-body.x,first.y-body.y)>=.65)
})

test('Резерв · один открытый проём различает направления с двух сторон',()=>{
 const {w,group,door}=fixture(),first=group.pendingMembers!['0'],goal=first.goal!
 const step=goal.steps![0],mid={x:(door.a.x+door.b.x)/2,y:(door.a.y+door.b.y)/2}
 const opposite={x:2*mid.x-step.x,y:2*mid.y-step.y,level:1,gate:step.gate,
  toward:{x:-step.toward!.x,y:-step.toward!.y}}
 const second={x:1074.3,y:993.1,level:1,place:4,goal:{...goal,x:opposite.x,y:opposite.y,
  steps:[opposite,goal.steps![1]]}}
 group.budget=2;group.pending.push(1);group.pendingMembers!['1']=second
 const beforeFirst={x:first.x,y:first.y},beforeSecond={x:second.x,y:second.y}
 w.t=500;populationStep(w)
 assert.notDeepEqual({x:first.x,y:first.y},beforeFirst)
 assert.notDeepEqual({x:second.x,y:second.y},beforeSecond)
 assert.equal(first.goal?.nextLevel,0)
 assert.equal(group.pendingMembers!['1'].goal?.nextLevel,0)
 assert.ok(Math.hypot(first.x-second.x,first.y-second.y)>=.65)
})

test('Резерв · существо на другом ярусе дороги не занимает проём',()=>{
 const {w,group}=fixture(),first=group.pendingMembers!['0']
 const portal=soundPortal(w,first.goal!.steps![0])!
 const body:Mob={...portal.far,track:{lane:'test/overpass',deck:1},hp:70,cool:0,
  populationGroup:group.id,populationSlot:1}
 populate(w,body,4)
 group.budget=2;group.dormant.push(body)
 w.t=500;populationStep(w)
 assert.equal(first.goal?.nextLevel,0)
 assert.equal(first.level,1)
})
