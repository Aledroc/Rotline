import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
const p=world.players[id]=spawnHero(world,'mechanic')
Object.assign(p,{x:930,y:910})
world.mobs=[{x:932,y:910,hp:200,cool:0,stagger:1000}]
initialize(world,'browser-pellets')
const gun=grant(world,id,'ranged_03');p.gunId=gun.id
grant(world,id,'ammo_04',2);assert.equal(loadWeapon(world,id),'')
await playtest({world,port:5274},async({open})=>{
 const view=await open('pellets',id,{enter:false}),page=view.page
 await view.enter()
 const player=view.me,target=view.world.mobs[0],dx=target.x-player.x,dy=target.y-player.y,k=21
 await page.mouse.click(640+k*(dx+dy),360+k*(dx-dy)/2-k*1.15)
 await view.wait((p,w)=>w.mobs[0]?.hp===120&&p.ammo===1,'урон дроби и расход патрона')
 await view.shot('shotgun-pellets')
 console.log('Дробовик расходует один патрон и наносит совокупный урон десяти дробин')
})
