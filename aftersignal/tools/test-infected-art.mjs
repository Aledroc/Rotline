import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear,visible} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {traversable} from '../worldgen/scene.ts'
import {followStock} from '../infected/origin.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
const player=world.players[id]=spawnHero(world,'mechanic')
Object.assign(player,{x:930,y:910,level:0})
readyActor(world,id)
const forms=['ordinary','fresh','limping','heavy','crawling','caller'],positions=[]
for(let radius=3.2;radius<6;radius+=.7)for(let n=0;n<12;n++){
 const a=n*Math.PI/6,point={x:player.x+Math.cos(a)*radius,y:player.y+Math.sin(a)*radius,level:0}
 if(clear(world,point)&&visible(world,player,point)&&positions.every(p=>Math.hypot(p.x-point.x,p.y-point.y)>1.1))positions.push(point)
}
assert.ok(positions.length>=forms.length)
search:for(let radius=7;radius<=10;radius++)for(let n=0;n<16;n++){
 const a=n*Math.PI/8,point={x:player.x+Math.cos(a)*radius,y:player.y+Math.sin(a)*radius,level:0}
 if(clear(world,point)&&visible(world,player,point)&&traversable(scene,world,point,player,'walk')&&positions.every(p=>Math.hypot(p.x-point.x,p.y-point.y)>1.2)){positions[1]=point;break search}
}
world.mobs=world.mobs.slice(0,6)
for(const [i,m] of world.mobs.entries()){
 Object.assign(m,positions[i],{form:forms[i],hp:100,stagger:i===1?0:1000,heard:i===1?{x:player.x,y:player.y,level:0,until:500,seq:0}:undefined})
 if(m.lootRoot)followStock(world,m)
}
await playtest({world,port:5267},async({open})=>{
 const view=await open('infected-art',id),page=view.page
 await view.wait((p,w)=>forms.every(form=>w.mobs.some(m=>m.form===form)),'шесть форм в реальном мире')
 await view.shot('infected-six-forms')
 const initial=positions[1] // known fixture position before actual server ticking; fresh can already approach during browser startup
 await view.wait((p,w)=>{const a=w.mobs.find(m=>m.form==='fresh');return !!a&&Math.hypot(a.x-initial.x,a.y-initial.y)>.1},'движение свежего заражённого')
 await view.shot('infected-motion')
 await page.keyboard.press('q');await page.waitForTimeout(120)
 await view.shot('infected-camera-turn')
 console.log('Six forms, motion and camera: actual Chromium evidence')
})
