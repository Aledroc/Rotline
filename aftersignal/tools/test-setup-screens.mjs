import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID(),p=world.players[id]=spawnHero(world,'mechanic'),spot={x:1025,y:962,level:0}
world.mobs=[];assert.ok(clear(world,spot));Object.assign(p,spot)
await playtest({world,port:5306,production:true},async({open})=>{
 const v=await open('setup-screens',id,{enter:false}),page=v.page
 const bounded=async s=>assert.ok(await page.locator(s).evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5&&el.scrollWidth<=el.clientWidth+1}),s)
 await page.locator('#enter').waitFor();assert.equal(await page.locator('.dispatch-grid button').count(),4);await v.shot('dispatch-desktop')
 await page.locator('#customize').click();await page.locator('#creator').waitFor();await bounded('#creator');await v.shot('creator-desktop');await page.locator('#exitCreator').click()
 await page.locator('#choose').click();await page.locator('#earth').waitFor();await bounded('#earth');await v.shot('earth-desktop');await page.locator('#cancel').click()
 await page.locator('#survivalRules').click();await page.locator('#rulesWindow').waitFor();await bounded('#rulesWindow');await v.shot('rules-desktop');await page.locator('#closeRules').click()
 await page.locator('#ambienceStart').click();await page.locator('#ambienceWindow').waitFor();await bounded('#ambienceWindow');await v.shot('sound-desktop');await page.locator('#ambienceClose').click()
 await page.setViewportSize({width:800,height:600});await page.locator('#scale').click();await bounded('#start .dispatch');await v.shot('dispatch-compact')
 await v.enter();await page.keyboard.press('F1');await page.locator('#controlsWindow').waitFor();await bounded('#controlsWindow');await v.shot('controls-compact')
 await page.keyboard.press('Escape');await page.locator('#controlsWindow').waitFor({state:'hidden'})
 await page.keyboard.press('F4');await page.locator('#ambienceWindow').waitFor();await bounded('#ambienceWindow');await page.locator('#ambienceClose').click()
 console.log('Actual setup screens: styled start cards, creator preview, map, rules, mixer, physical control help; 1280×720 and 800×600 large mode, native Escape and buttons')
})
