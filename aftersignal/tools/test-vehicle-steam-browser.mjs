import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {verify} from '../inventory/ledger.ts'
import {roadElectricalFixture} from '../tests/road-electrical-fixture.ts'
import {roadRadiator} from '../worldgen/road-cooling.ts'
import {roadCabService} from '../inventory/road-electrical-service.ts'
import {vehicleCoolingVent} from '../worldgen/vehicle-art.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'

// Real bundled OSM, actual existing physical sedan and cab-over service
// route. A warmed, owned prior save has genuine finite leaking radiators.
// Real E boarding, driving, heating, stall, exit/cooldown are unchanged.
const ids=[randomUUID(),randomUUID()],{world,first:f,second:g}=roadElectricalFixture(ids),s=world.store,aCar=f.v,bCar=g.v
assert.equal(aCar.kind,'sedan');assert(roadCabService(bCar))
Object.assign(world.players[ids[0]],f.path.at(-1),{track:undefined})
Object.assign(world.players[ids[1]],g.path.at(-1),{track:undefined})
const oldA=roadRadiator(s,aCar),oldB=roadRadiator(s,bCar)
oldA.durability=5;oldB.durability=10
Object.assign(s.roadCooling[aCar.id],{coolant:650,temp:100});Object.assign(s.roadCooling[bCar.id],{coolant:950,temp:100})
const initial={a:structuredClone(s.roadCooling[aCar.id]),b:structuredClone(s.roadCooling[bCar.id])}
assert(verify(s))
const car=(w,v)=>w.roadVehicles.find(o=>o.id===v.id)
const hot=v=>v.cooling?.tempC>=105&&v.cooling.coolantLeak
await playtest({world,port:5487,production:true},async({open,read})=>{
 const a=await open('steam-sedan',ids[0]),b=await open('steam-cab',ids[1])
 await a.wait((_,w)=>car(w,aCar).cooling?.coolantLeak&&car(w,bCar).cooling?.coolantLeak,'two real existing leaking radiators')
 const cases=[[a,aCar,f],[b,bCar,g]],moved=[]
 for(const [x,v,fixture] of cases){
  await x.page.bringToFront();await x.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor()
  await x.page.keyboard.press('e');await x.wait((_,w)=>car(w,v).driver===x.id,'actual driver '+v.kind)
  const before={...car(x.world,v)}
  await x.page.keyboard.down(fixture.input.key)
  try{await x.wait((_,w)=>distance(car(w,v),before)>.45,'real drive before heating '+v.kind,6000)}finally{await x.page.keyboard.up(fixture.input.key)}
  moved.push(distance(car(x.world,v),before))
 }
 const hotMarks=[],hotTemps=[]
 for(const [x,v] of cases){
  const page=x.page;await page.bringToFront()
  await page.mouse.move(900,400);for(let n=0;n<4;n++)await page.mouse.wheel(0,-100)
  await page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===29&&e.detail.settled))
  // True cab-side hatch visibility; choose the camera whose native
  // quantized model shows the existing driver's service side most directly.
  if(roadCabService(v)){
   const yaw=car(x.world,v).yaw,options=[0,1,2,3].map(angle=>({angle,...vehicleCoolingVent(v.kind,yaw,angle,false)})).filter(o=>o.visible)
   assert(options.length)
   const camera=options.sort((a,b)=>{const a0=a.view*Math.PI/16,b0=b.view*Math.PI/16;return (Math.sin(a0)+Math.cos(a0))-(Math.sin(b0)+Math.cos(b0))})[0].angle
   for(let n=0;n<camera;n++)await page.keyboard.press('x')
  }
  await x.wait((_,w)=>hot(car(w,v)),'actual hot coolant leak '+v.kind,24000)
  const now=car(x.world,v);assert(now.cooling.coolantLeak&&now.cooling.tempC>=105);hotTemps.push(now.cooling.tempC)
  await page.evaluate(()=>performance.clearMarks('rotline.coolingSteam'))
  await page.waitForFunction(id=>performance.getEntriesByName('rotline.coolingSteam').some(e=>e.detail.id===id&&e.detail.count>0&&!e.detail.bodyHidden),v.id,{timeout:3500})
  const mark=await page.evaluate(id=>performance.getEntriesByName('rotline.coolingSteam').filter(e=>e.detail.id===id).at(-1)?.detail,v.id)
  assert(mark.count<=4&&mark.amount>0);hotMarks.push(mark)
  await x.shot('actual-steam-'+v.kind+'-hot')
  const other=x===a?b:a;await other.wait((_,w)=>car(w,v).cooling?.coolantLeak&&car(w,v).cooling.tempC>=105,'other peer sees actual same hot leak '+v.kind,4000)
 }
 await a.wait((_,w)=>car(w,aCar).heatLocked&&car(w,bCar).heatLocked,'two actual overheat stall latches',24000)
 for(const [x,v] of cases){
  await x.page.bringToFront();await x.page.keyboard.press('e');await x.wait((_,w)=>!car(w,v).driver,'actual driver exits after stall')
 }
 await a.wait((_,w)=>[aCar,bCar].every(v=>car(w,v).cooling?.tempC<105&&!car(w,v).heatLocked),'actual parked cooldown and unlock',30000)
 await b.wait((_,w)=>[aCar,bCar].every(v=>car(w,v).cooling?.tempC<105&&!car(w,v).heatLocked),'peer sees real cooldown')
 for(const [x,v] of cases){
  await x.page.bringToFront();await x.page.evaluate(()=>{performance.clearMarks('rotline.coolingSteam');performance.clearMeasures('rotline.draw')})
  await x.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=3)
  assert.equal(await x.page.evaluate(id=>performance.getEntriesByName('rotline.coolingSteam').filter(e=>e.detail.id===id).length,v.id),0,'genuine cooling removes steam, damaged radiator still physically exists')
  await x.shot('actual-steam-'+v.kind+'-cool')
 }
 const saved=read().store,aa=saved.roadCooling[aCar.id],bb=saved.roadCooling[bCar.id]
 assert(aa.part===oldA.id&&bb.part===oldB.id&&aa.coolant>0&&bb.coolant>0&&aa.coolant<initial.a.coolant&&bb.coolant<initial.b.coolant&&verify(saved))
 console.log('ROTLINE_ACTUAL_ENGINE_STEAM '+JSON.stringify({region:world.region,types:[aCar.kind,bCar.kind],actualMotion:moved,hotTemps,hotMarks,cooled:[car(a.world,aCar).cooling?.tempC,car(a.world,bCar).cooling?.tempC],coolant:[[initial.a.coolant,aa.coolant],[initial.b.coolant,bb.coolant]],sameRadiators:true,peer:true,actualStalls:true,coolEffectGone:true}))
})
