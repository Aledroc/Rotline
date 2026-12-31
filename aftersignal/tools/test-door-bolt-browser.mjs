import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {pointOf,change} from '../worldgen/scene.ts'
import {offset} from '../worldgen/shape.ts'
import {initialize} from '../inventory/state.ts'
import {grant} from '../inventory/actors.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
world.mobs=[]
const plan=scene.plans.get(world.sites[0].plan),door=plan.walls.find(x=>x.kind==='door'&&x.id!==plan.entry),mid=pointOf(door)
const p=world.players[id]=spawnHero(world,'mechanic'),spot={...offset(mid,door.normal,-.9),level:0}
assert.ok(clear(world,spot));Object.assign(p,spot)
initialize(world,'bolt-game');change(world,door.id,{open:false})
const tool=grant(world,id,'tools_02'),materials=['salvage_11','build_09','build_07'].map((key,i)=>grant(world,id,key,i===2?4:1))
await playtest({world,port:5308,production:true},async({open,read})=>{
 const v=await open('bolt-builder',id),page=v.page
 const menu=await v.hold();await v.shot('bolt-context');await menu.filter({hasText:'Установить засов'}).first().click()
 await v.wait(p=>p.job?.op==='install-door-bolt','actual timed bolt work')
 await v.shot('bolt-work')
 await v.wait((p,w)=>w.geo.changes[door.id]?.strength===60&&!p.job,'real door reinforced',14000)
 const save=read();assert.equal(save.geo.changes[door.id].strength,60);assert.ok(materials.every(v=>!save.store.items[v.id]));assert.ok(save.store.items[tool.id])
 await page.keyboard.press('q');await page.keyboard.press('q');await page.mouse.move(640,350);for(let i=0;i<5;i++)await page.mouse.wheel(0,-100)
 await v.shot('bolt-world')
 console.log('Actual context GUI: 10-second bolt, real shared door +60 strength, three physical materials consumed, screwdriver retained and native door art.')
})
