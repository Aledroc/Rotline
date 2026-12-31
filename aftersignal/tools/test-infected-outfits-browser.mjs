import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {followStock} from '../infected/origin.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID(),p=world.players[id]=spawnHero(world,'mechanic')
Object.assign(p,{x:930,y:910,level:0});readyActor(world,id)
const roles=['resident','shopper','visitor','medical','patient','technician','officer'],positions=[]
for(let radius=2.8;radius<6;radius+=.7)for(let n=0;n<16;n++){
 const a=n*Math.PI/8,point={x:p.x+Math.cos(a)*radius,y:p.y+Math.sin(a)*radius,level:0}
 if(clear(world,point)&&visible(world,p,point)&&positions.every(v=>Math.hypot(v.x-point.x,v.y-point.y)>1.65))positions.push(point)
}
assert.ok(positions.length>=roles.length)
world.mobs=world.mobs.slice(0,roles.length)
for(const [i,m] of world.mobs.entries()){Object.assign(m,positions[i],{form:'ordinary',origin:roles[i],hp:100,stagger:1000});if(m.lootRoot)followStock(world,m)}
await playtest({world,port:5364,production:true},async({open})=>{
 const v=await open('origin-outfits',id),page=v.page;await page.bringToFront()
 await v.wait((_,w)=>roles.every(origin=>w.mobs.some(m=>m.origin===origin&&m.form==='ordinary')),'all origins live at same form')
 await page.mouse.move(640,350);for(let n=0;n<7;n++)await page.mouse.wheel(0,-100);await page.waitForTimeout(100)
 await v.shot('infected-origin-outfits')
 await page.keyboard.press('x');await page.waitForTimeout(100);await v.shot('infected-origin-outfits-rotated')
 console.log('Seven actual persisted origin roles on the same ordinary movement rig, native live scene at maximum player-accessible zoom and rotated camera.')
})
