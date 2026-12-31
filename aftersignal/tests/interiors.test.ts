import test from 'node:test'
import assert from 'node:assert/strict'
import {guideTo} from '../interiors/map.ts'
import {pass} from '../interiors/navigation.ts'
import {resolveSolids} from '../worldgen/solids.ts'
import {rect} from '../worldgen/shape.ts'
import {attachFunctions} from '../worldgen/roles.ts'
import {buildPerimeters} from '../worldgen/doors.ts'
import {target,district,spawnHero,visible,tick,canGive,clear,cfg,type Input} from '../sim.ts'
import {canUnlock,nearbyFixtures,roomOptions,useRoom} from '../interiors/actions.ts'
import {floorOf,zoneAt,layoutMap,prepareBuilding} from '../interiors/layout.ts'
import {disconnected,logicalAccess,interiorPath} from '../interiors/navigation.ts'
import {depth,local,width} from '../interiors/geometry.ts'
import {chooseProgram,equipment,modules,palette,recipes} from '../interiors/presets.ts'
import {LEGACY_INTERIOR_VERSION} from '../interiors/model.ts'
import {buildScene} from '../worldgen/loader.ts'
import {isOpen,pointOf,planAt,traversable,floorAt,setOpen,sceneWithInteriors} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {inShape,offset,axis,leftNormal} from '../worldgen/shape.ts'
import {OSM,TRAINING} from '../worldgen/catalog.ts'
import {nextTiles,encodeTiles,decodeTiles,receiveTiles,streamState} from '../worldgen/sync.ts'
import {restore} from '../persistence.ts'

const scene=buildScene(TRAINING)
const at=(i:number,level=0)=>{
 const base=scene.plans.get(scene.map.places[i].plan!)!
 const plan=scene.map.plans.find(p=>p.building===base.building&&p.level===level)!
 const f=floorOf(scene,plan)
 assert.ok(f)
 return f
}
const idle:Input={x:0,y:0,run:false,slow:false}
function sample(){
 const w=district(TRAINING,scene)
 w.mobs=[]
 const p=w.players.p=spawnHero(w,'mechanic'),q=w.players.q=spawnHero(w,'medic',1)
 const input=new Map([['p',idle],['q',idle]])
 const run=(n:number)=>{for(let i=0;i<n;i++)tick(w,input)}
 return {w,p,q,run,input}
}

test('Пресеты • родительские свойства, взвешенные варианты и условия вложенных комнат',()=>{
 assert.ok(Object.keys(recipes).length>=30)
 assert.ok(Object.keys(modules).length>50)
 assert.ok(Object.keys(palette).length>=40)
 const p=scene.plans.get(at(0).id)!
 const variants=new Set<string>()
 for(let i=0;i<100;i++){
  assert.equal(chooseProgram({...p,area:90},String(i)).variant,'cleaning')
  variants.add(chooseProgram(p,String(i)).variant)
 }
 assert.deepEqual([...variants].sort(),['cleaning','workshop'])
 const desk=equipment('a','bedroom',15,true,[],'1')
 assert.ok(desk.includes('cot'))
 for(let i=0;i<50;i++)assert.ok(!equipment('a','bedroom',13,false,[],String(i)).includes('desk'))
 const station=scene.plans.get(at(3).id)!
 let full=0,small=0
 for(let i=0;i<10000;i++){
  if(chooseProgram(station,String(i)).secure)full++
  if(chooseProgram({...station,area:99},String(i)).secure)small++
 }
 assert.ok(full>6750&&full<7250&&small>2250&&small<2750)
 console.log('Хранилища на 10 000 пресетов каждого размера',full,small)
})

