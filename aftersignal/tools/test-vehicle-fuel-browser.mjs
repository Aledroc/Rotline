import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {gripFixture,gripKeys} from '../tests/vehicle-grip-fixture.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {roadElectricalPoint,roadElectricalReach} from '../inventory/road-electrical-service.ts'
import {nearRoadVehicle} from '../worldgen/road-control.ts'
import {clear} from '../sim.ts'
import {traversable} from '../worldgen/scene.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
// One actual legal native road, two distinct saved profiles, no server
// mutations after launch. A small real trip is not the 8km GDD example.
const ids=[randomUUID(),randomUUID()],f=gripFixture(ids,false,112,'hatchback'),{world,v,scene,key}=f,[driver,observer]=ids,car=w=>w.roadVehicles.find(a=>a.id===v.id)
const point=roadElectricalPoint(v),p=world.players[observer];Object.assign(p,point)
assert.ok(clear(world,p)&&roadElectricalReach(world,observer,v)&&nearRoadVehicle(world,observer)===v)
const axis={x:Math.cos(v.yaw),y:Math.sin(v.yaw)},path=gripKeys.filter(k=>Math.abs((k.x*axis.x+k.y*axis.y)/Math.hypot(k.x,k.y))<.32).map(k=>({key:k,target:{...point,x:point.x+k.x/Math.hypot(k.x,k.y)*3.2,y:point.y+k.y/Math.hypot(k.x,k.y)*3.2}})).find(o=>clear(world,o.target)&&traversable(scene,world,point,o.target,'walk'));assert.ok(path,'actual peer can physically step aside from the hood')
async function roadAction(a,action,open=true){
 if(open)await a.page.keyboard.press('v')
 const menu=a.page.locator('#quickWheel'),direct=menu.locator('[data-quick="'+action+'"][aria-disabled="false"]'),other=menu.locator('[data-quick="road-wheel-other"][aria-disabled="false"]')
 await direct.or(other).first().waitFor();if(!await direct.count()&&await other.count())await other.click();await direct.waitFor();return direct
}
await playtest({world,port:5505,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 let d=await open('fuel-driver',driver),a=await open('fuel-observer',observer)
 await a.wait((_,w)=>w.players[driver]?.online&&car(w).fuelMl===12000&&!car(w).driver,'actual parked hatchback and two profiles')
 await a.page.bringToFront();await (await roadAction(a,'road-panel')).click();await a.wait((_,w)=>car(w).serviceOpen,'actual parked native hood opens')
 await (await roadAction(a,'road-workshop')).click();const panel=a.page.locator('#roadWorkshop');await panel.locator('[data-part="fuel"]').click();await panel.locator('.vehicle-info').filter({hasText:'0,7 л за игровой час'}).waitFor();assert.match(await panel.locator('.vehicle-info').textContent(),/Норма 6 л\/100 км/);await a.shot('actual-fuel-service-native')
 await a.page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});await (await roadAction(a,'road-panel')).click();await a.wait((_,w)=>!car(w).serviceOpen,'actual hood closed before driver entry')
 for(const k of path.key.keys)await a.page.keyboard.down(k);try{await a.wait(p=>Math.abs((p.x-v.x)*axis.y-(p.y-v.y)*axis.x)>2.35,'actual observer steps clear of the driving lane')}finally{for(const k of path.key.keys.slice().reverse())await a.page.keyboard.up(k)}
 await d.page.bringToFront();await d.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await d.page.keyboard.press('e');await d.wait((_,w)=>car(w).driver===driver&&car(w).speed===0,'actual native engine starts')
 const start={...car(d.world)},fuel0=start.fuelMl
 for(const k of key.keys)await d.page.keyboard.down(k);try{await d.wait((_,w)=>distance(car(w),start)>20&&car(w).speed>5,'actual native paved travel',12000);await d.shot('actual-fuel-real-drive')}finally{for(const k of key.keys.slice().reverse())await d.page.keyboard.up(k)}
 await d.page.keyboard.down('Space');try{await d.wait((_,w)=>car(w).speed===0&&distance(car(w),start)>20,'actual brake stops vehicle')}finally{await d.page.keyboard.up('Space')}
 await a.wait((_,w)=>car(w).speed===0&&distance(car(w),start)>20,'actual second profile sees same stopped car')
 const at={...car(d.world)},t0=d.world.t,f1=at.fuelMl;assert.ok(f1<=fuel0)
 await d.shot('actual-fuel-running-parked')
 await d.wait((_,w)=>w.t>=t0+120&&car(w).speed===0,'actual 120+ native stationary running ticks',12000)
 const t1=d.world.t,end={...car(d.world)},fuelSpent=f1-end.fuelMl,expect=(t1-t0)*700/3000
 assert.ok(distance(at,end)<.001);assert.ok(Math.abs(fuelSpent-expect)<=1.00001,`actual stationary public integer ml ${fuelSpent} v ${expect}`)
 await a.wait((_,w)=>w.t>=t1&&Math.abs(car(w).fuelMl-end.fuelMl)<=2,'actual peer sees same finite consumption')
 await d.page.keyboard.press('v');await d.page.locator('#quickWheel').waitFor();await d.shot('actual-fuel-after-idle-menu');await d.page.keyboard.press('Escape')
 await d.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await d.page.keyboard.press('e');await d.wait((_,w)=>!car(w).driver,'actual native driver exit and engine off')
 const offTick=d.world.t,off=car(d.world).fuelMl;await d.wait((_,w)=>w.t>=offTick+40,'actual 40 stopped engine-off ticks');assert.equal(car(d.world).fuelMl,off)
 await a.wait((_,w)=>w.t>=offTick+40&&car(w).fuelMl===off&&!car(w).driver,'peer same empty-driver tank')
 const durable=read(),sv=car(durable);assert.equal(sv.fuelMl,off);const rem=sv.fuelRemainder??0;assert.ok(verify(durable.store));await d.shot('actual-fuel-engine-off')
 await Promise.all([a,d].map(x=>x.page.goto('about:blank')));await restart();d=await open('fuel-driver-restored',driver);a=await open('fuel-observer-restored',observer)
 await d.wait((_,w)=>w.players[observer]?.online&&car(w).fuelMl===off&&!car(w).driver,'real restarted exact tank and same physical vehicle');const restored=read();assert.equal(car(restored).fuelRemainder??0,rem);assert.ok(distance(car(restored),end)<.001);assert.ok(verify(restored.store));await d.shot('actual-fuel-restarted')
 console.log('ROTLINE_ACTUAL_GDD_FUEL '+JSON.stringify({vehicle:v.id,road:f.road,profiles:2,shortRealDisplacement:distance(start,end),travelAndAnyIdlePublicMl:fuel0-f1,stationaryTicks:t1-t0,stationaryExpectedMl:expect,stationaryPublicMl:fuelSpent,stationaryExactPose:true,engineOff40TicksNoFuel:true,restartedWholeMl:off,restartedFractionMl:rem,peer:true,actualWorkshop:true}))
})
