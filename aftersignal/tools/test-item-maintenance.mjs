import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant} from '../inventory/actors.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),id=randomUUID()
const p=world.players[id]=spawnHero(world,'mechanic')
Object.assign(p,{x:930,y:910});world.mobs=[];initialize(world,'browser-maintenance')
const gun=grant(world,id,'ranged_01'),tool=grant(world,id,'tools_02'),kit=grant(world,id,'utility_09')
gun.durability=20;gun.dirt=40
await playtest({world,port:5284},async({open,read})=>{
 const view=await open('maintenance',id),page=view.page
 await page.keyboard.press('i')
 await page.locator('#kitList .line').first().waitFor()
 await view.wait(()=>view.inventory?.items.some(v=>v.id===gun.id),'снаряжение')
 const choose=async item=>page.locator('#kitList [data-id="'+item.id+'"]').click()
 const use=async item=>{
  await choose(item)
  await page.locator('#kitOther').selectOption(gun.id)
  const n=view.receipts.length
  await page.locator('#kitUse').click()
  await view.wait(()=>view.receipts.length>n,'результат обслуживания')
  assert.equal(view.receipts.at(-1).code,'OK')
  await view.wait(()=>view.inventory.rev>=view.receipts.at(-1).state&&!view.inventory.work,'обновление инвентаря')
 }
 await use(tool)
 await view.wait(()=>view.inventory.items.find(v=>v.id===gun.id)?.durability===28,'отремонтированная вещь')
 await choose(gun)
 await page.locator('#kitDetail').filter({hasText:'28 / 95%'}).waitFor()
 await view.shot('maintenance-repair')
 await use(kit)
 await view.wait(()=>view.inventory.items.find(v=>v.id===gun.id)?.dirt===0,'очищенное оружие')
 await choose(gun)
 assert.equal(view.inventory.items.find(v=>v.id===gun.id).maxDurability,95)
 assert.equal(read().store.items[gun.id].dirt,0)
 await view.shot('maintenance-clean')
 console.log('Ремонт, предел прочности и очистка доступны через инвентарь')
})
