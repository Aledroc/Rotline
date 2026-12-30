import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {action,district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
const p=world.players[id]=spawnHero(world,'mechanic')
Object.assign(p,{x:930,y:910});world.mobs=[{x:931.6,y:910,hp:100,cool:0,stagger:1000}]
initialize(world,'browser-arrow-recovery')
const gun=grant(world,id,'ranged_09');p.gunId=gun.id
grant(world,id,'ammo_06',1);assert.equal(loadWeapon(world,id),'')
const random=Math.random
try{Math.random=()=>.1;action(world,id,'hit',{x:1,y:0})}finally{Math.random=random}
assert.equal(world.projectiles[0].recoverable,true)
await playtest({world,port:5278},async({open,read})=>{
 const view=await open('arrow-recovery',id)
 await view.wait((p,w)=>w.drops.some(d=>d.definitionId==='ammo_06'),'стрела на земле')
 await view.page.keyboard.press('i')
 await view.page.locator('#kitList .line').first().waitFor()
 await view.page.keyboard.press('x')
 await view.wait(()=>view.inventory?.items.some(v=>v.definitionId==='ammo_06'),'стрела в обыске')
 const arrow=view.inventory.items.find(v=>v.definitionId==='ammo_06')
 await view.page.locator('#kitList [data-id="'+arrow.id+'"]').click()
 const n=view.receipts.length
 await view.page.locator('#kitUse').click()
 await view.wait(()=>view.receipts.length>n,'подбор стрелы')
 assert.equal(view.receipts.at(-1).code,'OK')
 await view.wait(p=>p.bag.ammo_06===1,'стрела в сумке')
 assert.equal(Object.values(read().store.items).filter(v=>v.definitionId==='ammo_06').reduce((n,v)=>n+v.count,0),1)
 await view.shot('arrow-recovered')
 console.log('Стрелу можно подобрать через игровой инвентарь')
})
