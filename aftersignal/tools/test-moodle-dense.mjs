import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID(),p=world.players[id]=spawnHero(world,'mechanic'),spot={x:1025,y:962,level:0}
world.mobs=[];assert.ok(clear(world,spot));Object.assign(p,spot,{hp:70,water:17,food:20,energy:22,alertness:18,panic:78,morale:18,cleanliness:67});p.vital.cold=82;p.vital.wet=88;p.body[3].pain=52
await playtest({world,port:5309,production:true,viewport:{width:800,height:600}},async({open})=>{
 const v=await open('dense-moodles',id,{large:true}),page=v.page,m=page.locator('.moodle')
 await m.first().waitFor();assert.ok(await m.count()>=9)
 assert.equal(await page.locator('#fieldVitals').getAttribute('data-dense'),'true')
 assert.ok(await m.evaluateAll(rows=>rows.every(x=>{const r=x.getBoundingClientRect();return r.right<=innerWidth+.5&&r.left>innerWidth*.65&&r.top>=0&&r.bottom<innerHeight*.65})))
 await page.locator('[data-moodle=panic]').hover();await v.shot('moodles-dense')
 await page.locator('[data-moodle=pain]').click();await page.locator('#health[open]').waitFor()
 console.log('Actual dense moodles: at least nine real needs/statuses, compact two-column upper-right stack; hover and health click')
})
