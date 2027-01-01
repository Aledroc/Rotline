import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {naturalFleet,distance} from '../tests/road-density-fixture.ts'
import {makeFleetStress} from '../tests/fleet-stress-fixture.ts'
import {roadVehicleLabel,roadKinds} from '../worldgen/road-vehicle-state.ts'
import {weatherAt} from '../survival/weather.ts'
import {playtest} from './playtest.mjs'
// Same real OSM stress fixture as the socket ladder. Four actual profiles:
// two independent drivers and two survivors on foot; ten parked distinct
// vehicles, 120 live infected, a true deterministic storm and two fire spots.
const ids=Array.from({length:4},()=>randomUUID()),fixture=makeFleetStress(naturalFleet(),ids,true,true),{world:w,slots,footIds}=fixture,drivers=slots.filter(s=>s.id)
assert.equal(drivers.length,2);assert.equal(footIds.length,2);assert.deepEqual(w.roadVehicles.map(v=>v.kind),roadKinds)
const shape=(state,slot)=>slot.vehicle==='van'?{...state.sites[1],driver:state.driver,fuelMl:state.vehicleStatus?.fuelMl}:state.roadVehicles.find(v=>v.id===slot.vehicle)
const pct=(list,p)=>{const a=[...list].sort((a,b)=>a-b);return a.length?Math.round(a[Math.max(0,Math.ceil(a.length*p)-1)]*100)/100:null}
await playtest({world:w,port:5366,production:true},async({open,read})=>{
 const browsers=await Promise.all(ids.map((id,i)=>open('fleet-stress-'+i,id))),foot=browsers[2],other=browsers[3]
 await foot.page.bringToFront();await foot.wait((_,state)=>state.mobs.length===120&&state.roadVehicles.length===11&&state.fires?.length===2,'all 120 actual live infected, eleven road bodies+van, two visible active fires');const startWeather=weatherAt(foot.world.t,foot.world.region,foot.world.geo.seed,foot.world.geo.climateProfile,foot.world.geo.calendarStart);assert.ok(startWeather.rain>=.65)
 const starts=drivers.map(o=>shape(foot.world,o)),parked=w.roadVehicles.filter(v=>!drivers.some(d=>d.vehicle===v.id)).map(v=>({id:v.id,x:v.x,y:v.y,fuelMl:v.fuelMl}));assert.equal(parked.length,10)
 for(const [i,slot] of drivers.entries()){
  const p=browsers[i];await p.page.bringToFront();const label=slot.vehicle==='van'?'Сесть за руль':'Сесть за руль · '+roadVehicleLabel(w.roadVehicles.find(v=>v.id===slot.vehicle)).toLocaleLowerCase('ru');await p.page.locator('#use').filter({hasText:label}).waitFor();await p.page.keyboard.press('e');await p.wait((_,state)=>shape(state,slot).driver===slot.id,'actual native E '+slot.vehicle)
 }
 await foot.page.bringToFront();await foot.page.evaluate(()=>{performance.clearMeasures('rotline.draw');performance.clearMeasures('rotline.snapshot');performance.clearMeasures('rotline.visual');performance.clearMarks('rotline.infectedTiles')})
 assert.ok(foot.me.hp>0&&!foot.me.vital.deceased,'real alive starting viewpoint');const begun=foot.world.t,mobStart=new Map(foot.world.mobs.map(m=>[m.uid,{x:m.x,y:m.y}]))
 await Promise.all(drivers.map((slot,i)=>browsers[i].page.keyboard.down(slot.input.key)))
 await foot.wait((_,state)=>drivers.every((slot,i)=>{const v=shape(state,slot);return v.driver===slot.id&&distance(v,starts[i])>.6&&Math.abs(v.speed??0)>.4}),'two independently moving actual physical vehicles',14000)
 for(const [i,slot] of drivers.entries()){await browsers[i].shot('fleet-stress-driver-'+slot.vehicle.replaceAll('/','-'))}
 await Promise.all(drivers.map((slot,i)=>browsers[i].page.keyboard.up(slot.input.key)))
 await foot.page.bringToFront();await foot.wait((me,state)=>state.t>=begun+70,'actual stress render sampling 70 world ticks',14000)
 const sample=await foot.page.evaluate(()=>{const a=performance.getEntriesByName('rotline.draw').map(m=>({ms:m.duration,at:m.startTime}));return {draw:a.map(v=>v.ms),gaps:a.slice(1).map((v,i)=>v.at-a[i].at),visible:performance.getEntriesByName('rotline.infectedTiles').map(m=>m.detail.drawn),heapMiB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null}})
 const state=foot.world,rain=weatherAt(state.t,state.region,state.geo.seed,state.geo.climateProfile,state.geo.calendarStart).rain,moved=state.mobs.filter(m=>mobStart.has(m.uid)&&distance(m,mobStart.get(m.uid))>.12).length
 assert.ok(sample.draw.length>15,'actual game rendering samples');assert.ok(rain>=.65);assert.ok(state.mobs.length>=100,'real infected still present, any actual casualties recorded');assert.ok(moved>30,'real infected moving, not static render');// Any real injury/down state during the sample is evidence, not an invulnerability flag.
 
 await foot.shot('fleet-stress-rain-infected-fires');await other.page.bringToFront();await other.shot('fleet-stress-second-survivor')
 for(const v of parked){const actual=state.roadVehicles.find(q=>q.id===v.id);assert.equal(actual.x,v.x);assert.equal(actual.y,v.y);assert.equal(actual.fuelMl,v.fuelMl);assert.ok(!actual.driver)}
 const initialFuel=slot=>slot.vehicle==='van'?w.store.van.fuel:w.roadVehicles.find(v=>v.id===slot.vehicle).fuelMl,savedFuel=(save,slot)=>slot.vehicle==='van'?save.store.van.fuel:save.roadVehicles.find(v=>v.id===slot.vehicle).fuelMl
 await foot.wait(()=>{const saved=read();return drivers.every(slot=>savedFuel(saved,slot)<initialFuel(slot))},'exact durable fuel consumption (van public fuel is rounded)');const saved=read()
 const summary={profiles:4,types:['van',...state.roadVehicles.map(v=>v.kind)],driverCount:drivers.length,parked:parked.length,mobsAtStart:mobStart.size,mobsAtEnd:state.mobs.length,moved,actualRain:rain,visibleFires:state.fires?.length??0,playerHp:foot.me.hp,playerDown:!!foot.me.vital.down,playerDead:!!foot.me.vital.deceased,frameCount:sample.draw.length,maxDrawn:Math.max(0,...sample.visible),renderMs:{p50:pct(sample.draw,.5),p95:pct(sample.draw,.95),p99:pct(sample.draw,.99),max:pct(sample.draw,1)},frameGapMs:{p95:pct(sample.gaps,.95),p99:pct(sample.gaps,.99),max:pct(sample.gaps,1)},heapMiB:sample.heapMiB,vehicles:drivers.map((slot,i)=>({id:slot.vehicle,moved:Math.round(distance(shape(state,slot),starts[i])*100)/100,fuelStart:initialFuel(slot),fuelEnd:savedFuel(saved,slot),publicFuelEnd:shape(state,slot).fuelMl}))}
 console.log('ROTLINE_FLEET_BROWSER '+JSON.stringify(summary));assert.ok(summary.vehicles.every(v=>v.fuelEnd<v.fuelStart))
})
