import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {seatbeltFixture} from '../tests/seatbelt-fixture.ts'
import {playtest} from './playtest.mjs'
import {verify} from '../inventory/ledger.ts'
import {roadSeat} from '../worldgen/road-vehicle-state.ts'
const ids=[randomUUID(),randomUUID()],f=seatbeltFixture(ids),{world,v,route}=f,car=w=>w.roadVehicles.find(x=>x.id===v.id)
world.players[ids[0]].profile.look.topColor=3;world.players[ids[1]].profile.look.topColor=8
await playtest({world,port:5424,production:true},async({open,read,restart})=>{
 const a=await open('belts-driver',ids[0]),b=await open('belts-passenger',ids[1]);await b.page.setViewportSize({width:800,height:600})
 async function enter(actor,seat,reason){await actor.page.bringToFront();await actor.page.locator('#use').filter({hasText:reason}).waitFor();await actor.page.keyboard.press('e');await actor.wait((p,w)=>roadSeat(w,actor.id)?.seat===seat,'actual exact exterior door '+seat)}
 async function chooseBelt(actor,fasten){await actor.page.bringToFront();await actor.page.keyboard.press('v');const button=actor.page.locator('[data-quick="vehicle-belt"][aria-disabled="false"]');await button.waitFor();assert.match(await button.innerText(),fasten?/Пристегнуть/:/Отстегнуть/);await button.click();await actor.wait(p=>p.vehicleBeltWork?.fasten===fasten,'real restraint job '+fasten);assert.equal(actor.me.vehicleBeltWork.until-actor.me.vehicleBeltWork.start,8)}
 await enter(a,0,'Сесть за руль');await enter(b,1,'Сесть пассажиром');await a.wait((p,w)=>car(w).passenger===b.id,'actual same two seats');assert.equal(a.me.vehicleBelt,undefined);assert.equal(b.me.vehicleBelt,undefined)
 await b.page.keyboard.press('v');await b.page.locator('[data-quick="vehicle-belt"][aria-disabled="false"]').waitFor();const bounds=await b.page.locator('#quickWheel .quick-wheel-shell').boundingBox();assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=800.5&&bounds.y+bounds.height<=600.5,JSON.stringify(bounds));await b.shot('actual-belt-compact-passenger-options');await b.page.keyboard.press('Escape')
 await chooseBelt(a,true);await a.wait(p=>p.vehicleBelt?.vehicle===v.id&&!p.vehicleBeltWork,'actual fastened driver');assert.equal(a.me.vehicleBelt.seat,0);await b.wait((p,w)=>w.players[a.id].vehicleBelt?.seat===0&&!p.vehicleBelt,'peer sees only driver fastened')
 await a.page.locator('#use').filter({hasText:'Отстегните ремень через V'}).waitFor();await a.page.keyboard.press('e');await a.page.waitForTimeout(140);assert.equal(car(a.world).driver,a.id)
 // Native interrupted unfastening: preserve the old, secured state.
 await chooseBelt(a,false);await a.page.keyboard.press('Escape');await a.wait(p=>!p.vehicleBeltWork&&p.vehicleBelt?.seat===0,'Escape preserves actual secured belt');await a.page.locator('#task').filter({hasText:'Действие с ремнём прервано'}).waitFor()
 await a.page.mouse.move(640,360);for(let n=0;n<7;n++)await a.page.mouse.wheel(0,-120)
 const score=k=>Math.cos(v.yaw+Math.PI/4+k*Math.PI/2),front=[0,1,2,3].sort((x,y)=>score(y)-score(x))[0];for(let i=0;i<front;i++)await a.page.keyboard.press('q');await a.page.waitForTimeout(220);await a.shot('actual-belt-front-two-seats');await a.page.keyboard.press('q');await a.page.waitForTimeout(180);await a.shot('actual-belt-side-two-seats');for(let i=0;i<(3-front+4)%4;i++)await a.page.keyboard.press('q')
 await b.page.bringToFront();await b.page.locator('#use.seated-context').waitFor();const prompt=await b.page.locator('#use.seated-context').boundingBox();assert.ok(prompt.y>395&&prompt.x>=0&&prompt.x+prompt.width<=800.5&&prompt.y+prompt.height<=600.5,JSON.stringify(prompt));await b.shot('actual-belt-compact-seat-hint')
 // One actual wall impact, same car, same instant, two physical occupants.
 const hp=[a.me.hp,b.me.hp],condition=car(a.world).condition;let peak=0
 await a.page.bringToFront();await a.page.keyboard.down(route.key.key)
 try{await a.wait((p,w)=>{const c=car(w);peak=Math.max(peak,c.speed);return c.condition<condition&&c.speed===0&&p.hp<hp[0]},'actual keyboard wall crash with driver trauma',16000)}finally{await a.page.keyboard.up(route.key.key)}
 await b.wait((p,w)=>car(w).condition<condition&&car(w).speed===0&&p.hp<hp[1],'real same impact in unrestrained passenger')
 assert.ok(peak>7);const losses=[hp[0]-a.me.hp,hp[1]-b.me.hp];assert.ok(Math.abs(losses[0]/losses[1]-.4)<1e-8,JSON.stringify(losses));assert.equal(a.me.body[1].kind,'bruise');assert.equal(b.me.body[1].kind,'bruise');assert.equal(a.me.body[1].loss,0);assert.equal(b.me.body[1].loss,0);assert.equal(a.me.vehicleBelt.seat,0);assert.equal(b.me.vehicleBelt,undefined)
 const after=[a.me.hp,b.me.hp],episodes=[a.me.body[1].episode,b.me.body[1].episode];await a.page.keyboard.down(route.key.key);await a.page.waitForTimeout(650);await a.page.keyboard.up(route.key.key);assert.deepEqual([a.me.body[1].episode,b.me.body[1].episode],episodes);assert.deepEqual([a.me.hp,b.me.hp],after)
 await a.page.keyboard.press('h');await a.page.locator('#health[open]').waitFor();await a.page.locator('#bodyArt g[data-zone="1"]').click();await a.page.locator('#localCare').filter({hasText:'Ушиб'}).waitFor();await a.shot('actual-belt-driver-bruise');await a.page.keyboard.press('Escape')
 await b.page.bringToFront();await b.page.keyboard.press('h');await b.page.locator('#health[open]').waitFor();await b.page.locator('#bodyArt g[data-zone="1"]').click();await b.page.locator('#localCare').filter({hasText:'Ушиб'}).waitFor();await b.shot('actual-belt-unrestrained-passenger-bruise');await b.page.keyboard.press('Escape')
 // Native release required before exit; peer can exit without any hidden
 // restraint grant. Back up gently if the actual stopped nose is tight.
 await chooseBelt(a,false);await a.wait(p=>!p.vehicleBelt&&!p.vehicleBeltWork,'actual unfastening complete');
 const crashed={...car(a.world)};await a.page.keyboard.down(route.reverse.key);try{await a.wait((_,w)=>Math.hypot(car(w).x-crashed.x,car(w).y-crashed.y)>4.65,'actual safe reverse into real service clearance',10000)}finally{await a.page.keyboard.up(route.reverse.key)}
 await a.page.keyboard.down('Space');try{await a.wait((_,w)=>car(w).speed===0,'real service brake parked after reverse')}finally{await a.page.keyboard.up('Space')}

 await b.page.bringToFront();await b.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await b.page.keyboard.press('e');await b.wait((p,w)=>!car(w).passenger,'unbelted passenger physical exit')
 await a.page.bringToFront();await a.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await a.page.keyboard.press('e');await a.wait((p,w)=>!car(w).driver,'released driver physical exit');const durable=read();assert.ok(verify(durable.store));assert.equal(durable.players[a.id].body[1].kind,'bruise');assert.equal(durable.players[b.id].body[1].kind,'bruise')
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')]);await restart();const re=await open('belt-resumed',ids[0]);await re.wait((p,w)=>!car(w).driver&&!car(w).passenger&&p.body[1].kind==='bruise','actual restart releases both seats and preserves actual trauma');assert.equal(re.me.vehicleBelt,undefined);assert.equal(re.me.vehicleBeltWork,undefined);assert.equal(re.me.hp,after[0]);assert.equal(read().players[b.id].hp,after[1]);assert.equal(read().players[b.id].body[1].episode,episodes[1]);assert.ok(verify(read().store))
 console.log('ROTLINE_ACTUAL_BELT '+JSON.stringify({vehicle:v.id,samePhysicalSeats:[0,1],exactActionTicks:8,interruptedUnfastenPreserved:true,actualExitDeniedWhileBuckled:true,actualPeakKmh:peak*3.6,bodyCondition:car(re.world).condition,actualHPDamage:losses,actualFactor:losses[0]/losses[1],sameContactNoRepeat:true,nativeTwoSeatAndCompact:true,exactInjuryRestart:true}))
})
