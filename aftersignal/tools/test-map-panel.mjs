import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID(),p=world.players[id]=spawnHero(world,'mechanic',0)
world.mobs=[];const plan=scene.plans.get(world.sites[0].plan),f=floorOf(scene,plan),spot=f.fixtures.find(x=>clear(world,x.stand))?.stand
assert.ok(spot);Object.assign(p,spot)
await playtest({world,port:5307,production:true},async({open})=>{
 const v=await open('map-panel',id,{enter:false}),page=v.page,packets=[]
 page.on('websocket',socket=>socket.on('framereceived',({payload})=>{try{const q=JSON.parse(payload.toString());if(q.directions)packets.push(q.directions)}catch{}}))
 await v.enter();await page.keyboard.press('m');const map=page.locator('#mapPanel');await map.waitFor()
 assert.equal(await map.locator('[data-map-site]').count(),world.sites.length)
 await map.locator('[data-map-site="2"]').click()
 await page.waitForFunction(()=>!document.querySelector('#mapReset').disabled)
 assert.ok(packets.some(x=>x.target===2&&x.mode==='foot'))
 await v.shot('map-native-foot')
 await map.locator('#mapCar').click();await page.locator('#mapRouteText').filter({hasText:'Фургон'}).waitFor();assert.ok(packets.some(x=>x.target===2&&x.mode==='car'))
 await map.locator('#mapReset').click();assert.equal(await map.locator('#mapReset').isDisabled(),true)
 await page.setViewportSize({width:800,height:600});await page.keyboard.press('F2');await page.waitForTimeout(100)
 assert.ok(await map.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=innerHeight+.5&&el.scrollWidth<=el.clientWidth+1}))
 await v.shot('map-native-compact')
 await map.locator('#mapFloor').click();assert.ok(await map.evaluate(el=>el.classList.contains('floor')))
 await v.shot('map-native-floor')
 await map.locator('#mapFloor').click();assert.equal(await map.evaluate(el=>el.classList.contains('floor')),false)
 await map.locator('#mapClose').click();await map.waitFor({state:'hidden'});await page.locator('#keys').waitFor()
 await page.keyboard.press('m');await map.waitFor();await page.keyboard.press('m');await map.waitFor({state:'hidden'})
 console.log('Actual native map: click destination, real existing Route foot/car replies, reset, floor map switch, mouse and physical key return, normal/large viewports')
})
