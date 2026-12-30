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
Object.assign(p,{x:930,y:910});world.mobs=[];initialize(world,'browser-rifle-clip')
const gun=grant(world,id,'ranged_06');p.gunId=gun.id
grant(world,id,'ammo_03',3)
for(let n=0;n<3;n++)assert.equal(loadWeapon(world,id),'')
const clip=grant(world,id,'ammo_11');grant(world,id,'ammo_03',4)
await playtest({world,port:5290},async({open})=>{
 const view=await open('rifle-clip',id),page=view.page
 await page.keyboard.press('i')
 await page.locator('#kitList [data-id="'+clip.id+'"]').click()
 await page.locator('#kitDetail').filter({hasText:'0 / 5'}).waitFor()
 const before=view.receipts.length
 await page.getByRole('button',{name:'Снарядить обойму'}).click()
 await view.wait(()=>view.receipts.length>before,'снаряжение обоймы')
 assert.equal(view.receipts.at(-1).code,'OK')
 await view.wait(()=>view.inventory.items.find(v=>v.id===clip.id)?.magRounds===4,'четыре патрона R')
 await page.locator('#kitDetail').filter({hasText:'4 / 5'}).waitFor()
 await view.shot('rifle-clip-packed')
 await page.keyboard.press('i')
 await page.locator('#bag').filter({hasText:'Егерь 3 / 4'}).waitFor()
 await page.keyboard.press('r')
 await view.wait(p=>p.ammo===5&&p.weaponReserve===2,'частичная загрузка')
 assert.equal(view.me.inserted,false)
 await page.keyboard.press('i')
 await view.wait(()=>view.inventory.items.find(v=>v.id===clip.id)?.magRounds===2,'обойма сохранила два патрона')
 await page.locator('#kitList [data-id="'+clip.id+'"]').click()
 await page.locator('#kitDetail').filter({hasText:'2 / 5'}).waitFor()
 const emptied=view.receipts.length
 await page.getByRole('button',{name:'Извлечь патроны'}).click()
 await view.wait(()=>view.receipts.length>emptied,'разрядка обоймы')
 assert.equal(view.receipts.at(-1).code,'OK')
 await view.wait(()=>!view.inventory.items.find(v=>v.id===clip.id)?.magRounds,'обойма пуста')
 console.log('Снаряжение и частичная загрузка обоймой R5 проверены в Chromium')
})
