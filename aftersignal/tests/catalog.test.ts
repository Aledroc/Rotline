import {rearGlassDefs,roadRearGlassSlots,roadRearGlassDef,roadRearGlassPart,damageRoadRearGlass} from '../worldgen/road-rear-glass.ts'
import {roadRearGlassFixture,rearGlassApproach} from './road-rear-glass-fixture.ts'
import {roadRearGlassServiceView} from '../inventory/road-rear-glass-service.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,clear,type World} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {catalog,definition,fuelTypes} from '../inventory/catalog.ts'
import {advanceInventory,beginInventory,ref} from '../inventory/commands.ts'
import {verbs} from '../inventory/verbs.ts'
import {personal,refresh,grant} from '../inventory/actors.ts'
import {initialize} from '../inventory/state.ts'
import {guns} from '../inventory/loadout.ts'
import {fillMagazine} from '../inventory/magazine.ts'
import {issue,verify,fluid} from '../inventory/ledger.ts'
import {quote} from '../inventory/market.ts'
import {deployBed} from '../inventory/bedding.ts'
import {tentPlacement} from '../inventory/tent.ts'
import {generatorPlacement,installGenerator} from '../inventory/generator.ts'
import {distance} from '../worldgen/spatial.ts'
import {waterAt,planAt} from '../worldgen/scene.ts'
import type {Request,Thing} from '../inventory/model.ts'
import {cartFixture} from './cart-service-fixture.ts'
import {outdoorCampFixture} from './outdoor-camp-fixture.ts'
import {frontGlassDefs,roadFrontGlassPart,roadFrontGlassDef,damageRoadFrontGlass} from '../worldgen/road-front-glass.ts'
import {roadFrontGlassFixture,frontGlassApproach} from './road-front-glass-fixture.ts'
import {roadFrontGlassServiceView} from '../inventory/road-front-glass-service.ts'
import {bin,touch} from '../inventory/ledger.ts'

