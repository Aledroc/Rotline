import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant,refresh} from '../inventory/actors.ts'
import {arm} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),id=randomUUID()
const p=world.players[id]=spawnHero(world,'mechanic')
Object.assign(p,{x:930,y:910})
world.mobs=[{x:931.2,y:910,hp:100,cool:0,stagger:1000}]
initialize(world,'browser-melee')
const bat=grant(world,id,'melee_02')
assert.equal(arm(world,id,bat),'')
refresh(world,id)
await playtest({world,port:5270},async({open})=>{
 const view=await open('melee',id),page=view.page
 await page.locator('#task').filter({hasText:'В руках · Бита'}).waitFor()
 await page.mouse.click(665,348)
 await view.wait(p=>p.swing,'замах')
 assert.equal(view.me.swing.weaponDef,'melee_02')
 assert.equal(view.world.mobs[0].hp,100)
 await view.shot('melee-windup')
 await view.wait((p,w)=>w.mobs[0].hp===73,'попадание')
 assert.ok(view.me.energy<100)
 await view.wait(p=>!p.swing,'возврат стойки')
 assert.equal(view.world.mobs[0].hp,73)
 console.log('Замах, попадание биты, расход сил и возврат стойки проверены в игре')
})
