import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear,interaction} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {carFits} from '../worldgen/scene.ts'
import {readyActor} from '../inventory/state.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID(),other=randomUUID()
const p=world.players[id]=spawnHero(world,'mechanic'),q=world.players[other]=spawnHero(world,'medic')
readyActor(world,id);readyActor(world,other)
world.mobs=[]
world.fixed=true;world.store.items[world.store.equipment.auto_01].charge=80
const van=world.sites[1]
let found=false
search:for(let y=962;y<983;y++)for(let x=998;x<1028;x++){
 // Both parked and swept destination use the native extents; no fake yaw.
 const a={x,y,level:0}
 if(!carFits(scene,a,{x:1,y:0})||!carFits(scene,{x:x+2,y:y+2},{x:1,y:0}))continue
 Object.assign(van,a)
 for(const [dx,dy] of [[0,2.4],[0,-2.4],[2.8,0],[-2.8,0]]){
  Object.assign(p,{x:x+dx,y:y+dy,level:0})
  if(clear(world,p)&&interaction(world,id)?.label==='Сесть за руль'){
   Object.assign(q,{x:x+dx+3,y:y+dy,level:0})
   if(clear(world,q)){found=true;break search}
  }
 }
}
assert.ok(found,'fixture requires native walkable access to van')
await playtest({world,port:5269},async({open})=>{
 const a=await open('driver',id),b=await open('observer',other)
 const page=a.page
 await page.bringToFront()
 await page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor()
 await a.shot('van-with-driver-outside')
 await page.keyboard.press('e')
 await a.wait((p,w)=>w.driver===id,'server-authoritative boarding')
 await b.wait((p,w)=>w.driver===id,'second client sees driver')
 const start={x:a.world.sites[1].x,y:a.world.sites[1].y}
 for(const key of ['d','w','s','a']){
  await page.keyboard.down(key);await page.waitForTimeout(500);await page.keyboard.up(key)
  if(Math.hypot(a.world.sites[1].x-start.x,a.world.sites[1].y-start.y)>.2)break
 }
 await a.wait((p,w)=>Math.hypot(w.sites[1].x-start.x,w.sites[1].y-start.y)>.2,'actual driving')
 await b.wait((p,w)=>Math.hypot(w.sites[1].x-start.x,w.sites[1].y-start.y)>.2,'remote van movement')
 await a.shot('van-driving')
 for(let i=0;i<4;i++){await page.keyboard.press('q');await page.waitForTimeout(100);await a.shot('van-camera-'+i)}
 await page.keyboard.press('e')
 await a.wait((p,w)=>!w.driver,'server-confirmed exit')
 await b.wait((p,w)=>!w.driver,'observer sees exit')
 await b.page.bringToFront();await b.shot('van-remote')
 console.log('Rotline van in actual Chromium: two clients, boarding, driving, four camera angles, exit')
})