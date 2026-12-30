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
Object.assign(p,{x:930,y:910});world.mobs=[];initialize(world,'browser-magazine-content')
grant(world,id,'ranged_01');const old=grant(world,id,'ammo_08')
grant(world,id,'ammo_01',3);assert.equal(loadWeapon(world,id),'')
const spare=grant(world,id,'ammo_08');grant(world,id,'ammo_01',4)
await playtest({world,port:5285},async({open})=>{
 const view=await open('magazine-content',id),page=view.page
 await page.keyboard.press('i')
 await page.locator('#kitList [data-id="'+spare.id+'"]').click()
 await page.locator('#kitDetail').filter({hasText:'0 / 12'}).waitFor()
 const before=view.receipts.length
 await page.getByRole('button',{name:'Снарядить магазин'}).click()
 await view.wait(()=>view.receipts.length>before,'снаряжение магазина')
 assert.equal(view.receipts.at(-1).code,'OK')
 await view.wait(()=>view.inventory.items.find(v=>v.id===spare.id)?.magRounds===4,'четыре патрона в магазине')
 await page.locator('#kitDetail').filter({hasText:'4 / 12'}).waitFor()
 assert.equal(await page.getByRole('button',{name:'Разобрать вещь'}).count(),0)
 await view.shot('magazine-packed')
 await page.keyboard.press('i')
 await page.locator('#bag').filter({hasText:'Искра 3 / 4'}).waitFor()
 await page.keyboard.press('r')
 await view.wait(p=>p.ammo===5&&!p.reloading,'установка снаряжённого магазина')
 await page.keyboard.press('i')
 await view.wait(()=>view.inventory.items.find(v=>v.id===old.id)?.magRounds===2,'старый магазин сохранил патроны')
 await page.locator('#kitList [data-id="'+old.id+'"]').click()
 await page.locator('#kitDetail').filter({hasText:'2 / 12'}).waitFor()
 const beforeEmpty=view.receipts.length
 await page.getByRole('button',{name:'Извлечь патроны'}).click()
 await view.wait(()=>view.receipts.length>beforeEmpty,'разрядка магазина')
 assert.equal(view.receipts.at(-1).code,'OK')
 await view.wait(()=>!view.inventory.items.find(v=>v.id===old.id)?.magRounds,'магазин опустел')
 console.log('Снаряжение, смена и разрядка отдельных магазинов проверены в Chromium')
})
