import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {createServer} from 'node:http'
import {playtest} from './playtest.mjs'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'

// Keep the provider stalled until the actual player has moved. The isolated
// test server cannot use public Overpass or real player saves.
let requests=0
const source=createServer(req=>{req.resume();requests++})
source.listen(0,'127.0.0.1')
await once(source,'listening')
process.env.ROTLINE_OSM_ENDPOINT='http://127.0.0.1:'+source.address().port+'/api/interpreter'
delete process.env.ROTLINE_OSM_CACHE
try{
 const world=district('training',buildScene('training'))
 await playtest({world,production:true,port:5369},async({open})=>{
  const a=await open('fast-spawn',randomUUID(),{enter:false}),p=a.page
  await p.locator('#choose').click()
  await p.locator('#search').fill('48.505,44.4741')
  await p.locator('#search').press('Enter')
  const start=p.locator('#fastSpawn')
  await start.waitFor()
  await p.locator('#place').filter({hasText:'48.505'}).waitFor()
  for(let n=0;n<100&&!requests;n++)await delay(50)
  assert.ok(requests,'Overpass must be pending before spawn')
  assert.match(await start.innerText(),/модел/i)
  await a.shot('spawn-map')
  await p.setViewportSize({width:800,height:600})
  await p.keyboard.press('F2')
  await p.locator('body.large').waitFor()
  await start.scrollIntoViewIfNeeded()
  await a.shot('spawn-map-compact')
  const t=performance.now()
  await start.click()
  await p.locator('#task').waitFor()
  await a.wait((m,w)=>m.online&&w.geo?.id===w.region,'вход в район')
  const ms=Math.round(performance.now()-t)
  assert.match(a.world.region,/^48\.505,44\.4741~(city|rural)$/)
  assert.equal(await p.evaluate(()=>localStorage.getItem('district')),a.world.region)
  const {x,y}=a.me
  await p.keyboard.down('w')
  try{await a.wait(m=>Math.hypot(m.x-x,m.y-y)>.4,'движение героя')}
  finally{await p.keyboard.up('w')}
  await a.shot('spawn-game-compact')
  await p.setViewportSize({width:1280,height:720})
  await p.keyboard.press('F2')
  await p.locator('body:not(.large)').waitFor()
  await a.shot('spawn-game')
  console.log({region:a.world.region,ms,requests,moved:Math.hypot(a.me.x-x,a.me.y-y)})
 })
}finally{
 source.closeAllConnections()
 source.close()
}