test('Эталон 36 × 18 • разметка, связи и мебель, два выхода, каталки и две непрерывные шахты',()=>{
 const f=at(4),upper=at(4,1)
 assert.equal(f.attempt,0)
 assert.equal(width(f.outline.bounds),36)
 assert.equal(depth(f.outline.bounds),18)
 assert.equal(depth(f.spine!),3)
 assert.deepEqual(f.zones.slice(1).map(z=>[z.kind,z.bounds.left,z.bounds.right,z.bounds.bottom,z.bounds.top]),[
  ['reception',0,10,10.5,18],['exam',10,18,10.5,18],['post',18,26,10.5,18],['medical',26,36,10.5,18],
  ['landing',0,8,0,7.5],['ward',8,20,0,7.5],['sterile',20,28,0,7.5],['service',28,36,0,7.5]])
 assert.equal(f.fixtures.filter(o=>o.kind==='cot').length,3)
 for(const floor of [f,upper]){
  assert.ok(logicalAccess(floor).ok)
  assert.ok(!disconnected(floor)&&!disconnected(floor,true))
  assert.equal(floor.shaftIds.length,2)
  assert.equal(floor.walls.filter(w=>w.kind==='door'||w.kind==='arch').length,9)
  for(const w of floor.walls)if(w.kind==='door')assert.ok(Math.abs(distance(w.a,w.b)-1.2)<.00001)
  for(const v of floor.fixtures){
   assert.equal(zoneAt(floor,v.centre).id,v.room)
   assert.ok(inShape(local(floor.frame,v.stand),floor.outline.shape))
   if(v.kind==='steps')assert.ok(v.link!.includes(f.id)&&v.link!.includes(upper.id))
  }
 }
 assert.equal(new Set(upper.fixtures.filter(o=>o.kind==='cot').map(o=>o.story)).size,12)
 const {w}=sample()
 const doors=scene.plans.get(f.id)!.walls.filter(s=>s.kind==='door')
 assert.equal(doors.length,2)
 const [west,east]=doors.sort((a,b)=>a.a.x-b.a.x)
 for(const door of doors)setOpen(w,door,true)
 const a=offset(pointOf(west),west.normal!,-1),b=offset(pointOf(east),east.normal!,-1)
 assert.ok(traversable(scene,w,a,b,'cart'))
 const battery=f.fixtures.find(o=>o.binding==='service')!,cool=f.fixtures.find(o=>o.binding==='case')!
 assert.equal(distance(battery.stand,scene.map.service!),0)
 assert.equal(distance(cool.stand,scene.map.case),0)
 assert.ok(interiorPath(f,battery.stand,cool.stand,true))
})

test('GEO-04 • служебный этаж и квартира имеют разные двери, содержимое, права, лучи и подходы',()=>{
 const {w,p,q,run}=sample(),f=at(3),upper=at(3,1)
 assert.equal(upper.program.kind,'apartments')
 const key=f.fixtures.find(o=>o.grants?.endsWith('/shift'))!
 const armory=f.walls.find(s=>s.key?.endsWith('/shift'))!
 const home=upper.walls.find(s=>s.key?.endsWith('/flat'))!
 assert.ok(key&&armory&&home)
 assert.notEqual(armory.id,home.id)
 assert.notEqual(armory.key,home.key)
 assert.ok(logicalAccess(f,false).ok)
 assert.ok(upper.fixtures.every(v=>v.kind!=='lockbox'))
 assert.ok(f.fixtures.some(v=>v.kind==='lockbox'))
 Object.assign(p,key.stand)
 const request=roomOptions(w,'p').find(a=>a.subject===key.id&&a.op==='take')!
 assert.ok(request)
 assert.ok(useRoom(w,'p',request))
 run(24)
 assert.ok(p.accessKeys.includes(key.grants!))
 assert.ok(canUnlock(p,armory.key)&&!canUnlock(p,home.key))
 assert.equal(p.bag.pocket_03,1)
 assert.ok(!useRoom(w,'p',request))
 Object.assign(p,offset(pointOf(armory),armory.normal!,-.85))
 const open=roomOptions(w,'p').find(a=>a.subject===armory.id&&a.op==='unlock')!
 assert.ok(useRoom(w,'p',open));run(14)
 assert.ok(isOpen(w,armory)&&!isOpen(w,home))
 const stairs=f.fixtures.find(o=>o.link)!
 Object.assign(p,stairs.stand);Object.assign(q,stairs.stand)
 const up=roomOptions(w,'p').find(o=>o.op==='up')!
 assert.ok(up&&!up.reason)
 assert.ok(useRoom(w,'p',up));run(23)
 assert.equal(p.level,0)
 run(1);assert.equal(p.level,1)
 assert.equal(floorAt(w,p),upper)
 assert.equal(floorAt(w,q),f)
 assert.ok(!visible(w,p,q)&&!canGive(w,'p','q','drink_01'))
 assert.equal(distance(p,q),0)
 const r=restore(w,w.region,scene)
 assert.equal(r.players.p.level,1)
 assert.ok(isOpen(r,armory)&&!isOpen(r,home))
 assert.deepEqual(r.players.p.accessKeys,p.accessKeys)
 const down=roomOptions(w,'p').find(o=>o.op==='down')!
 assert.ok(useRoom(w,'p',down));run(24)
 assert.equal(p.level,0)
 assert.ok(visible(w,p,q))
})

