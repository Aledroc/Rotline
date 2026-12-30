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
world.mobs=[{x:932,y:910,hp:100,cool:0,stagger:1000}]
initialize(world,'browser-ammo')
const gun=grant(world,id,'ranged_01')
grant(world,id,'ammo_08');grant(world,id,'ammo_01',2)
assert.equal(arm(world,id,gun),'')
refresh(world,id)
await playtest({world,port:5268},async({open})=>{
 const view=await open('ammo',id),page=view.page
 await page.locator('#bag').filter({hasText:'патронник пуст'}).waitFor()
 await page.mouse.click(682,357)
 await view.wait(p=>p.cool>0,'пустой спуск')
 assert.equal(view.me.ammo,0)
 assert.equal(view.world.mobs[0].hp,100)
 await page.locator('#task').filter({hasText:'Пустой патронник · R зарядить'}).waitFor()
 await view.wait(p=>p.cool===0,'готовность к перезарядке')
 await page.keyboard.press('r')
 await view.wait(p=>p.ammo===2&&p.chamber&&!p.reloading,'заряжено')
 await page.locator('#bag').filter({hasText:'патронник заряжен'}).waitFor()
 await page.locator('#task').filter({hasText:'Пустой патронник · R зарядить'}).waitFor({state:'hidden'})
 await page.mouse.click(682,357)
 await view.wait((p,w)=>p.ammo===1&&w.mobs[0].hp<100,'попадание')
 console.log('Пустой спуск, подсказка, перезарядка и попадание проверены в игре')
})
