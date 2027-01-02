import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {bodyMudFixture} from '../tests/body-mud-fixture.ts'
import {distance} from '../tests/road-density-fixture.ts'
import {playtest} from './playtest.mjs'
// Actual prior saved parked clear poses on bundled OSM Vaduz. The natural
// daytime storm and every subsequent travel/stop/exit are the real game.
const ids=[randomUUID(),randomUUID()],{world,weather,a,b,road}=bodyMudFixture(ids),cases=[a,b]
const select=(w,o)=>o.key==='van'?w.sites[1]:w.roadVehicles.find(v=>v.id===o.key),band=(w,o)=>o.key==='van'?w.vehicleStatus?.bodyMudBand:w.roadVehicles.find(v=>v.id===o.key)?.bodyMudBand,raw=(w,o)=>o.key==='van'?w.store.van.bodyMud:w.roadVehicles.find(v=>v.id===o.key)?.bodyMud,driver=(w,o)=>o.key==='van'?w.driver:select(w,o).driver
const beforeCondition=[world.store.van.frontBody,road.condition]
async function zoom(a){for(let i=0;i<7;i++)await a.page.mouse.wheel(0,-100);await a.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))}
await playtest({world,port:5487,production:true},async({open,read,restart})=>{
 const views=[await open('q12-mud-van',ids[0]),await open('q12-mud-road',ids[1])]
 await views[0].wait((_,w)=>w.players[ids[1]].online&&cases.every(o=>band(w,o)===undefined),'actual two clean native bodies')
 const results=[]
 for(const [i,o] of cases.entries()){
  const view=views[i],peer=views[1-i],page=view.page;await page.bringToFront();await zoom(view)
  // The actual body is visible and clean before trusted E/held driving.
  await view.shot('actual-q12-mud-'+o.kind+'-clean');await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await page.keyboard.press('e');await view.wait((_,w)=>driver(w,o)===o.id,'actual driver '+o.kind)
  const start={...select(view.world,o)},startTick=view.world.t
  await page.keyboard.down(o.route.key)
  let first
  try{
   await view.wait((_,w)=>band(w,o)===1,'first actual moving mud band '+o.kind,10000);first={tick:view.world.t,metres:distance(select(view.world,o),start)}
   await view.wait((_,w)=>band(w,o)===2&&distance(select(w,o),start)>=4,'second actual muddy distance band '+o.kind,15000)
  }finally{await page.keyboard.up(o.route.key)}
  await view.wait((_,w)=>Math.abs(select(w,o).speed??0)<.04,'actual stopped muddy vehicle '+o.kind,10000)
  await peer.wait((_,w)=>band(w,o)===2&&Math.abs(select(w,o).speed??0)<.04,'actual shared muddy status '+o.kind)
  const parked={...select(view.world,o)},stop={x:parked.x,y:parked.y,yaw:parked.yaw},travel=distance(start,parked);assert(travel>=4&&first.metres>=.90&&first.metres<4)
  const publicVehicle=o.key==='van'?view.world.vehicleStatus:select(view.world,o);assert(!('bodyMud' in publicVehicle),'internal fractional mud not transmitted')
  await view.shot('actual-q12-mud-'+o.kind+'-parked');await page.keyboard.press('q');await page.waitForTimeout(120);await view.shot('actual-q12-mud-'+o.kind+'-rotated')
  const t=view.world.t;await view.wait((_,w)=>w.t>=t+6&&band(w,o)===2&&distance(select(w,o),parked)<.01,'parked visual state stable')
  await page.keyboard.press('e');await view.wait((_,w)=>!driver(w,o),'actual exit and park '+o.kind)
  await view.wait(()=>Number.isFinite(raw(read(),o))&&raw(read(),o)>=4&&!driver(read(),o),'durable actual muddy park '+o.kind)
  const saved=read(),savedPose=select(saved,o);assert.deepEqual({x:savedPose.x,y:savedPose.y,yaw:savedPose.yaw},stop);assert.equal(o.key==='van'?saved.store.van.frontBody:savedPose.condition,beforeCondition[i])
  results.push({kind:o.kind,key:o.key,first,travel,raw:raw(saved,o),startTick,stopTick:view.world.t,stop,peer:true,condition:o.key==='van'?saved.store.van.frontBody:savedPose.condition})
 }
 assert(views[0].world.roadVehicles.filter(v=>v.id!==b.key).every(v=>v.bodyMudBand===undefined),'remaining actual parked bodies clean')
 await Promise.all(views.map(v=>v.page.goto('about:blank')));await restart()
 const restored=[await open('q12-mud-van-restart',ids[0]),await open('q12-mud-road-restart',ids[1])]
 for(const [i,o] of cases.entries()){
  const view=restored[i];await view.wait((_,w)=>band(w,o)===2&&distance(select(w,o),results[i].stop)<.001,'actual restored same muddy vehicle '+o.kind)
  assert.equal(raw(read(),o),results[i].raw);await view.page.bringToFront();await zoom(view);await view.shot('actual-q12-mud-'+o.kind+'-restarted')
 }
 console.log('ROTLINE_ACTUAL_Q12_MUD '+JSON.stringify({region:world.region,rain:weather.rain,results,actualTwoProfiles:true,actualRestart:true,rawPrivate:true,parkedOthersClean:true}))
})
