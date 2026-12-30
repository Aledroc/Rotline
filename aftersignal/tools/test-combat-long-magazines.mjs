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
Object.assign(p,{x:930,y:910});world.mobs=[];initialize(world,'browser-long-mag')
const gun=grant(world,id,'ranged_07'),old=grant(world,id,'ammo_10');p.gunId=gun.id
grant(world,id,'ammo_05',3);assert.equal(loadWeapon(world,id),'')
const spare=grant(world,id,'ammo_10');grant(world,id,'ammo_05',4)
await playtest({world,port:5288},async({open})=>{
 const view=await open('long-mag',id),page=view.page
 await page.keyboard.press('i')
 await page.locator('#kitList [data-id="'+spare.id+'"]').click()
 await page.locator('#kitDetail').filter({hasText:'0 / 20'}).waitFor()
 const before=view.receipts.length
 await page.getByRole('button',{name:'Снарядить магазин'}).click()
 await view.wait(()=>view.receipts.length>before,'снаряжение L20')
 assert.equal(view.receipts.at(-1).code,'OK')
 await view.wait(()=>view.inventory.items.find(v=>v.id===spare.id)?.magRounds===4,'четыре патрона L')
 await page.locator('#kitDetail').filter({hasText:'4 / 20'}).waitFor()
 await view.shot('long-mag-packed')
 await page.keyboard.press('i')
 await page.locator('#bag').filter({hasText:'Дозор 3 / 4'}).waitFor()
 await page.keyboard.press('r')
 await view.wait(p=>p.ammo===5&&p.weaponReserve===2,'смена L20')
 await page.keyboard.press('i')
 await view.wait(()=>view.inventory.items.find(v=>v.id===old.id)?.magRounds===2,'снятый L20 сохранил патроны')
 await page.locator('#kitList [data-id="'+old.id+'"]').click()
 await page.locator('#kitDetail').filter({hasText:'2 / 20'}).waitFor()
 console.log('Снаряжение L20, смена и остаток снятого магазина проверены в Chromium')
})
