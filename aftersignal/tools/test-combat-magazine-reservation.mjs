import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),ids=[randomUUID(),randomUUID()]
for(const [n,id] of ids.entries()){
 world.players[id]=spawnHero(world,'mechanic')
 Object.assign(world.players[id],{x:930,y:910+n*2})
}
world.mobs=[];initialize(world,'browser-magazine-reserve')
const mags=[]
for(const [n,id] of ids.entries()){
 grant(world,id,'ranged_01');const old=grant(world,id,'ammo_08')
 grant(world,id,'ammo_01',3);assert.equal(loadWeapon(world,id),'')
 const spare=n?grant(world,id,'ammo_08'):undefined
 grant(world,id,'ammo_01',12);mags.push({old,spare})
}
await playtest({world,port:5282},async({open,read})=>{
 const a=await open('no-spare',ids[0]),b=await open('spare',ids[1])
 await a.page.keyboard.press('r')
 await a.page.locator('#task').filter({hasText:'Нужен запасной: Магазин C12'}).waitFor()
 await a.shot('magazine-no-spare')
 assert.equal(a.me.ammo,3);assert.equal(a.me.reloading,false)
 await b.page.keyboard.press('r')
 await b.wait(p=>p.reloading,'смена магазина началась')
 await b.wait(p=>p.ammo===13&&p.chamber&&!p.reloading,'смена магазина завершена')
 const until=Date.now()+5000
 while(Date.now()<until&&read().store.items[mags[1].spare.id].parent!=='p/'+ids[1]+'/loaded')await b.page.waitForTimeout(100)
 const saved=read().store.items
 assert.equal(saved[mags[1].spare.id].parent,'p/'+ids[1]+'/loaded')
 assert.notEqual(saved[mags[1].old.id].parent,'p/'+ids[1]+'/loaded')
 await b.shot('magazine-reservation')
 console.log('Два игрока: отказ без запасного и смена выбранного магазина проверены в Chromium')
})
