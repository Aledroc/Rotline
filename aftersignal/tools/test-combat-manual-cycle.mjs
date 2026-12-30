import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),id=randomUUID()
const p=world.players[id]=spawnHero(world,'mechanic')
Object.assign(p,{x:930,y:910});world.mobs=[];initialize(world,'browser-manual-cycle')
const gun=grant(world,id,'ranged_04');p.gunId=gun.id
grant(world,id,'ammo_04',2);assert.equal(loadWeapon(world,id),'')
await playtest({world,port:5279},async({open})=>{
 const view=await open('manual-cycle',id),page=view.page
 await page.mouse.click(766,399)
 await view.wait(p=>p.weaponCycle==='needed','нужно дослать патрон')
 assert.equal(view.me.ammo,1)
 await page.locator('#task').filter({hasText:'Передёрните затвор · R'}).waitFor()
 await view.shot('manual-cycle-needed')
 await view.wait(p=>p.cool===0,'окончание возврата оружия')
 await page.keyboard.press('r')
 await page.locator('#task').filter({hasText:'Досылание · стойте на месте'}).waitFor()
 await view.wait(p=>p.chamber&&!p.weaponCycle,'затвор подготовлен')
 assert.equal(view.me.ammo,1)
 await page.locator('#task').filter({hasText:'Передёрните затвор · R'}).waitFor({state:'hidden'})
 await page.mouse.click(766,399)
 await view.wait(p=>p.ammo===0,'второй выстрел')
 console.log('Ручное досылание, подсказки, клавиша R и второй выстрел проверены в игре')
})
