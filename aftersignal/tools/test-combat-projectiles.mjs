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
Object.assign(p,{x:930,y:910});world.mobs=[{x:934,y:910,hp:100,cool:0,stagger:1000}]
initialize(world,'browser-projectile')
const gun=grant(world,id,'ranged_09');p.gunId=gun.id
grant(world,id,'ammo_06',1);assert.equal(loadWeapon(world,id),'')
await playtest({world,port:5276},async({open})=>{
 const view=await open('projectile',id,{enter:false}),page=view.page
 let observed=false
 page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
  const packet=JSON.parse(payload.toString())
  if(packet.projectiles?.some(p=>p.kind==='arrow'))observed=true
 }))
 await view.enter()
 const player=view.me,target=view.world.mobs[0],dx=target.x-player.x,dy=target.y-player.y,k=21
 await page.mouse.click(640+k*(dx+dy),360+k*(dx-dy)/2-k*1.15)
 await view.wait((p,w)=>w.mobs[0]?.hp===64&&p.ammo===0,'попадание стрелы и расход')
 assert.ok(observed,'Клиент получил летящую стрелу')
 await view.shot('projectile-hit')
 console.log('Клиент получает полёт стрелы и видит попадание')
})
