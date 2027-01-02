import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {drivingSkillFixture} from '../tests/driving-skill-fixture.ts'
import {roughVehicleSurface} from '../worldgen/vehicle-suspension.ts'
import {verify} from '../inventory/ledger.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'

// Two isolated actual saves with the exact same native road car, cargo IDs,
// pose, weather, and legal route. Only that driver's test level differs.
const ids=[randomUUID(),randomUUID()],{world,scene,car,cargo,ratio,route,driver}=drivingSkillFixture(ids),initial=structuredClone(world)
const result=[],state=w=>w.roadVehicles.find(v=>v.id===car.id)
for(const skill of [6,7]){
 const prepared=structuredClone(initial);prepared.players[driver].skills.driving.level=skill
 await playtest({world:prepared,production:true,port:5482+(skill-6),viewport:{width:skill===7?800:1280,height:skill===7?600:720}},async({open,read,restart})=>{
  let a=await open('driver-skill-'+skill,driver)
  await a.wait((_,w)=>state(w).payloadPct===76,'actual loaded car')
  await a.page.keyboard.press('j');await a.page.locator('#skillList [data-key="driving"]').click()
  const badge=a.page.locator('#specialization .levelBadge strong'),perk=a.page.locator('#specialization .milestoneCard').filter({hasText:'На 75% меньше добавочного износа подвески от груза'})
  await perk.waitFor();assert.equal(await badge.innerText(),String(skill).padStart(2,'0'));assert.equal(await perk.evaluate(e=>e.classList.contains('met')),skill===7)
  await a.shot('actual-driving-level-'+skill);await a.page.keyboard.press('Escape')
  const board=a.page.locator('#use').filter({hasText:'Сесть за руль'});await board.waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>state(w).driver===a.id,'actual driver owns same loaded car')
  const origin={...state(a.world)},fuel=read().roadVehicles.find(v=>v.id===car.id).fuelMl
  const p=a.page.keyboard
  await p.down(route.key.key)
  try{
   await a.wait((_,w)=>distance(state(w),origin)>3&&Math.abs(state(w).speed)>.8,'actual real input along same mapped rough route',10000)
   await a.shot('actual-driving-loaded-'+skill)
  }finally{await p.up(route.key.key)}
  await p.down('Space')
  try{await a.wait((_,w)=>Math.abs(state(w).speed)<.02,'real driver brake stops',10000)}finally{await p.up('Space')}
  const terminal={...state(a.world)},metres=distance(origin,terminal)
  assert.ok(metres>3&&metres<15,'actual trip within same physical rough approach')
  for(let i=0;i<=Math.ceil(metres/.2);i++){const k=Math.min(1,i*.2/metres),q={...origin,x:origin.x+(terminal.x-origin.x)*k,y:origin.y+(terminal.y-origin.y)*k};assert.ok(roughVehicleSurface(scene,q),'real sampled course remains rough')}
  assert.ok(Math.abs(terminal.yaw-origin.yaw)<.03,'no artificial turning or teleport')
  await a.page.keyboard.press('e');await a.wait((_,w)=>!state(w).driver,'actual driver exits')
  await a.wait(()=>!read().roadVehicles.find(v=>v.id===car.id).driver&&read().store.roadShocks[car.id].wear===0,'actual park flush persists wear')
  const final=read(),r=final.store.roadShocks[car.id],part=final.store.items[r.mounted.fl],loss=100-part.durability,lossRate=loss/metres,expect=.005*(1+ratio*(skill===7?.25:1))*1.1
  assert.ok(Math.abs(lossRate-expect)<.00015,'physical observed wear per actual metre '+JSON.stringify({lossRate,expect,metres,loss}))
  assert.deepEqual(final.store.roots[cargo.root.id].contents,initial.store.roots[cargo.root.id].contents);assert.equal(r.mounted.fl,initial.store.roadShocks[car.id].mounted.fl);assert.ok(final.roadVehicles.find(v=>v.id===car.id).fuelMl<fuel&&verify(final.store))
  await a.shot('actual-driving-parked-'+skill)
  result.push({skill,car:car.id,part:part.id,ratio,metres,loss,lossRate,expected:expect,fuel:final.roadVehicles.find(v=>v.id===car.id).fuelMl,origin:{x:origin.x,y:origin.y},terminal:{x:terminal.x,y:terminal.y}})
  if(skill===7){
   await a.page.goto('about:blank');await restart();a=await open('driver-skilled-restored',driver)
   await a.wait((_,w)=>state(w).payloadPct===76&&!state(w).driver,'actual carried cargo and parked vehicle after restart')
   assert.equal(read().store.items[part.id].durability,part.durability);assert.deepEqual(read().store.roadShocks[car.id],r);assert.deepEqual(read().store.roots[cargo.root.id].contents,initial.store.roots[cargo.root.id].contents);await a.shot('actual-driving-restored')
  }
 })
}
assert.ok(result[1].lossRate<result[0].lossRate);assert.deepEqual(result[0].origin,result[1].origin)
console.log('ROTLINE_ACTUAL_DRIVING_SKILL '+JSON.stringify({results:result,actualSameLoadedStart:true,normalizedWear:true,expectedRatio:(1+ratio*.25)/(1+ratio),restart:true,profiles:3}))