test('Альтернативное открытие • звук до окончания, прерывание, недоступность через стену и завершение',()=>{
 const {w,p,run,input}=sample(),f=at(3)
 const door=f.walls.find(s=>s.key)!,target=f.fixtures.find(o=>o.kind==='lockbox')!
 Object.assign(p,offset(pointOf(door),door.normal!,-.8))
 assert.equal(visible(w,p,target.stand,false),false)
 assert.ok(!nearbyFixtures(w,p).includes(target))
 const press=()=>roomOptions(w,'p').find(a=>a.subject===door.id&&a.op==='force')!
 const option=press()
 assert.ok(option.manual&&option.seconds>=4)
 assert.ok(useRoom(w,'p',option))
 assert.ok(!isOpen(w,door)&&w.noise.end>w.t&&w.events.some(e=>e.type==='scrape'))
 run(20)
 input.set('p',{...idle,x:1});run(1);input.set('p',idle)
 assert.ok(!p.job&&!isOpen(w,door))
 assert.ok(useRoom(w,'p',press()))
 run(option.seconds*20)
 assert.ok(isOpen(w,door)&&w.geo!.changes[door.id].unlocked)
 assert.equal(useRoom(w,'p',option),false)
})

test('Два обыска • один шкаф, одна выдача и ревизия, нет передачи на другой этаж',()=>{
 const {w,p,q,run}=sample(),f=at(4)
 const cart=f.fixtures.find(v=>v.kind==='trolley')!
 Object.assign(p,cart.stand);Object.assign(q,cart.stand)
 const a=roomOptions(w,'p').find(a=>a.subject===cart.id&&a.op==='take')!
 const total=()=>[p,q].reduce((n,x)=>n+Object.values(x.bag).reduce((a,b)=>a+b,0),0)
 const old=total()
 assert.ok(useRoom(w,'p',a));assert.ok(useRoom(w,'q',a));run(23)
 assert.equal(total(),old)
 run(1)
 assert.equal(w.geo!.changes[cart.id].rev,1)
 assert.equal(total(),old+1)
 assert.ok(!p.job&&!q.job)
 assert.ok(!useRoom(w,'q',a))
 const r=restore(w,w.region,scene)
 // First section was consumed exactly once, but the unknown deeper section
 // is no longer incorrectly advertised as empty after restart.
 assert.equal(r.geo!.changes[cart.id].empty,false)
 assert.equal(r.geo!.changes[cart.id].stockSection,1)
 const sections=r.store!.searched[cart.id].map(id=>r.store!.roots[id])
 assert.ok(sections[0].opened&&!sections[0].contents.length&&!sections[1].opened)
 assert.equal(r.geo!.changes[cart.id].rev,1)
 assert.deepEqual(r.players.p.bag,p.bag)
})

