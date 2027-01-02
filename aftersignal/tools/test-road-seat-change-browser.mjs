import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sedanFourFixture} from '../tests/sedan-four-fixture.ts'
import {roadSeat,roadSeats,roadCount} from '../worldgen/road-vehicle-state.ts'
import {roadElectricalPart} from '../worldgen/road-electrical.ts'
import {verify} from '../inventory/ledger.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
const ids=Array.from({length:4},()=>randomUUID()),f=sedanFourFixture(ids),{world,v,route}=f,car=w=>w.roadVehicles.find(x=>x.id===v.id)
world.players[ids[3]].online=false;const mounted=structuredClone(world.store.roadWindows[v.id].mounted),batteryId=roadElectricalPart(world.store,v,'battery').id
const row=(p,seat)=>p.page.locator(`#actions button[data-choice*='"road-seat-${seat}"'],#actions button[data-choice*='"seat-swap-offer-${seat}"']`)
async function menu(p,front=true){if(front)await p.page.bringToFront();await p.page.keyboard.press('z');await p.page.locator('#actions .context-list').waitFor()}
async function close(p){if(await p.page.locator('#actions').isVisible()){await p.page.keyboard.press('Escape');await p.page.locator('#actions').waitFor({state:'hidden'})}}
async function choose(p,seat){await menu(p);const b=row(p,seat);await b.waitFor();assert.equal(await b.getAttribute('aria-disabled'),'false',await b.textContent());await b.click();await p.wait((_,w)=>roadSeat(w,p.id)?.seat===seat,'actual selected native seat '+seat)}
async function wheel(p,id){await p.page.bringToFront();await p.page.keyboard.press('v');const b=p.page.locator(`#quickWheel [data-quick="${id}"][aria-disabled="false"]`);await b.waitFor();await b.click()}
async function park(p){await p.page.bringToFront();await p.page.keyboard.down('Space');try{await p.wait((_,w)=>car(w).speed===0,'actual driver service brake stopped')}finally{await p.page.keyboard.up('Space')}}
await playtest({world,port:5487,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const actors=[];for(let i=0;i<3;i++)actors.push(await open('road-seat-change-'+i,ids[i]));const [a,b,c]=actors
 for(const [i,p] of actors.entries()){await p.page.bringToFront();await p.page.locator('#use').filter({hasText:i===0?'Сесть за руль':i===1?'Сесть пассажиром':'место 3'}).waitFor();await p.page.keyboard.press('e');await p.wait((_,w)=>roadSeat(w,p.id)?.seat===i,'actual exterior seat '+i)}
 await a.wait((_,w)=>roadSeats(car(w)).slice(0,3).every((id,i)=>id===ids[i])&&roadCount(car(w))===3,'actual three peers and one free rear seat')
 await b.page.setViewportSize({width:800,height:600});await menu(b);assert.equal(await row(b,1).getAttribute('aria-disabled'),'true');for(const n of [0,2])assert.equal(await row(b,n).getAttribute('aria-disabled'),'false');assert.equal(await row(b,3).getAttribute('aria-disabled'),'false');assert.match(await row(b,0).textContent(),/Предложить обмен/);assert.match(await row(b,1).textContent(),/Ваше место/);assert.match(await row(b,2).textContent(),/Предложить обмен/);const bounds=await b.page.locator('#actions').boundingBox();assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=800.5&&bounds.y+bounds.height<=600.5);await b.shot('actual-road-seat-change-compact')
 // Select the real free row but do not commit. The independent peer takes
 // it first; if OS focus closes the initial menu, explicitly reopen and
 // verify current occupied denial. Focused test separately exercises the
 // exact stale intent on the actual server.
 await row(b,3).hover();await choose(c,3);await b.wait((_,w)=>car(w).rearPassengers[1]===c.id&&!car(w).rearPassengers[0],'peer real rear left to right change')
 let staleUI='closed-on-blur';if(await b.page.locator('#actions').isVisible()){
  await b.page.locator('#actions .context-feedback').filter({hasText:'Объект изменился'}).waitFor();staleUI='actual-invalidated';await b.page.keyboard.press('Enter');assert.equal(roadSeat(b.world,b.id)?.seat,1);await b.shot('actual-road-seat-change-stale');await close(b)
 }
 await menu(b);assert.equal(await row(b,3).getAttribute('aria-disabled'),'false');assert.match(await row(b,3).textContent(),/Предложить обмен/);assert.equal(await row(b,2).getAttribute('aria-disabled'),'false');await b.shot('actual-road-seat-change-peer-occupied');await close(b)
 // Same rear actor's actual own window now follows the new seat.
 await wheel(c,'road-glass-toggle');await a.wait((_,w)=>car(w).windows?.['1-right']?.open&&!car(w).windows?.['1-left']?.open,'real new rear right own pane')
 await wheel(b,'vehicle-belt');await b.wait(p=>p.vehicleBelt?.seat===1&&!p.vehicleBeltWork,'real front passenger restraint')
 await menu(b);assert.equal(await row(b,2).getAttribute('aria-disabled'),'true');assert.match(await row(b,2).textContent(),/Отстегните ремень/);await b.shot('actual-road-seat-change-belt-blocked');await close(b);await wheel(b,'vehicle-belt');await b.wait(p=>!p.vehicleBelt&&!p.vehicleBeltWork,'real front passenger unfastened')
 const first={...car(a.world)};await a.page.bringToFront();await a.page.keyboard.down(route.key)
 let actualMoving
 try{
  await a.wait((_,w)=>Math.abs(car(w).speed)>3&&distance(car(w),first)>.45,'actual existing driver moves',8000)
  await menu(b);await b.wait((_,w)=>Math.abs(car(w).speed)>.05,'actual peer still rolling',2000)
  await row(b,2).locator('small').filter({hasText:'Дождитесь полной остановки'}).waitFor({timeout:2000});assert.equal(await row(b,2).getAttribute('aria-disabled'),'true');actualMoving=Math.abs(car(b.world).speed);assert.ok(actualMoving>.05);await b.shot('actual-road-seat-change-moving-blocked');await close(b)
 }finally{await a.page.keyboard.up(route.key)}
 await park(a);const oldDriverPose={...car(a.world)};await choose(a,2);await b.wait((_,w)=>!car(w).driver&&car(w).rearPassengers[0]===a.id&&roadCount(car(w))===3,'same former driver seated rear and no controller');await a.wait(()=>!read().roadVehicles.find(x=>x.id===v.id).driver,'durable actual driver release');const before=read().store.items[batteryId].charge
 await b.page.setViewportSize({width:1280,height:720});await menu(b);assert.equal(await row(b,0).getAttribute('aria-disabled'),'false');await b.shot('actual-road-seat-change-free-driver');await row(b,0).click();await b.wait((_,w)=>car(w).driver===b.id&&roadSeat(w,b.id)?.seat===0,'actual driver handoff');await a.wait((_,w)=>car(w).driver===b.id&&car(w).rearPassengers[0]===a.id&&roadCount(car(w))===3,'same real crew after new driver');await b.wait(()=>read().roadVehicles.find(x=>x.id===v.id).driver===b.id,'actual saved new driver');const after=read().store.items[batteryId].charge;assert.ok(before-after>=3.65&&before-after<=4.05,JSON.stringify({before,after}))
 // Former driver cannot move the body; new driver can. Actual stop and
 // restart release all three seats and preserve independent mounted glass.
 await a.page.bringToFront();await a.page.keyboard.down(route.key);await a.page.waitForTimeout(280);await a.page.keyboard.up(route.key);assert.ok(distance(car(a.world),oldDriverPose)<.03)
 await b.page.bringToFront();await b.page.keyboard.down(route.key)
 let moved
 try{await b.wait((_,w)=>distance(car(w),oldDriverPose)>.45&&Math.abs(car(w).speed)>.2&&roadCount(car(w))===3,'actual new driver moves same three occupants',8000);moved={...car(b.world)};await b.shot('actual-road-seat-change-new-driver')}finally{await b.page.keyboard.up(route.key)}
 await park(b);for(const p of actors)await p.wait((me,w)=>distance(me,car(w))<.05&&roadCount(car(w))===3,'all same stopped body')
 assert.deepEqual(read().store.roadWindows[v.id].mounted,mounted);await Promise.all(actors.map(p=>p.page.goto('about:blank')));await restart();const re=await open('road-seat-change-restored',ids[1]);await re.wait((_,w)=>roadCount(car(w))===0&&car(w).windows?.['1-right']?.open,'actual restart releases all seats, correct own pane saved');assert.deepEqual(read().store.roadWindows[v.id].mounted,mounted);assert.ok(verify(read().store))
 console.log('ROTLINE_ACTUAL_ROAD_SEAT_CHANGE '+JSON.stringify({vehicle:v.id,livePeers:3,realRearTransfer:[2,3],peerOccupiedDenied:true,nativeStaleUI:staleUI,actualBeltDenied:true,actualMovingDeniedMps:actualMoving,actualDriverHandoff:[0,2,1,0],actualStartup:[before,after],firstMovement:distance(oldDriverPose,first),newDriverMovement:distance(moved,oldDriverPose),formerDriverNoDrive:true,ownGlassAfterSeat:'1-right',mountedIDsRestart:true,compact:[800,600]}))
})
