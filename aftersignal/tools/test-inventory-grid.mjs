import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID(),p=world.players[id]=spawnHero(world,'mechanic'),spot={x:1025,y:962,level:0}
world.mobs=[];assert.ok(clear(world,spot));Object.assign(p,spot);initialize(world,'inventory-grid')
grant(world,id,'salvage_01',3);grant(world,id,'salvage_02',1);grant(world,id,'salvage_03')
await playtest({world,port:5305,production:true},async({open})=>{
 const v=await open('inventory-grid',id),page=v.page
 await page.keyboard.press('i');await page.locator('#kitList .line').first().waitFor()
 const first=page.locator('#kitList .line').first(),selected=()=>page.locator('#kitList .line.selected').getAttribute('data-id')
 await first.click();const initial=await selected()
 await page.keyboard.press('ArrowRight');assert.notEqual(await selected(),initial)
 await page.keyboard.press('ArrowLeft');assert.equal(await selected(),initial)
 const boxes=await page.locator('#kitList .line').evaluateAll(rows=>rows.slice(0,8).map(x=>({x:x.offsetLeft,y:x.offsetTop})))
 assert.ok(new Set(boxes.map(b=>b.x)).size>=2,'cards actually laid out in columns')
 assert.ok(await page.locator('#kitDetail .subject .sprite').evaluate(el=>getComputedStyle(el).backgroundSize==='2000% 2000%'),'detail atlas crop correct')
 await v.shot('inventory-card-grid')
 await page.locator('#kit nav [data-rail="3"]').click()
 await page.locator('#kitList .recipe-card').first().waitFor()
 assert.equal(await page.locator('#kitList .recipe-card').count(),8)
 await page.locator('#kitList .recipe-card').filter({hasText:'Сшить штору'}).click();assert.equal(await page.locator('#kitUse').isEnabled(),true)
 assert.ok(await page.locator('#kitList .recipe-card .sprite').count()===8)
 await v.shot('recipe-card-grid')
 await page.setViewportSize({width:800,height:600});await page.keyboard.press('F2');await page.waitForTimeout(100)
 assert.ok(await page.evaluate(()=>[...document.querySelectorAll('#kit .rail')].every(x=>{const r=x.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5&&x.scrollWidth<=x.clientWidth+1})))
 await v.shot('recipe-card-compact')
 await page.keyboard.press('Escape');await page.locator('#kit').waitFor({state:'hidden'})
 console.log('Actual inventory: visual atlas card grid, spatial keyboard selection, recipe icons and real ready action, compact large layout, close to same game')
})