test('Сохранение v9 → v10 • не терять груз, погибшего, обстановку и закрытую ранее дверь',()=>{
 const key=OSM[0].map.id,s=sceneWithInteriors(buildScene(key),LEGACY_INTERIOR_VERSION),w=district(key,s)
 const p=w.players.p=spawnHero(w,'medic')
 const q=w.players.q=spawnHero(w,'mechanic',1)
 const f=floorAt(w,p)!
 const v=f.fixtures.find(v=>v.kind==='shelf'||v.kind==='roll')!
 Object.assign(p,v.centre)
 assert.equal(clear(w,p),false)
 w.dead.push({x:p.x,y:p.y,bag:{med_01:5}})
 w.fixed=true;w.campaign.aid=true
 w.sites[0].open=true
 w.geo!.changes[f.id]={empty:true,rev:1}
 const source=JSON.parse(JSON.stringify(w))
 source.version=9
 delete source.geo.interiors;delete source.players.p.accessKeys;delete source.players.q.accessKeys
 const before=JSON.stringify(source)
 const after=restore(source,key,s)
 assert.equal(JSON.stringify(source),before)
 assert.equal(after.geo!.interiors,LEGACY_INTERIOR_VERSION)
 assert.equal(after.version,cfg.version)
 assert.ok(after.fixed&&after.campaign.aid&&after.sites[0].open)
 assert.deepEqual(after.geo!.changes,w.geo!.changes)
 assert.deepEqual(after.players.p.bag,p.bag)
 assert.equal(after.dead[0].bag.med_01,5)
 assert.ok(clear(after,after.players.p)&&clear(after,after.dead[0]))
 assert.ok(distance(p,after.players.p)<2)
 assert.equal(distance(q,after.players.q),0)
 assert.equal(planAt(s,after.players.p)?.id,f.id)
 assert.deepEqual(restore(JSON.parse(JSON.stringify(after)),key,s),after)
 assert.throws(()=>restore({...after,geo:{...after.geo!,interiors:999}},key,s))
})

test('Одинаковые стены, мебель и лестницы в общем плане, после потока ячеек и перестановки этажей',()=>{
 const p=scene.map.places[3]
 const full=nextTiles(scene,streamState(),p)!
 const streamed=receiveTiles(undefined,decodeTiles(JSON.parse(JSON.stringify(encodeTiles(full)))))
 const family=layoutMap(scene).groups.get(scene.plans.get(p.plan!)!.building)!
 const shuffled=prepareBuilding(family.slice().reverse(),layoutMap(scene).context)
 for(const entry of shuffled){
  const onServer=floorOf(scene,entry.plan)!,onClient=floorOf(streamed,streamed.plans.get(entry.plan.id))!
  assert.ok(onServer&&onClient)
  assert.deepEqual(JSON.parse(JSON.stringify(onServer)),JSON.parse(JSON.stringify(onClient)))
  assert.deepEqual(onServer,entry.floor)
 }
})

test('Окна, техническая вода, чтение и видимость имеют последствия на сервере',()=>{
 const {w,p,run}=sample(),f=at(4)
 const window=scene.plans.get(f.id)!.walls.find(e=>e.kind==='window')!
 const normal=leftNormal(axis(window.a,window.b))
 Object.assign(p,offset(pointOf(window),normal,-.8))
 const inside=offset(pointOf(window),normal,.4)
 assert.ok(visible(w,p,inside))
 assert.ok(!visible(w,p,inside,false))
 const options=roomOptions(w,'p').filter(o=>o.subject===window.id)
 assert.ok(options.some(o=>o.op==='smash'&&o.manual))
 assert.ok(useRoom(w,'p',options.find(o=>o.op==='window')!));run(10)
 assert.ok(visible(w,p,inside,false))
 const sink=f.fixtures.find(v=>v.kind==='sink')!
 Object.assign(p,sink.stand);p.alertness=80
 assert.ok(useRoom(w,'p',roomOptions(w,'p').find(o=>o.subject===sink.id&&o.op==='wash')!));run(25)
 assert.equal(w.geo!.changes[sink.id].water,2750)
 assert.ok(p.alertness>82)
 const note=f.fixtures.find(v=>v.kind==='notice')!
 Object.assign(p,note.stand)
 assert.ok(useRoom(w,'p',roomOptions(w,'p').find(o=>o.subject===note.id&&o.op==='read')!));run(5)
 assert.equal(p.notice?.text,f.program.story)
 assert.ok(restore(w,w.region,scene).geo!.changes[note.id].read)
})

