import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {sedanFourFixture} from '../tests/sedan-four-fixture.ts'
import {roadSeat,roadCount} from '../worldgen/road-vehicle-state.ts'
import {wound} from '../survival/trauma.ts'
import {owned,grant} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'

const ids=Array.from({length:4},()=>randomUUID()),{world,v,route}=sedanFourFixture(ids),car=w=>w.roadVehicles.find(x=>x.id===v.id)
const [patient,observer,helper,unused]=ids
world.players[unused].online=false
if(!owned(world.store,helper,'med_01').length)grant(world,helper,'med_01')
const dressing=owned(world.store,helper,'med_01')[0];assert.ok(dressing);const count=dressing.count
// Actual native wound in the isolated starting save, not a runtime mutation.
wound(world,patient,3,7,'cut');assert.equal(world.players[patient].body[3].loss,.18)
const action=p=>p.page.locator('#careActions button.careAction').filter({hasText:'В салоне ·'}).filter({hasText:'Бинт'})
async function health(p){await p.page.bringToFront();if(await p.page.locator('#health').isVisible()){await p.page.keyboard.press('Escape');await p.page.locator('#health').waitFor({state:'hidden'})}await p.page.keyboard.press('h');await p.page.locator('#health[open] #bodyZone').waitFor()}
async function select(p,who=patient){await health(p);await p.page.locator('[data-patient="'+who+'"]').click();await p.page.locator('#bodyArt g[data-zone="3"]').click()}
async function start(p,shot){await select(p);const b=action(p);await b.waitFor();assert.equal(await b.isDisabled(),false);if(shot)await p.shot(shot);await b.click();await p.wait(me=>!!me.vital.job,'actual cabin timed aid started')}
async function closeHealth(p){await p.page.bringToFront();if(await p.page.locator('#health').isVisible()){await p.page.keyboard.press('Escape');await p.page.locator('#health').waitFor({state:'hidden'})}}
async function belt(p){await closeHealth(p);await p.page.keyboard.press('v');const b=p.page.locator('#quickWheel [data-quick="vehicle-belt"][aria-disabled="false"]');await b.waitFor();await b.click()}
async function park(p){await p.page.bringToFront();await p.page.keyboard.down('Space');try{await p.wait((_,w)=>car(w).speed===0,'actual brake stopped')}finally{await p.page.keyboard.up('Space')}}
await playtest({world,port:5490,production:true,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const actors=[];for(let i=0;i<3;i++)actors.push(await open('cabin-aid-'+i,ids[i]));const [p,o,h]=actors
 for(const [i,a] of actors.entries()){await a.page.bringToFront();await a.page.locator('#use').filter({hasText:i===0?'Сесть за руль':i===1?'Сесть пассажиром':'место 3'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>roadSeat(w,a.id)?.seat===i,'actual physical cabin seat '+i)}
 await h.wait((_,w)=>roadCount(car(w))===3,'actual three seated profiles')
 const units=()=>read().store.items[dressing.id]?.count??0
 assert.equal(units(),count);assert.equal(p.me.body[3].loss,.18);await h.shot('actual-cabin-aid-three-seats')
 // Same existing private incoming-care UI; patient declines, observer
 // has no incoming action even in the same actual cabin.
 await p.page.setViewportSize({width:800,height:600});await health(p);await health(o)
 await h.page.setViewportSize({width:800,height:600});await start(h,'actual-cabin-aid-helper')
 await p.page.bringToFront();await p.page.locator('#incomingCare button').waitFor();await p.shot('actual-cabin-aid-recipient')
 await o.page.locator('#incomingCare').waitFor({state:'hidden'});assert.equal(await o.page.locator('#incomingCare button').count(),0)
 await p.page.locator('#incomingCare button').click();await h.wait(me=>!me.vital.job,'real cabin patient refusal');assert.equal(units(),count);assert.equal(p.me.body[3].loss,.18)
 // Patient is the actual driver. Movement after treatment starts cancels
 // before consuming the current item; the old job never resumes at stop.
 await closeHealth(p);await start(h)
 const old={...car(p.world)};await p.page.bringToFront();await p.page.keyboard.down(route.key)
 try{await p.wait((_,w)=>distance(car(w),old)>.25&&Math.abs(car(w).speed)>.2,'actual driver starts moving');await h.wait(me=>!me.vital.job,'moving invalidates real cabin care');assert.equal(units(),count);assert.equal(p.me.body[3].loss,.18);await h.shot('actual-cabin-aid-motion-interrupt')}finally{await p.page.keyboard.up(route.key)}
 await park(p);await h.wait((_,w)=>car(w).speed===0,'actual stopped peers')
 await belt(p);await p.wait(me=>me.vehicleBelt?.seat===0&&!me.vehicleBeltWork,'real patient belt fastened');await select(h)
 const blocked=h.page.locator('#careActions button.careAction').filter({hasText:'Оба должны отстегнуть ремни'});await blocked.waitFor();assert.ok(await blocked.isDisabled());await h.shot('actual-cabin-aid-belt-blocked')
 await belt(p);await p.wait(me=>!me.vehicleBelt&&!me.vehicleBeltWork,'real patient belt removed')
 // Actual success: one current bandage from helper's physical inventory;
 // no free HP and no change to physical cabin/seat ownership.
 await health(p);await h.page.setViewportSize({width:1280,height:720});await start(h,'actual-cabin-aid-accepted')
 const before=p.me.hp,loss=p.me.body[3].loss;await p.wait(me=>me.body[3].bandaged&&me.body[3].loss===0,'actual wound dressed in stopped cabin');await h.wait(me=>!me.vital.job,'actual timed cabin aid completed')
 assert.ok(p.me.hp<=before+.01);assert.equal(units(),count-1);assert.equal(roadCount(car(p.world)),3);assert.equal(car(p.world).driver,p.id);assert.ok(verify(read().store))
 await p.page.bringToFront();await p.shot('actual-cabin-aid-dressed')
 const after=p.me.hp;await Promise.all(actors.map(a=>a.page.goto('about:blank')));await restart()
 const restored=await open('cabin-aid-restored',p.id);await restored.wait((me,w)=>me.body[3].bandaged&&roadCount(car(w))===0,'actual restart retained dressing and released seats')
 assert.equal(units(),count-1);assert.ok(!read().players[h.id].vital.job);assert.ok(verify(read().store))
 console.log('ROTLINE_ACTUAL_CABIN_AID '+JSON.stringify({vehicle:v.id,livePeers:3,helperSeat:2,patientSeat:0,privateRefusal:true,observerNoIncoming:true,realMovementCancelled: true,realMovement:distance(car(p.world),old),beltBlocked:true,actualDressing:[count,count-1],loss:[loss,0],hp:[before,after],sameSeats:true,restart:true,compact:[800,600]}))
})
