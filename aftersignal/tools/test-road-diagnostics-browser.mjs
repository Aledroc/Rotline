import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {roadElectricalFixture} from '../tests/road-electrical-fixture.ts'
import {spawnHero,clear} from '../sim.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {roadElectricalPart} from '../worldgen/road-electrical.ts'
import {roadRadiator,roadFan} from '../worldgen/road-cooling.ts'
import {roadElectricalPoint,roadElectricalReach} from '../inventory/road-electrical-service.ts'
import {roadBounds} from '../worldgen/road-vehicle-state.ts'
import {touch,verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],third=randomUUID(),{world,first:f,second:g}=roadElectricalFixture(ids),s=world.store,aCar=f.v,bCar=g.v
for(const [kind,d] of [['battery',90],['starter',9],['belt',8],['plugs',8],['pump',14],['airFilter',42]]){const p=roadElectricalPart(s,aCar,kind);p.durability=d;if(kind==='battery')p.charge=12;touch(s,p)}
roadElectricalPart(s,bCar,'battery').charge=67;roadElectricalPart(s,bCar,'starter').durability=37;roadRadiator(s,bCar).durability=23;roadFan(s,bCar).durability=19;s.roadCooling[bCar.id].coolant=2345
const meter=grant(world,ids[0],'tools_16');refresh(world,ids[0]);const before=meter.durability
world.players[third]=spawnHero(world,'mechanic',2);readyActor(world,third);const nose=roadElectricalPoint(aCar),side=roadBounds(aCar).halfWidth*.8;let reached=false
for(const sign of [-1,1]){Object.assign(world.players[third],{...nose,x:nose.x-Math.sin(aCar.yaw)*side*sign,y:nose.y+Math.cos(aCar.yaw)*side*sign,track:undefined});if(clear(world,world.players[third])&&roadElectricalReach(world,third,aCar)){reached=true;break}}
assert.ok(reached);assert.ok(verify(s));const state=(w,id)=>w.roadVehicles.find(v=>v.id===id)
async function pick(x,action){await x.page.bringToFront();await x.page.keyboard.press('v');const menu=x.page.locator('#quickWheel'),direct=menu.locator('[data-quick="'+action+'"][aria-disabled="false"]'),other=menu.locator('[data-quick="road-wheel-other"][aria-disabled="false"]');await direct.or(other).first().waitFor();if(!await direct.count()&&await other.count())await other.click();await direct.click()}
async function openPanel(x,car){await pick(x,'road-panel');await x.wait((_,w)=>state(w,car.id).serviceOpen,'actual shared panel open '+car.kind)}
async function inspect(x,car){await pick(x,'road-workshop');const p=x.page.locator('#roadWorkshop');await p.locator('[data-part="engine"]').waitFor();return p}
const button=(p,op)=>p.locator('[data-road-diagnosis="'+op+'"]')
async function start(x,op,p,ticks){const b=button(p,op);await b.scrollIntoViewIfNeeded();assert.ok(await b.isEnabled());await b.click();await x.wait(m=>m.job?.op===op,'actual diagnostic job '+op);assert.equal(x.me.job.until-x.me.job.start,ticks)}
async function completed(x,p,label){await x.wait(m=>!m.job,'actual timed diagnostic complete');await p.locator('.road-diagnostic-note').filter({hasText:label}).waitFor();return await p.locator('.road-diagnostic-note').innerText()}
await playtest({world,port:5425,production:true},async({open,read,restart})=>{
 const a=await open('diagnostic-sedan',ids[0]),b=await open('diagnostic-boxtruck',ids[1]),c=await open('diagnostic-peer',third)
 await openPanel(a,aCar);await openPanel(b,bCar);let pa=await inspect(a,aCar);await pa.locator('[data-part="starter"]').click();const base='road-diagnose-start',precise='road-diagnose-measure'
 assert.match(await pa.locator('[data-part="starter"]').innerText(),/9%/);await start(a,base,pa,60);await pa.locator('progress:visible').waitFor();await a.shot('actual-road-diagnostic-inspecting');const rough=await completed(a,pa,'Осмотр');assert.match(rough,/критический/);assert.doesNotMatch(rough,/Стартер: ресурс 9%/);assert.ok(!a.inventory.alerts.some(n=>n.includes('Причины:')));assert.equal(read().store.items[meter.id].durability,before);await a.shot('actual-road-diagnostic-range')
 await start(a,precise,pa,120);await a.page.keyboard.press('Escape');await pa.waitFor({state:'hidden'});await a.wait(p=>!p.job,'actual player cancels before 6s');assert.equal(read().store.items[meter.id].durability,before);assert.ok(!read().players[a.id].notes?.some(n=>n.startsWith('Замер ')))
 pa=await inspect(a,aCar);await pa.locator('[data-part="starter"]').click();await start(a,precise,pa,120);await pa.locator('progress:visible').waitFor();await a.shot('actual-road-diagnostic-meter-working')
 const exact=await completed(a,pa,'Замер');assert.match(exact,/АКБ: заряд 12%/);assert.match(exact,/Стартер: ресурс 9%/);assert.match(exact,/Свечи 8%/);assert.match(exact,/Насос 14%/);assert.match(exact,/Причины:.*АКБ разряжена.*Стартер.*Привод зарядки.*Нет зажигания.*Нет подачи топлива/);await a.wait(()=>read().store.items[meter.id].durability===before-.25,'durable actual meter resource');assert.equal(roadElectricalPart(read().store,aCar,'battery').charge,12);assert.equal(roadElectricalPart(read().store,aCar,'starter').durability,9);assert.ok(await pa.locator('[data-road-action="road-starter"]').count()>0);await pa.locator('.road-diagnostic-note').evaluate(n=>n.scrollTop=n.scrollHeight);await a.shot('actual-road-diagnostic-exact-causes')
 await b.page.setViewportSize({width:800,height:600});let pb=await inspect(b,bCar);await pb.locator('[data-part="starter"]').click();assert.ok(await button(pb,precise).isDisabled());assert.match(await pb.locator('.road-diagnose-actions').innerText(),/Нужен мультиметр/);await b.shot('actual-road-diagnostic-compact-missing-tool');await pb.locator('[data-part="radiator"]').click();await start(b,'road-diagnose-cooling',pb,60);const coolant=await completed(b,pb,'Осмотр');assert.match(coolant,/Следы течи/);assert.match(coolant,/Слабое охлаждение/);assert.ok(!b.inventory.alerts.includes(exact));assert.ok(await pb.evaluate(n=>n.scrollWidth<=n.clientWidth+1));await b.shot('actual-road-diagnostic-compact-cooling');await b.page.keyboard.press('Escape')
 // Actual second actor closes the first car panel mid-measure; old exact
 // result persists, no new meter cost or fake completion.
 await a.page.bringToFront();await pa.locator('[data-part="starter"]').click();await start(a,precise,pa,120);await pick(c,'road-panel');await c.wait((_,w)=>!state(w,aCar.id).serviceOpen,'actual adjacent peer closes exact service panel');await pa.waitFor({state:'hidden'});await a.wait(p=>!p.job,'actual stale diagnostic canceled');assert.equal(read().store.items[meter.id].durability,before-.25);assert.equal(read().players[a.id].notes.at(-1),exact)
 await openPanel(a,aCar);pa=await inspect(a,aCar);await pa.locator('[data-part="starter"]').click();await pa.locator('.road-diagnostic-note').filter({hasText:'Замер'}).waitFor();await a.page.keyboard.press('Escape');assert.ok(verify(read().store))
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank'),c.page.goto('about:blank')]);await restart();const re=await open('diagnostic-restored',ids[0]);const p=await inspect(re,aCar);await p.locator('[data-part="starter"]').click();await p.locator('.road-diagnostic-note').filter({hasText:'Замер'}).waitFor();assert.equal(await p.locator('.road-diagnostic-note').innerText(),exact);assert.equal(read().store.items[meter.id].durability,before-.25);assert.equal(roadElectricalPart(read().store,aCar,'battery').charge,12);assert.ok(verify(read().store));await re.shot('actual-road-diagnostic-restored')
 console.log('ROTLINE_ACTUAL_ROAD_DIAGNOSTIC '+JSON.stringify({models:[aCar.kind,bCar.kind],actualTicks:[60,120],exact,range:rough,cooling:coolant,physicalMeter:[before,before-.25],noBatteryChargeDebit:true,interruptionAndPeerClosureNoWear:true,otherProfilePrivate:true,exactRestart:true,viewport:[[1280,720],[800,600]]}))
})
