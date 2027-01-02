import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sedanFourFixture,oldSedanSave} from '../tests/sedan-four-fixture.ts'
import {roadSeats,roadSeat,roadCount,localVehiclePoint} from '../worldgen/road-vehicle-state.ts'
import {roadWindowKey} from '../worldgen/road-windows.ts'
import {verify} from '../inventory/ledger.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
const ids=Array.from({length:4},()=>randomUUID()),f=sedanFourFixture(ids),{world,v,route}=f,old=oldSedanSave(world,v),car=w=>w.roadVehicles.find(x=>x.id===v.id),oldFront=structuredClone(old.store.roadWindows[v.id].mounted),priorItems=new Set(Object.keys(old.store.items))
const pane=(w,slot)=>car(w).windows?.[slot]??{condition:100,open:false,generation:0}
async function wheel(a,id){
 await a.page.bringToFront();await a.page.keyboard.press('v');const menu=a.page.locator('#quickWheel');await menu.waitFor()
 let button=menu.locator(`[data-quick="${id}"]`)
 if(!await button.count()&&await menu.locator('[data-quick="road-wheel-other"]').count()){await menu.locator('[data-quick="road-wheel-other"]').click();button=menu.locator(`[data-quick="${id}"]`)}
 await a.page.locator(`#quickWheel [data-quick="${id}"][aria-disabled="false"]`).waitFor();const label=await button.getAttribute('aria-label');await button.click();return label
}
const clearActions=async a=>{if(await a.page.locator('#actions').isVisible()){await a.page.keyboard.press('Escape');await a.page.locator('#actions').waitFor({state:'hidden'})}}
const zoom=async a=>{await a.page.bringToFront();await a.page.mouse.move(640,360);for(let n=0;n<7;n++)await a.page.mouse.wheel(0,-100);await a.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(x=>x.detail.zoom===35&&x.detail.settled))}
const nearestCamera=(yaw,side)=>[0,1,2,3].sort((a,b)=>{const score=k=>{const x=Math.round((yaw+k*Math.PI/2)*16/(2*Math.PI))*Math.PI/8;return side*(-Math.sin(x)-Math.cos(x))};return score(b)-score(a)})[0]
async function orient(a,yaw,side){const n=nearestCamera(yaw,side);for(let i=0;i<n;i++)await a.page.keyboard.press('x');await a.page.waitForTimeout(140);return n}
async function reset(a,n){for(let i=0;i<n;i++)await a.page.keyboard.press('q')}
await playtest({world:old,port:5487,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const actors=[];for(const [i,id] of ids.entries())actors.push(await open('sedan-four-'+i,id));const [a,b,c,d]=actors
 await a.wait((_,w)=>ids.every(id=>w.players[id]?.online)&&roadSeats(car(w)).length===4,'four real profiles and old sedan migrated')
 await a.wait(()=>Object.keys(read().store.roadWindows[v.id].mounted).length===4,'durable exact migration before visual actions');const migrated=read().store.roadWindows[v.id].mounted;assert.equal(migrated['0-left'],oldFront['0-left']);assert.equal(migrated['0-right'],oldFront['0-right']);for(const slot of ['1-left','1-right']){const part=read().store.items[migrated[slot]];assert.ok(!priorItems.has(part.id)&&part.parent===roadWindowKey(v.id))}assert.equal(new Set(Object.values(migrated)).size,4)
 await zoom(c);const camera=await orient(c,v.yaw,1);await c.shot('actual-sedan-rear-closed')
 await wheel(c,'road-door-toggle');await c.wait((_,w)=>car(w).openDoors?.[0]===2,'actual rear left hinge open');await a.wait((_,w)=>car(w).openDoors?.[0]===2,'peer sees actual rear left hinge');await c.shot('actual-sedan-rear-open');await reset(c,camera)
 await wheel(a,'road-lock');await c.wait((_,w)=>car(w).locked&&!car(w).openDoors,'real key lock closes physical rear door')
 await c.page.bringToFront();await c.page.locator('#use').filter({hasText:'Автомобиль заперт'}).waitFor();await c.page.keyboard.press('e');await c.page.waitForTimeout(150);assert.equal(roadSeat(c.world,c.id),undefined);await c.shot('actual-sedan-rear-locked');await clearActions(c)
 await a.page.bringToFront();await a.page.keyboard.press('e');await a.wait((_,w)=>!car(w).locked,'actual owner unlock')
 // E uses each separate physical door. No profile gets a seat by injection.
 for(const [i,p] of actors.entries()){await p.page.bringToFront();await p.page.locator('#use').filter({hasText:i===0?'Сесть за руль':i===1?'Сесть пассажиром':'место '+(i+1)}).waitFor();await p.page.keyboard.press('e');await p.wait((_,w)=>roadSeat(w,p.id)?.seat===i,'actual door seat '+i)}
 await a.wait((_,w)=>roadCount(car(w))===4&&roadSeats(car(w)).every((id,i)=>id===ids[i]),'actual same four independent seats');for(const p of actors)await p.wait((_,w)=>roadSeats(car(w)).every((id,i)=>id===ids[i]),'peer confirms exact four seats')
 await c.page.setViewportSize({width:800,height:600});await wheel(c,'vehicle-belt');await c.wait(p=>p.vehicleBelt?.seat===2&&!p.vehicleBeltWork,'real rear left seat belt eight ticks');await d.wait((p,w)=>w.players[c.id].vehicleBelt?.seat===2&&!p.vehicleBelt,'peer sees exact seat restraint')
 await c.page.locator('#use').filter({hasText:'Отстегните ремень через V'}).waitFor();await c.page.keyboard.press('e');await c.page.waitForTimeout(120);assert.equal(roadSeat(c.world,c.id)?.seat,2);await clearActions(c)
 await wheel(c,'road-glass-toggle');await a.wait((_,w)=>pane(w,'1-left').open&&!pane(w,'0-left').open&&!pane(w,'1-right').open,'actual rear-left pane only');await c.page.bringToFront();await c.page.keyboard.press('v');const menu=c.page.locator('#quickWheel').locator('.quick-wheel-shell');await menu.waitFor();const bounds=await menu.boundingBox();assert.ok(bounds.x>=0&&bounds.y>=0&&bounds.x+bounds.width<=800.5&&bounds.y+bounds.height<=600.5);await c.shot('actual-sedan-rear-compact-belt-window');await c.page.keyboard.press('Escape')
 await d.page.bringToFront();await wheel(d,'road-glass-toggle');await a.wait((_,w)=>pane(w,'1-left').open&&pane(w,'1-right').open&&!pane(w,'0-right').open,'actual independently operated rear right pane');await wheel(d,'road-glass-toggle');await a.wait((_,w)=>!pane(w,'1-right').open&&pane(w,'1-left').open,'right closes, left remains open')
 await zoom(a);await a.page.bringToFront();const leftCam=await orient(a,car(a.world).yaw,1);await a.shot('actual-sedan-four-left');await reset(a,leftCam);const rightCam=await orient(a,car(a.world).yaw,-1);await a.shot('actual-sedan-four-right');await reset(a,rightCam)
 // A passenger cannot drive. Then trusted driver input moves all four
 // bodies on real geometry; steering/braking still original authority.
 const start={...car(a.world)};await d.page.bringToFront();await d.page.keyboard.down(route.key);await d.page.waitForTimeout(300);await d.page.keyboard.up(route.key);assert.ok(distance(car(a.world),start)<.02)
 await a.page.bringToFront();await a.page.keyboard.down(route.key);let moved
 try{await a.wait((_,w)=>distance(car(w),start)>.60&&Math.abs(car(w).speed)>.2&&roadCount(car(w))===4,'actual four bodies driving',9000);moved={...car(a.world)};await a.shot('actual-sedan-four-moving')}finally{await a.page.keyboard.up(route.key)}
 await a.page.keyboard.down('Space');try{await a.wait((_,w)=>car(w).speed===0,'real service brake parked')}finally{await a.page.keyboard.up('Space')}
 for(const p of actors)await p.wait((me,w)=>distance(me,car(w))<.05&&roadCount(car(w))===4,'actual same moved stopped hull and four seats')
 await wheel(c,'vehicle-belt');await c.wait(p=>!p.vehicleBelt&&!p.vehicleBeltWork,'actual rear belt undone');await c.page.bringToFront();await c.page.locator('#use').filter({hasText:'Выйти'}).waitFor();await c.page.keyboard.press('e');await c.wait((p,w)=>!roadSeat(w,c.id),'actual rear left exit');const exit=localVehiclePoint(car(c.world),c.me);assert.ok(Math.abs(exit.x+.65)<.12&&exit.y>.92,'real rear left physical door exit '+JSON.stringify(exit));await c.shot('actual-sedan-rear-exited')
 await c.page.locator('#use').filter({hasText:'место 3'}).waitFor();await c.page.keyboard.press('e');await a.wait((_,w)=>roadCount(car(w))===4&&car(w).rearPassengers[0]===c.id,'actual same rear seat reboard')
 await d.page.goto('about:blank');await a.wait((_,w)=>roadCount(car(w))===3&&!car(w).rearPassengers[1]&&!w.players[d.id].online,'rear right disconnect releases only its seat');assert.equal(car(a.world).rearPassengers[0],c.id)
 const durable=read();assert.deepEqual(durable.store.roadWindows[v.id].mounted,migrated);assert.ok(verify(durable.store));await Promise.all([a,b,c].map(x=>x.page.goto('about:blank')));await restart();const re=await open('sedan-four-restored',ids[2]);await re.wait((_,w)=>roadCount(car(w))===0&&pane(w,'1-left').open&&!pane(w,'1-right').open,'actual restart all seat claims released, independent glass saved');assert.deepEqual(read().store.roadWindows[v.id].mounted,migrated);assert.equal(re.me.vehicleBelt,undefined);assert.ok(verify(read().store))
 console.log('ROTLINE_ACTUAL_SEDAN_FOUR '+JSON.stringify({vehicle:v.id,seatIndices:[0,1,2,3],actualFourPeers:true,legacyFrontIDs:oldFront,newRearIDs:[migrated['1-left'],migrated['1-right']],samePhysicalIDsRestart:true,actualRearDoorAndLock:true,ownIndependentGlass:true,exactRearBelt:2,passengerNoDrive:true,travel:distance(moved,start),exit,disconnectOnlySeat:3,restartAllReleased:true,compact:[800,600]}))
})
