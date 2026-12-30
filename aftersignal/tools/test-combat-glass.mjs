import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {paneFixture} from '../tests/glass-fixture.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
const p=world.players[id]=spawnHero(world,'mechanic')
const fixture=paneFixture(world,scene,'window')
Object.assign(p,fixture.from)
world.mobs=[{...fixture.to,hp:100,cool:0,stagger:1000}]
initialize(world,'browser-glass')
grant(world,id,'ranged_01');grant(world,id,'ammo_08');grant(world,id,'ammo_01',3)
assert.equal(loadWeapon(world,id),'')
await playtest({world,port:5272},async({open})=>{
 const view=await open('glass',id,{enter:false}),page=view.page,glass=new Set()
 page.on('websocket',socket=>socket.on('framereceived',({payload})=>{
  const packet=JSON.parse(payload.toString())
  for(const event of packet.events??[])if(event.type==='glass')glass.add(event.seq)
 }))
 await view.enter()
 const click=async()=>{
  const p=view.me,z=view.world.mobs[0],dx=z.x-p.x,dy=z.y-p.y,k=21
  await page.mouse.click(640+k*(dx+dy),360+k*(dx-dy)/2-k*1.15)
 }
 await click()
 await view.wait((p,w)=>w.geo?.changes[fixture.piece.id]?.broken&&Math.abs(w.mobs[0].hp-82.75)<1e-8,'разбитое окно и первое попадание')
 assert.equal(view.me.ammo,2)
 assert.equal(glass.size,1)
 await view.shot('glass-broken')
 await view.wait(p=>p.cool===0,'готовность к повтору')
 await click()
 await view.wait((p,w)=>Math.abs(w.mobs[0].hp-59.75)<1e-8,'попадание через разбитое окно')
 assert.equal(view.me.ammo,1)
 assert.equal(glass.size,1)
 console.log('Выстрел разбивает окно, снижает урон и не разбивает его повторно')
})