test('Указатель ведёт через дверь осмотра, коридор и порог, даже когда цель точно на контуре',()=>{
 const {w,p}=sample(),f=at(4)
 const tray=f.fixtures.find(v=>v.kind==='tray')!
 Object.assign(p,tray.stand)
 const goal=target(w,'p')
 assert.equal(distance(goal.p,w.sites[4].door!),0)
 const course=guideTo(w,'p',f,goal.p)!
 assert.ok(course.path.length>=4)
 const door=f.walls.find(e=>e.kind==='door'&&e.room===tray.room)!
 assert.ok(distance(pointOf(door),course.path[1])<.6)
 for(let i=1;i<course.path.length-1;i++)
  assert.ok(pass(f,local(f.frame,course.path[i-1]),local(f.frame,course.path[i])))
 assert.equal(distance(course.path.at(-1)!,goal.p),0)
 const upper=at(4,1)
 Object.assign(p,upper.fixtures.find(v=>v.kind==='cot')!.stand)
 const next=guideTo(w,'p',upper,w.sites[0])!
 assert.ok(next.stairs&&next.path.length>1)
 assert.ok(upper.fixtures.some(v=>v.link&&distance(v.stand,next.end)<.01))
})

test('У арендаторов с двух сторон разные входы, модуль аптеки занимает ближнюю секцию',()=>{
 const {solids}=resolveSolids([{id:'two',polygons:[rect(100,100,32,16)],priority:0,level:0,end:1,kind:'shop'}])
 const layer={roads:[],masks:[],entrances:[
  {x:84,y:100,id:'west',level:0,access:'main'},{x:116,y:100,id:'east',level:0,access:'yes'}],
  pois:[{id:'a',kind:'shop',level:0,x:88,y:100,active:true,source:'shop'},
   {id:'b',kind:'pharmacy',level:0,x:112,y:100,active:true,source:'amenity'}]}
 const roles=attachFunctions(solids,layer)
 const [p]=buildPerimeters(solids,layer,roles,'shops')
 assert.equal(p.uses.length,2)
 const entry=(ref:string)=>pointOf(p.walls.find(e=>e.id===p.uses.find(u=>u.ref===ref)!.frontage)!)
 const a=entry('a'),b=entry('b')
 assert.ok(a.x<b.x)
 const f=prepareBuilding([p],{seed:'shops'})[0].floor!
 const z=f.zones.find(q=>q.ref==='b')!
 assert.equal(z.kind,'dispensing')
 assert.ok(distance(b,z.centre)<distance(a,z.centre))
 assert.ok(f.fixtures.some(v=>v.room===z.id&&v.kind==='medicine'))
 assert.ok(!f.unplaced.length)
})

test('Остекление дежурной части пропускает взгляд, через него нельзя шагнуть как через окно',()=>{
 const {w,p}=sample(),f=at(3)
 const glass=f.walls.find(v=>v.kind==='glass')!
 assert.ok(glass)
 const n=leftNormal(axis(glass.a,glass.b))
 const pos=pointOf(glass)
 const a=offset(pos,n,-.49),b=offset(pos,n,.49)
 Object.assign(p,a)
 assert.ok(visible(w,p,b))
 assert.ok(!visible(w,p,b,false)&&!traversable(scene,w,p,b))
 const options=roomOptions(w,'p').filter(o=>o.subject===glass.id)
 assert.deepEqual(options.map(o=>o.op),['smash'])
})

test('Компактная больница • приём, перевязка, аптечный модуль, ключ и двусторонний проход с тележкой',()=>{
 const s=sceneWithInteriors(buildScene(OSM[1].fill.id),LEGACY_INTERIOR_VERSION),p=s.plans.get(s.map.places[4].plan!)!
 const f=floorOf(s,p)!
 assert.equal(f.program.variant,'clinic')
 assert.equal(f.zones[1].kind,'reception')
 assert.equal(f.zones[2].kind,'treatment')
 const pharmacy=f.fixtures.filter(o=>o.key?.endsWith('/pharmacy'))
 assert.equal(pharmacy.length,1)
 assert.ok(f.fixtures.some(o=>o.grants===pharmacy[0].key))
 const cart=f.fixtures.find(o=>o.binding==='main')!,box=f.fixtures.find(o=>o.binding==='case')!
 assert.equal(cart.kind,'maintenance')
 assert.ok(interiorPath(f,box.stand,cart.stand,true))
 assert.ok(interiorPath(f,cart.stand,box.stand,true))
 assert.ok(logicalAccess(f,false).ok)
})

