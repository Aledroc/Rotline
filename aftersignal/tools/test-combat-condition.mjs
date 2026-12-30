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
Object.assign(p,{x:930,y:910})
world.mobs=[{x:936,y:910,hp:100,cool:0,stagger:1000}]
initialize(world,'browser-gun')
const gun=grant(world,id,'ranged_01')
grant(world,id,'ammo_08');grant(world,id,'ammo_01',2)
assert.equal(loadWeapon(world,id),'')
gun.jammed=true
await playtest({world,port:5266},async({open})=>{
 const view=await open('gun',id),page=view.page
 await page.locator('#task').filter({hasText:'Задержка оружия · R устранить'}).waitFor()
 await page.mouse.click(766,399)
 await view.wait(p=>p.cool>0,'щелчок')
 assert.equal(view.me.ammo,2)
 assert.equal(view.world.mobs[0].hp,100)
 await view.wait(p=>p.cool===0,'окончание щелчка')
 await page.keyboard.press('r')
 await page.locator('#task').filter({hasText:'Устранение задержки'}).waitFor()
 await view.wait(p=>!p.weaponFault,'задержка устранена')
 await page.locator('#task').filter({hasText:'Задержка оружия · R устранить'}).waitFor({state:'hidden'})
 await page.mouse.move(766,399);await page.mouse.down({button:'right'})
 await view.wait(p=>p.aiming,'прицел')
 await view.wait(p=>Math.abs(Math.atan2(Math.sin(p.aimYaw-p.weaponYaw),Math.cos(p.aimYaw-p.weaponYaw)))<.03,'ствол направлен к цели')
 await page.mouse.click(766,399)
 await view.wait((p,w)=>p.ammo===1&&w.mobs[0].hp<100,'попадание после устранения')
 console.log('Задержка, подсказка, устранение клавишей R и выстрел проверены в игре')
})
