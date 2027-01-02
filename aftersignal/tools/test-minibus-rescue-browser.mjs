import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {minibusRescueFixture} from '../tests/minibus-rescue-fixture.ts'
import {distance} from '../worldgen/spatial.ts'
import {gripKeys} from '../tests/vehicle-grip-fixture.ts'
import {roadDoorCandidates,roadDoorPoint} from '../worldgen/road-control.ts'
import {roadSeat,roadSeats,roadCount,roadHullContains,localVehiclePoint,roadPrototype} from '../worldgen/road-vehicle-state.ts'
import {traversable} from '../worldgen/scene.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
// Actual starting survivor and genuine parked minibus pose on bundled
// Vaduz. All talk, walking, entering, driving, stopping and exit use real
// production browser inputs; no game-state mutation after launch.
const ids=[randomUUID(),randomUUID()],f=minibusRescueFixture(ids),{w:world,scene,v,npc,owner,driver,origin,key}=f,car=w=>w.roadVehicles.find(a=>a.id===v.id),story=read=>read().campaign.fourthBed
async function steer(a,target,read,near=.16){
 await a.page.bringToFront();await a.page.evaluate(()=>document.activeElement instanceof HTMLElement&&document.activeElement.blur());const kb=a.page.keyboard;await kb.down('c')
 try{for(let i=0;i<200;i++){
  const dx=target.x-a.me.x,dy=target.y-a.me.y,d=Math.hypot(dx,dy);if(d<near)return
  const r=a.world.fourthBed??story(read);if(r.phase==='escorting'&&distance(a.me,r)>2.8){await a.page.waitForTimeout(140);continue}
  const score=q=>(q.x*dx+q.y*dy)/Math.hypot(q.x,q.y),ranked=gripKeys.slice().sort((x,y)=>score(y)-score(x)),snap=read(),n=ranked.find(q=>{const len=Math.hypot(q.x,q.y),p={x:a.me.x+q.x/len*.10,y:a.me.y+q.y/len*.10,level:0};return traversable(scene,snap,a.me,p,'walk')&&!snap.roadVehicles.some(v=>roadHullContains(v,p,.32))})??ranked[0]
  for(const k of n.keys)await kb.down(k);await a.page.waitForTimeout(d>.6?120:60);for(const k of n.keys.slice().reverse())await kb.up(k);await a.page.waitForTimeout(70)
 }assert.fail('native real escort approach blocked '+JSON.stringify({target,player:[a.me.x,a.me.y],npc:story(read)}))}finally{await kb.up('c')}
}
async function act(a,label){await a.page.bringToFront();const buttons=await a.hold(),btn=buttons.filter({hasText:label}).first();await btn.waitFor();assert.equal(await btn.getAttribute('aria-disabled'),'false',await btn.textContent());await btn.click();await a.page.keyboard.press('Escape')}
async function seat(a,label){await a.page.bringToFront();await a.page.locator('#use').filter({hasText:label}).waitFor();await a.page.keyboard.press('e')}
async function zoom(a){for(let i=0;i<7;i++)await a.page.mouse.wheel(0,-100);await a.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))}
await playtest({world,production:true,port:5507,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 let a=await open('minibus-rescue-owner',owner),b=await open('minibus-rescue-driver',driver)
 await a.wait((_,w)=>w.players[driver]?.online&&!!w.fourthBed&&w.fourthBed.phase==='waiting','actual original visible survivor')
 const relation=read().store.market.relation;assert.equal(a.world.campaign.fourthBed,undefined);await a.page.bringToFront();await zoom(a);await a.shot('actual-minibus-survivor-original')
 await act(a,'Поговорить с Искрой');await a.wait((_,w)=>w.fourthBed?.found,'actual original story discovery');await act(a,'Сопровождать Искру');await a.wait((_,w)=>w.fourthBed?.ownEscort,'actual voluntary escort')
 const seen=story(read).found
 for(const q of f.approachPath.slice(1))await steer(a,q,read);await steer(a,f.end,read);await a.wait(()=>distance(a.me,story(read))<1.65,'actual same NPC catches leader beside native shared door',18000);await steer(a,f.near,read,.11)
 await a.wait((_,w)=>w.fourthBed?.transport?.kind==='board'&&!w.fourthBed.transport.reason,'actual NPC and helper both real rear door contact',12000)
 const nearNpc={...story(read)},walked=distance(origin,nearNpc);assert.ok(walked>1);assert.ok(roadDoorCandidates(car(a.world),nearNpc).some(n=>n>=2));await a.shot('actual-minibus-escort-at-real-door')
 await act(a,'Предложить Искре заднее место');await a.wait((_,w)=>w.fourthBed?.phase==='riding'&&car(w).rescueSeat!==undefined,'actual voluntary NPC boards real rear seat')
 const reserved=car(a.world).rescueSeat;assert.ok(reserved>=2&&reserved<=7);assert.equal(car(a.world).rearPassengers[reserved-2],'');assert.ok(roadSeats(car(a.world)).every(x=>!x));assert.equal(roadCount(car(a.world)),1)
 await b.wait((_,w)=>car(w).rescueSeat===reserved,'actual peer sees same reserved slot');await a.page.evaluate(()=>performance.clearMarks('rotline.rescueRide'));await a.page.waitForFunction(()=>performance.getEntriesByName('rotline.rescueRide').some(e=>e.detail.seat>=2));await a.shot('actual-minibus-npc-seated')
 // Actual original leader boards a different ordinary seat through the
 // same native rear door, then sees the occupied non-swappable row in Z.
 await steer(a,roadDoorPoint(car(a.world),2),read,.10);await seat(a,'Сесть пассажиром');await a.wait((_,w)=>roadSeat(w,owner)?.seat>=2&&roadSeat(w,owner).seat!==reserved,'actual leader in different rear seat')
 await a.page.keyboard.press('z');const row=a.page.locator('#actions button[data-choice*=\'"road-seat-'+reserved+'"\']');await row.waitFor();assert.equal(await row.getAttribute('aria-disabled'),'true');assert.match(await row.textContent(),/Место занято выжившим/);await a.shot('actual-minibus-reserved-seat-menu');await a.page.keyboard.press('Escape')
 await seat(b,'Сесть за руль');await b.wait((_,w)=>car(w).driver===driver&&roadCount(car(w))===3,'actual driver and two separate rear occupants');await zoom(b)
 const start={...car(b.world)}
 for(const k of key.keys)await b.page.keyboard.down(k);try{await b.wait((_,w)=>distance(car(w),start)>3&&car(w).speed>2,'actual minibus real drive',12000);await b.shot('actual-minibus-real-evacuation-drive')}finally{for(const k of key.keys.slice().reverse())await b.page.keyboard.up(k)}
 await b.page.keyboard.down('Space');try{await b.wait((_,w)=>car(w).speed===0,'actual brake stops native minibus')}finally{await b.page.keyboard.up('Space')}
 await a.wait((_,w)=>car(w).speed===0&&distance(car(w),start)>3&&w.fourthBed?.phase==='riding'&&distance(w.fourthBed,car(w))<.001,'actual same physical NPC follows car without stale standing')
 const stopped={...car(a.world)},durable=story(read);assert.equal(durable.phase,'riding');assert.equal(durable.ride.vehicle,v.id);assert.equal(durable.ride.seat,reserved);assert.equal(distance(durable,stopped),0);assert.equal(durable.completed,undefined);assert.equal(durable.found,seen);assert.ok(verify(read().store))
 await Promise.all([a,b].map(x=>x.page.goto('about:blank')));await restart();a=await open('minibus-rescue-owner-restored',owner);b=await open('minibus-rescue-driver-restored',driver)
 await a.wait((_,w)=>w.players[driver]?.online&&car(w).rescueSeat===reserved&&roadCount(car(w))===1&&w.fourthBed?.phase==='riding','actual restart releases players but preserves same NPC and reserved real seat')
 assert.equal(distance(story(read),stopped),0);assert.equal(story(read).origin,npc.origin);assert.equal(story(read).found,seen);assert.ok(roadSeats(car(a.world)).every(x=>!x));await a.page.bringToFront();await zoom(a);await a.shot('actual-minibus-npc-preserved-restart')
 if(!roadDoorCandidates(car(a.world),a.me).includes(2))await steer(a,roadDoorPoint(car(a.world),2),read,.12)
 await a.wait((_,w)=>w.fourthBed?.transport?.kind==='exit'&&!w.fourthBed.transport.reason,'actual safe stopped shared rear door exit')
 await act(a,'Помочь Искре выйти');await a.wait((_,w)=>w.fourthBed?.phase==='escorting'&&w.fourthBed.ownEscort&&car(w).rescueSeat===undefined,'actual NPC exits same door and resumes original escort')
 const disembarked={...story(read)},local=localVehiclePoint(stopped,disembarked);assert.ok(local.y< -roadPrototype('minibus').bounds.halfWidth&&!roadHullContains(stopped,disembarked,.32));assert.equal(story(read).ride,undefined);assert.equal(story(read).completed,undefined);await b.wait((_,w)=>car(w).rescueSeat===undefined&&roadCount(car(w))===0,'actual other profile observes vacated reserved seat');await a.shot('actual-minibus-npc-exited-real-door')
 const c=Math.cos(stopped.yaw),s=Math.sin(stopped.yaw),targets=[[0,-3.6],[3.6,0],[-3.6,0]].map(([x,y])=>({x:disembarked.x+x*c-y*s,y:disembarked.y+x*s+y*c,level:0}));const target=targets.find(q=>traversable(scene,read(),a.me,q,'walk')&&traversable(scene,read(),disembarked,q,'walk')&&!read().roadVehicles.some(v=>roadHullContains(v,q,.32)));assert.ok(target,'actual legal post-exit foot path');await steer(a,target,read);await a.wait(()=>distance(story(read),disembarked)>.5,'actual same resumed walking survivor',10000);await a.shot('actual-minibus-resumed-escort')
 assert.equal(story(read).origin,npc.origin);assert.equal(story(read).found,seen);assert.equal(read().store.market.relation,relation);assert.ok(verify(read().store))
 console.log('ROTLINE_ACTUAL_MINIBUS_RESCUE '+JSON.stringify({vehicle:v.id,road:f.road,npcOrigin:npc.origin,realEscortDisplacement:walked,realReservedSeat:reserved,realDriveMetres:distance(stopped,start),actualExitLocal:local,resumedFootMetres:distance(story(read),disembarked),actualTwoProfiles:true,sameNPC:true,nativeOccupiedNoSwap:true,nativeSeatArtMark:true,noFakePlayer:true,noReward:true,restartedSameRide:true,peer:true}))
})
