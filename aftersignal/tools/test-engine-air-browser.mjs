import {roadElectricalPoint} from '../inventory/road-electrical-service.ts'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {roadElectricalFixture} from '../tests/road-electrical-fixture.ts'
import {vanHeadlightFixture} from '../tests/van-headlight-fixture.ts'
import {roadFan} from '../worldgen/road-cooling.ts'
import {roadElectricalPart} from '../worldgen/road-electrical.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {vanAirPart} from '../worldgen/engine-air.ts'
import {grant,owned,refresh} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
const dirs=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},{keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
async function steer(v,target,near=.16){await v.page.bringToFront();const kb=v.page.keyboard;await kb.down('c');try{for(let i=0;i<80;i++){
 const x=target.x-v.me.x,y=target.y-v.me.y,d=Math.hypot(x,y);if(d<near)return;const dot=q=>(q.x*x+q.y*y)/Math.hypot(q.x,q.y),n=dirs.reduce((a,b)=>dot(a)>dot(b)?a:b)
 for(const a of n.keys)await kb.down(a);await v.page.waitForTimeout(d>.6?130:65);for(const a of n.keys.slice().reverse())await kb.up(a);await v.page.waitForTimeout(70)
 }assert.fail('native real service/driver route unreachable '+JSON.stringify({target,p:[v.me.x,v.me.y]}))}finally{await kb.up('c')}}
async function click(x,key){await x.page.bringToFront();await x.page.keyboard.press('v');const button=x.page.locator('#quickWheel [data-quick="'+key+'"][aria-disabled="false"]');await button.waitFor();await button.click()}
async function shot(x,name){await x.page.bringToFront();await x.page.waitForTimeout(200);await x.shot(name)}
const state=(w,id)=>w.roadVehicles.find(v=>v.id===id),ids=[randomUUID(),randomUUID()],{world,first:f,second:g}=roadElectricalFixture(ids),s=world.store,aCar=f.v,bCar=g.v,fan=roadFan(s,aCar),filter=roadElectricalPart(s,bCar,'airFilter'),cool=s.roadCooling[aCar.id].coolant
fan.durability=0;filter.durability=20;s.roadCooling[aCar.id].temp=106
Object.assign(world.players[ids[0]],roadDoorPoint(aCar,0));Object.assign(world.players[ids[1]],roadDoorPoint(bCar,0))
const donors=ids.map((id,i)=>{if(!owned(s,id,'tools_04').length)grant(world,id,'tools_04');const p=grant(world,id,i?'auto_07':'auto_06');p.durability=i?91:94;refresh(world,id);return p});assert.ok(verify(s))
await playtest({world,port:5406,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('air-fan',ids[0]),b=await open('air-filter',ids[1])
 // Prevent the cold parked motor from reaching ambient before the real start.
 await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>state(w,aCar.id).driver===a.id,'actual broken fan starts with intact radiator/coolant')
 await b.page.bringToFront();await b.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await b.page.keyboard.press('e');await b.wait((_,w)=>state(w,bCar.id).driver===b.id&&state(w,bCar.id).electrical?.airWeak,'actual air filter weak but starts');const before=read().roadVehicles.find(v=>v.id===bCar.id);await b.page.keyboard.down(g.input.key);try{await b.wait((_,w)=>distance(state(w,bCar.id),before)>.6,'actual weak air filter moves, no fake start lock',10000);await shot(b,'actual-air-filter-weak-moving')}finally{await b.page.keyboard.up(g.input.key)}
 await b.wait((_,w)=>Math.abs(state(w,bCar.id).speed)<.05,'actual weak vehicle stopped');await b.page.keyboard.press('e');await b.wait((_,w)=>!state(w,bCar.id).driver,'weak vehicle driver exits')
 await a.wait((_,w)=>state(w,aCar.id).heatLocked&&state(w,aCar.id).cooling?.fanFault,'actual stationary broken fan overheat and stall',30000);await shot(a,'actual-fan-idle-stall');assert.equal(state(a.world,aCar.id).speed,0);assert.equal(read().store.roadCooling[aCar.id].coolant,cool)
 await a.page.keyboard.press('e');await a.wait((_,w)=>!state(w,aCar.id).driver,'actual driver exit after overheat');for(const point of f.path.slice(0,-1).reverse())await steer(a,point)
 await steer(b,roadElectricalPoint(state(b.world,bCar.id)))
 for(const [x,c,key,old,i] of [[a,f,'fan',fan,0],[b,g,'airFilter',filter,1]]){
  await click(x,'road-panel');await x.wait((_,w)=>state(w,c.v.id).serviceOpen,'actual shared panel open');if(i)await x.page.setViewportSize({width:800,height:600});await x.page.keyboard.press('v');const menu=x.page.locator('#quickWheel');await menu.locator('[data-quick="road-cooling-page"][aria-disabled="false"]').click();await menu.locator('[data-quick="road-'+key+'"]').waitFor();await menu.locator('[data-quick="road-'+key+'"]').hover();await shot(x,'actual-cooling-intake-v-'+key);await menu.locator('[data-quick="road-service-back"]').click();await menu.locator('[data-quick="road-workshop"][aria-disabled="false"]').click();const panel=x.page.locator('#roadWorkshop');await panel.locator('[data-part="'+key+'"]').click();await shot(x,'actual-air-workshop-'+key+'-fault')
  const count=x.receipts.length;const button=panel.locator('[data-road-action="road-'+key+'"]:not(:disabled)');await button.waitFor({timeout:30000});await button.click();await x.wait(()=>x.receipts.length>count&&(i?read().store.roadElectrical[c.v.id].airFilter:read().store.roadCooling[c.v.id].fan)===donors[i].id,'actual finite physical donor '+key,35000);assert.equal(x.receipts.at(-1).code,'OK');await panel.locator('[data-part="'+key+'"] .reading').filter({hasText:Math.floor(donors[i].durability)+'%'}).waitFor();await shot(x,'actual-air-workshop-'+key+'-repair');await x.page.keyboard.press('Escape');if(i)await x.page.setViewportSize({width:1280,height:720});assert.equal(read().store.roots[read().store.items[old.id].parent].kind,'ground')
 }
 await a.wait((_,w)=>!state(w,aCar.id).heatLocked&&!state(w,aCar.id).cooling?.fanFault&&!state(w,bCar.id).electrical?.airWeak,'both physical repaired effects removed')
 // Fan actual vehicle can restart. Filter vehicle moved some distance before
 // repair; after cab-side replacement its E context is actual current door.
 for(const point of f.path.slice(1))await steer(a,point)
 for(const [x,c] of [[a,f],[b,g]]){await x.page.bringToFront();await x.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await x.page.keyboard.press('e');await x.wait((_,w)=>state(w,c.v.id).driver===x.id&&!state(w,c.v.id).serviceOpen,'repaired actual engine starts')}
 await shot(a,'actual-fan-repaired-running');for(const [x,c] of [[a,f],[b,g]]){await x.page.bringToFront();await x.page.keyboard.press('e');await x.wait((_,w)=>!state(w,c.v.id).driver,'actual parked exit')}
 await a.wait(()=>read().roadVehicles.every(v=>!v.driver),'actual durable parked state');const saved=read().store,coolingIdentity=st=>Object.fromEntries(Object.entries(st.roadCooling).map(([id,{temp,...physical}])=>[id,physical])),exact=[coolingIdentity(saved),structuredClone(saved.roadElectrical)];assert.equal(saved.roadCooling[aCar.id].coolant,cool);assert.ok(verify(saved));await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const d=await open('air-restored',ids[0]);await d.wait((_,w)=>!state(w,aCar.id).cooling?.fanFault&&!state(w,bCar.id).electrical?.airWeak,'actual repaired restart');assert.deepEqual(coolingIdentity(read().store),exact[0]);assert.deepEqual(read().store.roadElectrical,exact[1]);console.log('ROTLINE_ROAD_AIR_ACTUAL '+JSON.stringify({models:[aCar.kind,bCar.kind],fanStationaryStall:true,filterStartsMoves:true,donors:[94,91],coolantUnchanged:true,restart:true}))
})
const vids=[randomUUID(),randomUUID()],{world:vworld,handle,corner,left}=vanHeadlightFixture(vids),vs=vworld.store,vfan=vanAirPart(vs,'fan'),vfilter=vanAirPart(vs,'airFilter');vfan.durability=8;vfilter.durability=19
if(!owned(vs,vids[0],'tools_04').length)grant(vworld,vids[0],'tools_04')
const vd=[grant(vworld,vids[0],'auto_06'),grant(vworld,vids[0],'auto_07')];vd[0].durability=94;vd[1].durability=91;refresh(vworld,vids[0]);assert.ok(verify(vs))
await playtest({world:vworld,port:5407,production:true,viewport:{width:800,height:600}},async({open,read,restart})=>{
 const a=await open('van-air-mechanic',vids[0]),q=await open('van-air-peer',vids[1]);await a.wait((_,w)=>w.vehicleStatus?.fanFault&&w.vehicleStatus?.airWeak,'actual original van real fan/filter faults');await steer(a,corner);await steer(a,left);await click(a,'hood');const panel=a.page.locator('#vanWorkshop');await panel.locator('[data-part="auto_06"]').waitFor();assert.equal(await panel.locator('[data-marker]').count(),25)
 for(const [key,d,old] of [['auto_06',vd[0],vfan],['auto_07',vd[1],vfilter]]){await panel.locator('[data-part="'+key+'"]').click();await shot(a,'actual-van-air-'+key+'-fault');const count=a.receipts.length;await panel.locator('[data-replacement="'+d.id+'"]:not(:disabled)').click();await a.wait(()=>a.receipts.length>count&&read().store.equipment[key]===d.id,'actual original van physical replacement '+key,35000);assert.equal(a.receipts.at(-1).code,'OK');await panel.locator('[data-part="'+key+'"] .reading').filter({hasText:d.durability+'%'}).waitFor();await shot(a,'actual-van-air-'+key+'-repair');assert.equal(read().store.roots[read().store.items[old.id].parent].kind,'ground')}
 await a.page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});await q.wait((_,w)=>!w.vehicleStatus?.fanFault&&!w.vehicleStatus?.airWeak,'peer sees real original van repair');await steer(a,corner);await steer(a,handle);await a.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>w.driver===a.id,'actual original van repaired starts');await a.page.keyboard.press('e');await a.wait((_,w)=>!w.driver,'actual parked exit');await a.wait(()=>!read().driver,'actual saved parked driver state');assert.ok(verify(read().store));const exact=structuredClone(read().store.equipment);await Promise.all([a.page.goto('about:blank'),q.page.goto('about:blank')]);await restart();const d=await open('van-air-restored',vids[0]);await d.wait((_,w)=>!w.vehicleStatus?.fanFault&&!w.vehicleStatus?.airWeak,'actual original van restored');assert.deepEqual(read().store.equipment,exact);console.log('ROTLINE_VAN_AIR_ACTUAL '+JSON.stringify({donors:[94,91],start:true,workshopNodes:25,restart:true}))
})
