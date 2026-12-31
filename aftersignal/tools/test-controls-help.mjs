import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID();world.mobs=[]
const p=world.players[id]=spawnHero(world,'mechanic',0);const spot={x:1025,y:962,level:0};assert.ok(clear(world,spot));Object.assign(p,spot)
await playtest({world,port:5284,viewport:{width:1280,height:720}},async({open})=>{
 const v=await open('controls-help',id),page=v.page;await page.bringToFront()
 const panel=page.locator('#keys'),button=page.locator('#openControls'),dialog=page.locator('#controlsWindow');const bounds=await panel.boundingBox();assert.ok(bounds.height<155&&bounds.width<310)
 await page.keyboard.down('w');await v.wait(me=>Math.hypot(me.x-spot.x,me.y-spot.y)>.15,'initial actual movement')
 await page.keyboard.press('F1');await dialog.waitFor();await page.waitForTimeout(300)
 const x=v.me.x,y=v.me.y,t=v.world.t;await page.keyboard.press('e');await page.keyboard.press('g');await page.waitForTimeout(350)
 assert.ok(Math.hypot(v.me.x-x,v.me.y-y)<.09,'held W must stop during help');assert.ok(v.world.t>t+3,'world does not pause');assert.equal(await page.locator('#actions').isVisible(),false)
 assert.equal(await button.getAttribute('aria-expanded'),'true');assert.match(await dialog.innerText(),/Передвижение/)
 await v.shot('controls-normal');await page.setViewportSize({width:800,height:600});await page.keyboard.press('F2')
 await page.waitForTimeout(100);assert.ok(await page.evaluate(()=>{const d=document.querySelector('#controlsWindow'),r=d.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5&&d.scrollWidth<=d.clientWidth+1}))
 await v.shot('controls-large');await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});await page.keyboard.up('w');await page.waitForTimeout(250)
 assert.ok(Math.hypot(v.me.x-x,v.me.y-y)<.12,'closing help does not replay held input');assert.equal(await button.getAttribute('aria-expanded'),'false')
 await button.click();await dialog.waitFor();await page.locator('#closeControls').click();await dialog.waitFor({state:'hidden'})
 await page.keyboard.down('w');await v.wait(me=>Math.hypot(me.x-x,me.y-y)>.15,'fresh input after close');await page.keyboard.up('w')
 console.log('Actual controls help: compact HUD, real held movement stopped, no E while modal, world continued, small/large layout, explicit close and fresh input')
})
