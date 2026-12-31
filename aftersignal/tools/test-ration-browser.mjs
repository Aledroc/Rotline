import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {mass,rootOf,verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
world.mobs=[];const spot={x:1025,y:962,level:0};assert.ok(clear(world,spot))
for(const [i,id] of ids.entries()){const p=world.players[id]=spawnHero(world,'mechanic',i);Object.assign(p,spot,{x:spot.x+i*.25,food:20})}
initialize(world,'ration-browser')
const jar=grant(world,ids[0],'kitchen_12')
grant(world,ids[0],'pantry_07',2);grant(world,ids[0],'snack_01')
await playtest({world,port:5310,production:true},async({open,read})=>{
 const a=await open('ration-maker',ids[0]),b=await open('ration-partner',ids[1]);await a.page.bringToFront()
 await a.page.keyboard.press('i');await a.page.locator('#kitList .line').first().waitFor()
 await a.page.locator('#kit nav [data-rail="3"]').click();await a.page.locator('[data-id="ration"]').click()
 await a.page.locator('#kitUse:enabled').waitFor();await a.shot('ration-recipe');await a.page.locator('#kitUse').click()
 await a.wait(()=>a.inventory?.items.some(v=>v.id===jar.id&&v.ration===2)&&!a.inventory.work,'two real portions packed',10000)
 await a.page.locator('#kit nav [data-rail="0"]').click();await a.page.locator('[data-id="'+jar.id+'"]').click()
 assert.match(await a.page.locator('#kitDetail').textContent(),/2 \/ 2/)
 assert.ok(!(await a.page.locator('#kitDetail button').filter({hasText:'Набрать из крана'}).count()))
 const before=a.me.food;await a.page.locator('#kitUse').click()
 await a.wait(p=>p.food>=before+23&&a.inventory?.items.some(v=>v.id===jar.id&&v.ration===1),'real first portion')
 await a.shot('ration-one-left')
 await a.page.locator('#kitDetail button').filter({hasText:'На землю'}).click();await a.wait(()=>rootOf(read().store,read().store.items[jar.id]).kind==='ground','same jar dropped')
 await a.page.keyboard.press('i');await b.page.bringToFront();await b.page.keyboard.press('i');await b.page.locator('#kitList .line').first().waitFor()
 await b.page.locator('#kit nav [data-rail="1"]').click();await b.page.locator('[data-id="'+jar.id+'"]').click();await b.page.locator('#kitUse').click()
 await b.wait(()=>b.inventory?.items.some(v=>v.id===jar.id&&v.ration===1)&&!b.inventory.work,'partner retrieves exact jar')
 await b.page.locator('#kit nav [data-rail="0"]').click();await b.page.locator('[data-id="'+jar.id+'"]').click();const food=b.me.food;await b.page.locator('#kitUse').click()
 await b.wait(p=>p.food>=food+23&&b.inventory?.items.some(v=>v.id===jar.id&&!v.ration),'last portion leaves empty original container')
 const saved=read();assert.ok(saved.store.items[jar.id]);assert.equal(mass(saved.store,saved.store.items[jar.id]),310);assert.equal(rootOf(saved.store,saved.store.items[jar.id]).owner,ids[1]);assert.ok(verify(saved.store))
 await b.shot('ration-empty-jar');console.log('Actual two profiles: timed packed food recipe, first of two real portions, transfer of identical jar, partner consumes final portion; 310g empty jar remains.')
})
