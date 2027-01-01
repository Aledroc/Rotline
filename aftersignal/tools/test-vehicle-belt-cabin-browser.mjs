import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {gripFixture} from '../tests/vehicle-grip-fixture.ts'
import {roadDoorPoint} from '../worldgen/road-control.ts'
import {clear,interaction,visible} from '../sim.ts'
import {playtest} from './playtest.mjs'
// Supplementary visual proof only: same already-verified native gameplay
// restraint, actual open mapped road, correct camera direction (Q decrements).
const ids=[randomUUID(),randomUUID()],f=gripFixture(ids,false),{world,v}=f,q=world.players[ids[1]],door=roadDoorPoint(v,1);Object.assign(q,door,{track:undefined});assert.ok(clear(world,q)&&visible(world,q,v,false));assert.match(interaction(world,ids[1]).label,/Сесть пассажиром/);world.players[ids[0]].profile.look.topColor=3;q.profile.look.topColor=8
await playtest({world,port:5426,production:true},async({open})=>{
 const a=await open('belt-road-cabin-driver',ids[0]),b=await open('belt-road-cabin-peer',ids[1]),car=w=>w.roadVehicles.find(x=>x.id===v.id)
 for(const [x,seat,label] of [[a,'driver','Сесть за руль'],[b,'passenger','Сесть пассажиром']]){await x.page.bringToFront();await x.page.locator('#use').filter({hasText:label}).waitFor();await x.page.keyboard.press('e');await x.wait((p,w)=>car(w)[seat]===x.id,'actual same occupied native road cabin')}
 await a.page.bringToFront();await a.page.keyboard.press('v');await a.page.locator('[data-quick="vehicle-belt"][aria-disabled="false"]').click();await a.wait(p=>p.vehicleBelt?.seat===0&&!p.vehicleBeltWork,'actual driver restraint');await b.wait((p,w)=>w.players[a.id].vehicleBelt?.seat===0&&!p.vehicleBelt,'actual unrestrained passenger')
 await a.page.mouse.move(640,360);for(let n=0;n<7;n++)await a.page.mouse.wheel(0,-120)
 const score=k=>Math.cos(v.yaw+Math.PI/4-k*Math.PI/2),front=[0,1,2,3].sort((x,y)=>score(y)-score(x))[0];for(let i=0;i<front;i++)await a.page.keyboard.press('q');await a.page.waitForTimeout(220);await a.shot('actual-belt-road-front-two-seats');await a.page.keyboard.press('q');await a.page.waitForTimeout(180);await a.shot('actual-belt-road-side-two-seats');console.log('ROTLINE_ACTUAL_BELT_CABIN '+JSON.stringify({road:f.road,vehicle:v.id,actualDriverSecured:true,actualPassengerUnsecured:true,correctedCameraSteps:front}))
})