test('Упакованная подсказка о попытке сохраняет проверку проходов и прежний результат',()=>{
 const s=sceneWithInteriors(buildScene(OSM[0].map.id),LEGACY_INTERIOR_VERSION)
 const p=s.map.plans.find(p=>p.building==='osm/relation/1252853'&&p.level===0)!
 const map=layoutMap(s),family=map.groups.get(p.building)!
 assert.ok(p.layout&&p.layout.attempt>0&&family.length>1)
 const first=floorOf(s,p)!
 assert.ok(first&&family.slice(1).every(q=>!map.results.has(q.id)))
 const result=prepareBuilding(family.slice().reverse(),map.context)
 for(const q of result){
  const streamed=floorOf(s,q.plan)!
  assert.ok(streamed&&q.floor)
  assert.deepEqual({...streamed,errors:[]},{...q.floor,errors:[]})
  assert.equal(disconnected(streamed),undefined)
 }
 map.results.clear()
 const original=p.layout.attempt
 p.layout.attempt=0
 const regenerated=floorOf(s,p)!
 assert.equal(regenerated.attempt,original)
 assert.ok(regenerated.errors.length)
})

test('В маленьком магазине касса делит стойку с информацией, несовместимая служба остаётся в отчёте',()=>{
 const {solids}=resolveSolids([{id:'small',polygons:[rect(100,100,9,9)],priority:0,level:0,end:1,kind:'shop'}])
 const layer={roads:[],masks:[],entrances:[],pois:[{id:'a',kind:'shop',level:0,x:99,y:100,active:true,source:'shop'},
  ...Array.from({length:3},(_,i)=>({id:'b'+i,kind:i===2?'restaurant':'office',level:0,x:102,y:100,active:true,source:'office'}))]}
 const [p]=buildPerimeters(solids,layer,attachFunctions(solids,layer),'mixed')
 const f=prepareBuilding([p],{seed:'mixed'})[0].floor!
 const z=f.zones.find(z=>z.shared)
 assert.ok(z&&z.label.includes('Стойка информации'))
 const desk=f.fixtures.find(v=>v.room===z.id&&v.kind==='till')!
 assert.equal(desk.story,recipes.office.story)
 assert.deepEqual(f.unplaced,['b2'])
})

test('Осколки · опасный переход и уборка из меню настоящего окна',()=>{
 for(const cleaned of [false,true]){
  const {w,p,run}=sample()
  const plan=scene.plans.get(at(0).id)!
  const e=plan.walls.find(e=>{
   if(e.kind!=='window')return false
   const normal=leftNormal(axis(e.a,e.b)),mid=pointOf(e)
   return [-.75,.75].every(d=>clear(w,offset(mid,normal,d)))
  })!
  assert.ok(e)
  Object.assign(p,offset(pointOf(e),leftNormal(axis(e.a,e.b)),-.75))
  const perform=(op:string)=>{
   const choice=roomOptions(w,'p').find(v=>v.subject===e.id&&v.op===op)!
   assert.ok(choice,op)
   assert.ok(!choice.reason,choice.reason)
   assert.ok(useRoom(w,'p',choice))
   run(Math.ceil(choice.seconds*20))
  }
  perform('smash')
  if(cleaned)perform('clearGlass')
  const before={...p}
  perform('climb')
  assert.ok(distance(before,p)>1)
  assert.equal(p.body[3].kind,cleaned?undefined:'deep')
  const saved=restore(w,w.region,scene)
  assert.equal(saved.geo!.changes[e.id].cleaned,cleaned||undefined)
  assert.equal(saved.players.p.body[3].loss,cleaned?0:.5)
 }
})
