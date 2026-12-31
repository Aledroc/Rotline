import {infectedRenderer} from '../infected/art.ts'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),id=randomUUID()
const p=world.players[id]=spawnHero(world,'mechanic')
Object.assign(p,{x:930,y:910})
const mob={x:928.1,y:910,hp:100,cool:0,form:'ordinary',stagger:1000}
world.mobs=[mob]
initialize(world)
await playtest({world,port:5257},async({open,read})=>{
 const view=await open('limbs',id,{enter:false}),page=view.page
 const captured=[]
 page.on('websocket',socket=>socket.on('framesent',({payload})=>{
  const packet=JSON.parse(payload.toString())
  if(packet.key==='hit')captured.push(packet)
 }))
 await view.enter()
 const art=infectedRenderer()
 const click=async()=>{
  const p=view.me,z=view.world.mobs[0],k=21
  art.observe(view.world.mobs,view.world.t)
  const part=art.parts(z,view.world.t,0).find(q=>q.zone==='leftLeg')
  assert.ok(part,'left leg exists in visible pose')
  const x=640+k*(z.x-p.x+z.y-p.y+part.x)
  const y=360+k*((z.x-p.x)-(z.y-p.y))/2+part.y*k
  await page.mouse.click(x,y)
 }
 await click()
 await view.wait((p,w)=>(w.mobs[0]?.legs?.[0]??0)>=34,'первое попадание в ногу')
 await page.waitForTimeout(700)
 await click()
 await view.wait((p,w)=>w.mobs[0]?.form==='crawling','падение и ползание')
 const state=read(),z=state.mobs[0]
 assert.equal(z.legs[0],45)
 assert.ok(z.hp>0)
 assert.deepEqual(captured.map(packet=>packet.hitZone),['leftLeg','leftLeg'])
 await view.shot('infected-crawling')
 await page.keyboard.press('h')
 await page.locator('#health[open]').waitFor()
 await page.locator('#gore').click()
 assert.equal(await page.locator('#gore').getAttribute('aria-pressed'),'true')
 await page.keyboard.press('Escape')
 await page.locator('#health').waitFor({state:'hidden'})
 await view.shot('infected-crawling-less-blood')
 assert.equal(view.world.mobs[0].legs[0],45)
 assert.equal(view.world.mobs[0].hp,z.hp)
 console.log('Два удара мышью по ноге · падение и ползание, сохранённое состояние')
})