const scene=buildScene('training'),island=buildScene('51.5,-0.13~island')
const plan=(i:number)=>scene.plans.get(scene.map.places[i].plan!)!
const windowPiece=plan(0).walls.find(w=>w.a.x===891&&w.kind==='window')!
const sink=floorOf(scene,plan(0))!.fixtures.find(v=>v.kind==='sink')!
const cabinet=floorOf(scene,plan(3))!.fixtures.find(v=>v.key)!
/** Ignore passage of time, protocol counters, and the notice. Require a gameplay consequence. */
function state(w:World){
 const s=w.store!,p=w.players.me
 return JSON.stringify([Object.values(s.items).map(v=>[v.id,v.parent,v.count,v.durability,v.dirt,v.wet,v.charge,
  v.sealed,v.active,v.cooked,v.prepared,v.fluid?.ml,v.fluid?.quality]),
  w.geo?.changes,w.fixed,w.power,w.charge,s.base,s.van,s.market,s.spots,s.plots,w.noise,p.body,p.hp,p.food,p.water,p.energy,
  p.light,p.mark,p.notes,p.knowledge,p.morale,p.cleanliness,p.fever,p.support,p.marketCredit,p.ammo,p.inserted,p.heatUntil])
}
function exercise(d:ReturnType<typeof definition>){
 const a=d.action
 // A physical repair part is a component of the real timed Craft action,
 // not a generic direct click on the item. Exercise its proper prerequisite.
 if(d.id==='camp_16'){
  const {w}=outdoorCampFixture(['me','peer']),s=w.store!,p=w.players.me,kit=grant(w,'me',d.id)
  const before=state(w),request:Request={type:'UseItem',v:1,option:'base-main',itemId:kit.id,itemRev:kit.rev,from:ref(bin(s,kit.parent)!),commandId:'one',inputSeq:1}
  const error=beginInventory(w,'me',request);if(error)return error.message
  if(!p.packing)return 'Нет действия'
  w.t=p.packing.until;const receipt=advanceInventory(w,'me',false)
  if(receipt?.code!=='OK')return receipt?.message??'Нет подтверждения'
  assert.ok(s.baseClaims?.[kit.id]?.camp);verify(s);return before===state(w)?'Нет эффекта':''
 }
 if(d.id==='cartpart_01'){
  const {world:w,s,p,cart,fasteners}=cartFixture(['me','peer'])
  const wheel=grant(w,'me',d.id);wheel.durability=82;touch(s,wheel);refresh(w,'me')
  const before=state(w),request:Request={type:'Craft',v:1,option:'cartRepair',itemId:cart.id,itemRev:cart.rev,from:ref(bin(s,cart.parent)!),commandId:'one',inputSeq:1}
  const error=beginInventory(w,'me',request);if(error)return error.message
  if(!p.packing)return 'Нет действия'
  w.t=p.packing.until;const receipt=advanceInventory(w,'me',false)
  if(receipt?.code!=='OK')return receipt?.message??'Нет подтверждения'
  assert.equal(cart.durability,82);assert.equal(s.items[wheel.id],undefined);assert.equal(s.items[fasteners.id],undefined);verify(s)
  return before===state(w)?'Нет эффекта':''
 }
 if(rearGlassDefs.some(k=>k===d.id)){
  const {world:w}=roadRearGlassFixture(['me','peer']),s=w.store!,p=w.players.me,car=w.roadVehicles!.find(v=>roadRearGlassSlots(v.kind).some(slot=>roadRearGlassDef(v.kind,slot)===d.id))!,slot=roadRearGlassSlots(car.kind).find(slot=>roadRearGlassDef(car.kind,slot)===d.id)!
  assert.ok(rearGlassApproach(w,'me',car,slot));damageRoadRearGlass(w,car,slot,100)
  for(const k of ['tools_02','tools_04'])grant(w,'me',k);const donor=issue(s,personal(s,'me','hands'),d.id);refresh(w,'me')
  const option=roadRearGlassServiceView(w,'me')!.option,before=state(w),request:Request={type:'UseItem',commandId:'one',v:1,inputSeq:1,from:ref(bin(s,donor.parent)!),itemId:donor.id,itemRev:donor.rev,option}
  const error=beginInventory(w,'me',request);if(error)return error.message
  if(!p.packing)return 'Нет действия';w.t=p.packing.until;const receipt=advanceInventory(w,'me',false)
  if(receipt?.code!=='OK')return receipt?.message??'Нет подтверждения';assert.equal(roadRearGlassPart(s,car,slot)!.id,donor.id);verify(s);return before===state(w)?'Нет эффекта':''
 }
 if(frontGlassDefs.some(k=>k===d.id)){
  const {world:w}=roadFrontGlassFixture(['me','peer']),s=w.store!,p=w.players.me,car=w.roadVehicles!.find(v=>roadFrontGlassDef(v.kind)===d.id)!
  assert.ok(frontGlassApproach(w,'me',car));damageRoadFrontGlass(w,car,100)
  const donor=issue(s,personal(s,'me','hands'),d.id);for(const k of ['tools_02','tools_04'])grant(w,'me',k);refresh(w,'me')
  const option=roadFrontGlassServiceView(w,'me')!.option,before=state(w),request:Request={type:'UseItem',commandId:'one',v:1,inputSeq:1,from:ref(bin(s,donor.parent)!),itemId:donor.id,itemRev:donor.rev,option}
  const error=beginInventory(w,'me',request);if(error)return error.message
  if(!p.packing)return 'Нет действия';w.t=p.packing.until;const receipt=advanceInventory(w,'me',false)
  if(receipt?.code!=='OK')return receipt?.message??'Нет подтверждения';assert.equal(roadFrontGlassPart(s,car)!.id,donor.id);verify(s);return before===state(w)?'Нет эффекта':''
 }
 const w=a==='fish'?district(island.map.header.id,island):district('training',scene)
 const p=w.players.me=spawnHero(w,'mechanic')
 w.mobs=[]
 p.bag={}
 const s=initialize(w),root=personal(s,'me','overflow')
 const make=(key:string)=>issue(s,root,key)
 const v=make(fuelTypes.includes(d.id)?d.id==='garage_08'?'garage_07':'camp_07':d.id)
 let other:Thing|undefined,option:string|undefined
 Object.assign(p,{food:45,water:45,hp:65,energy:65,fever:36,cleanliness:45,heatUntil:3000})
 Object.assign(p.body[6],{trauma:40,pain:40,loss:a==='wipe'||a==='patch'?.03:.18,wound:'Разрез'})
 const at=(i:number)=>{p.x=w.sites[i].x;p.y=w.sites[i].y}
 const atGenerator=()=>{const base=w.sites[0].outside!;for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const q={x:base.x+x,y:base.y+y,level:0};if(!clear(w,q)||planAt(scene,q)||waterAt(scene,q))continue;const place=generatorPlacement(w,q);if(place&&distance(q,place)<=1.4){Object.assign(p,q);return}}assert.fail('actual outdoor generator placement')}
 // Physical storage now requires genuinely clear ground or a free room wall.
 if(d.id==='camp_01'){Object.assign(p,{x:900,y:908,level:0});assert.ok(tentPlacement(w,'me'))}
 if(d.id==='camp_14'||d.id==='home_02'){
  Object.assign(p,{x:900,y:908,level:0})
  other=make('camp_02');refresh(w,'me');assert.equal(deployBed(w,'me',other),'')
  option='bed-add'
 }
 if(d.id==='home_05'||d.id==='home_06'){Object.assign(p,{x:894,y:918.5,level:0});if(d.id==='home_06')make('tools_02')}
 if(a==='cook')make('kitchen_01')
 if(['season','cookTool','bake'].includes(a))other=make(a==='bake'?'pantry_05':'fresh_02')
 if(['brew','mix','filter','boil'].includes(a)){
  if(d.id==='camp_09'){other=make('camp_08');other.filterMl=500}
  else {other=make('drink_01');if(['filter','boil'].includes(a))other.fluid!.quality=20}
 }
 if(a==='opener')other=make('cans_01')
 if(a==='fill'){
  Object.assign(p,sink.stand)
  if(d.id==='garage_07'){at(1);v.fluid=fluid('garage_08',1000)}
 }
 if(['deliver','cool'].includes(a))other=make('clinic_05')
 if(['mend','repair','dismantle','wipeTool','dry','wash'].includes(a)){
  other=make('wear_05')
  Object.assign(other,{wet:50,dirt:40,durability:60})
  if(a==='wash')make('drink_01') // washing now spends real water
 }
 if(['brace','fasten'].includes(a))Object.assign(p,{x:900,y:912})
 if(['curtain','glaze'].includes(a)){
  Object.assign(p,{x:890.35,y:(windowPiece.a.y+windowPiece.b.y)/2})
  if(a==='glaze')w.geo!.changes[windowPiece.id]={broken:true}
 }
 if(['connect','wire'].includes(a)){
  at(0)
  if(a==='wire'){w.power=true;w.charge=100}
  if(d.id==='power_15')atGenerator()
 }
 if(['install','service','boost','tow','refuel'].includes(a)){
  at(1)
  if(a==='install'){
   make('tools_04')
   if(d.id==='auto_20'){make('tools_02');Object.assign(p,{x:w.sites[1].x+.65,y:w.sites[1].y+1.45,level:w.sites[1].level??0})}
   if(d.id==='auto_11')make('garage_01')
   if(d.tag==='auto'&&d.number>=14&&d.number<=16){make('garage_01');s.van.tyre=(['S','M','L'] as const)[d.number-14];for(const key of Object.values(s.van.wheels??{}))s.items[key].definitionId=d.id}
  }
  if(d.id==='garage_06'){make('garage_01');make('tools_04');if(s.van.wheels)s.items[s.van.wheels.fl].durability=40}
  if(a==='refuel'){
   v.fluid=fluid(d.id,1000)
   if(d.id==='garage_09'){atGenerator();const generator=make('power_15');assert.equal(installGenerator(w,'me',generator),'')}
  }
 }
 if(['sow','fertilize','irrigate','till'].includes(a)){
  Object.assign(p,{x:900,y:908})
  if(a!=='till')s.plots=[{x:p.x,y:p.y,water:0,nutrients:50,stage:0,last:0}]
  // The valid-condition catalog test must satisfy the now-functional
  // seedling skill gate. Novice rejection is separately tested in garden-district.
  if(d.id==='farm_12')p.skills.farming.level=3
  if(a==='irrigate')v.fluid=fluid('drink_01',1000)
 }
 if(a==='fish'){
  p.x=1024;p.y=1024
  while(!waterAt(island,p,2)&&p.x<2048)p.x++
  for(const key of ['farm_13','farm_14','farm_15','farm_16'])if(key!==d.id)make(key)
 }
 if(a==='supplyCharge'){
  const receiver=[...catalog.values()].find(x=>x.accepts?.includes(d.id))!
  other=make(receiver.id)
 }
 if(a==='light'||a==='transmit'){
  for(let i=0;i<(d.detail?.batterySlots??1)&&d.accepts;i++)issue(s,v,d.accepts[0])
  if(d.accepts)v.charge=100
 }
 if(a==='unlock'){
  if(d.id==='pocket_02'){const van=w.sites[1];van.yaw=0;Object.assign(p,{x:van.x+.65,y:van.y+1.45,level:van.level??0});v.keyOwner='van';s.van.locked=true;s.van.lockGeneration=1}
  else{Object.assign(p,cabinet.stand);v.keyOwner=cabinet.key}
 }
 if(a==='barter'){
  at(2);option=String(quote(s,v).value)
 }
 if(a==='chamber'||a==='load'){
  const n=guns.findIndex(row=>row.round===d.id||row.mag===d.id)
  const info=guns[n]
  p.gunId=make('ranged_'+String(n+1).padStart(2,'0')).id
  if(a==='load'){
   make(info.round)
   if(d.id==='ammo_11'){refresh(w,'me');assert.equal(fillMagazine(w,'me',v),'')}
  }
  else if(info.mag)make(info.mag)
 }
 refresh(w,'me')
 const request:Request={type:'UseItem',commandId:'one',v:1,inputSeq:1,from:ref(root),itemId:v.id,
  option,other:other?ref(other):undefined}
 const before=state(w)
 const error=beginInventory(w,'me',request)
 if(error)return error.message
 if(!p.packing)return 'Нет действия'
 w.t=p.packing.until
 const receipt=advanceInventory(w,'me',false)
 if(receipt?.code!=='OK')return receipt?.message??'Нет подтверждения'
 if(before===state(w))return 'Нет эффекта'
 verify(s)
 return ''
}
test('Все определения каталога · предписанное действие с допустимыми условиями меняет состояние через серверную очередь',()=>{
 const bad:string[]=[]
 const used=new Set<string>()
 for(const d of catalog.values()){
  assert.ok(verbs[d.action],d.id)
  try{
   const error=exercise(d)
   if(error)bad.push(d.id+' · '+d.action+' · '+error)
   else used.add(d.action)
  }catch(error){bad.push(d.id+' · '+String(error))}
 }
 console.log('Действия ·',used.size,'видов,',catalog.size-bad.length,'позиций')
 assert.deepEqual(bad,[])
})
