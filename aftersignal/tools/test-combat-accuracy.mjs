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
Object.assign(p,{x:930,y:910});world.mobs=[{x:931.6,y:910,hp:100,cool:0,stagger:1000}]
initialize(world,'browser-aim')
grant(world,id,'ranged_01');grant(world,id,'ammo_08');grant(world,id,'ammo_01',2)
assert.equal(loadWeapon(world,id),'')
await playtest({world,port:5280},async({open})=>{
 const view=await open('aim',id),page=view.page
 const hip=view.me.weaponSpread
 await page.mouse.move(720,350)
 await page.mouse.down({button:'right'})
 await view.wait(p=>p.aiming&&p.weaponSpread<hip,'серверный режим прицела')
 await page.locator('#task').filter({hasText:'Прицел · разброс'}).waitFor()
 const difference=p=>Math.abs(Math.atan2(Math.sin(p.aimYaw-p.weaponYaw),Math.cos(p.aimYaw-p.weaponYaw)))
 await view.wait(p=>difference(p)<.03,'ствол вышел на линию')
 await view.shot('aim-cone')
 await page.mouse.move(560,350)
 await view.wait(p=>difference(p)>.3,'ствол отстаёт при развороте')
 await view.shot('aim-turning')
 await view.wait(p=>difference(p)<.03,'ствол завершил разворот')
 await page.mouse.up({button:'right'})
 await view.wait(p=>!p.aiming,'отпущен прицел')
 await page.mouse.down({button:'right'})
 await view.wait(p=>p.aiming,'прицел повторно')
 await page.keyboard.press('i')
 await view.wait(p=>!p.aiming,'прицел сброшен при открытии инвентаря')
 await page.mouse.up({button:'right'})
 await view.shot('aim-cleared')
 console.log('ПКМ включает прицел, показывает конус и сбрасывается при открытии панели')
})
