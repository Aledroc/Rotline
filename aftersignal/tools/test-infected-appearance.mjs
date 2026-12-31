import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {buildScene} from '../worldgen/loader.ts'
import {populate} from '../infected/origin.ts'
import {infectedRenderer} from '../infected/art.ts'
import {appearanceOf} from '../infected/appearance.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training')),id=randomUUID()
const p=world.players[id]=spawnHero(world,'mechanic')
Object.assign(p,{x:930,y:910,ammo:0,cool:0})
world.mobs=[];initialize(world)
const mob={x:928.1,y:910,hp:60,cool:0,form:'ordinary',stagger:1000}
populate(world,mob,'resident');mob.form='ordinary';world.mobs=[mob]
const uid=mob.uid,root=mob.lootRoot,origin=mob.origin
assert.ok(uid&&root)
await playtest({world,port:5257},async({open,read,restart})=>{
 const view=await open('appearance',id,{enter:false}),page=view.page
 const captured=[]
 page.on('websocket',socket=>socket.on('framesent',({payload})=>{
  const packet=JSON.parse(payload.toString())
  if(packet.key==='hit')captured.push(packet)
 }))
 await view.enter();await page.bringToFront()
 const art=infectedRenderer()
 function living(){return view.world.mobs.find(z=>z.uid===uid)}
 const click=async zone=>{
  const p=view.me,z=living(),k=21
  art.observe(view.world.mobs,view.world.t)
  const part=art.parts(z,view.world.t,0).find(q=>q.zone===zone)
  assert.ok(part,'visible native body part '+zone)
  const x=640+k*(z.x-p.x+z.y-p.y+part.x)
  const y=360+k*((z.x-p.x)-(z.y-p.y))/2+part.y*k
  await page.mouse.click(x,y)
 }
 assert.equal(appearanceOf(living()),'ordinary');assert.equal(living().origin,origin)
 await page.waitForTimeout(120)
 await view.shot('appearance-original-standing')
 await click('leftLeg')
 await view.wait(()=>living()?.legs?.[0]>=34,'actual first leg hit')
 await page.waitForTimeout(700)
 await click('leftLeg')
 await view.wait(()=>living()?.form==='crawling','actual fall and crawl')
 const wounded=living()
 assert.equal(wounded.appearanceForm,'ordinary');assert.equal(appearanceOf(wounded),'ordinary')
 assert.equal(wounded.origin,origin);assert.equal(wounded.legs[0],45);assert.ok(wounded.hp>0)
 assert.deepEqual(captured.map(packet=>packet.hitZone),['leftLeg','leftLeg'])
 await page.waitForTimeout(120)
 await view.shot('appearance-same-crawler')
 await page.waitForTimeout(750)
 await click('torso')
 const corpse=v=>v.corpseVisuals?.find(c=>c.uid===uid)
 await view.wait((p,w)=>!w.mobs.some(z=>z.uid===uid)&&!!corpse(view),'actual defeated injured infected')
 const original=corpse(view)
 assert.equal(original.form,'crawling');assert.equal(original.appearanceForm,'ordinary');assert.equal(original.origin,origin);assert.deepEqual(original.legs,[45,0])
 assert.equal(captured.at(-1)?.hitZone,'torso')
 await page.waitForTimeout(600)
 await view.shot('appearance-same-corpse')
 const deadline=performance.now()+8000
 while(!read().store.roots[root]?.infectedCorpse){assert.ok(performance.now()<deadline,'death never saved');await page.waitForTimeout(80)}
 const saved=read().store.roots[root]
 assert.equal(saved.infectedCorpse.appearanceForm,'ordinary');assert.equal(saved.infectedCorpse.uid,uid)
 assert.deepEqual(saved.contents,world.store.roots[root].contents)
 await page.close();await restart()
 const back=await open('appearance-restored',id)
 await back.wait(()=>!!corpse(back),'identical real corpse after restart')
 assert.deepEqual(corpse(back),original)
 await back.shot('appearance-same-corpse-restored')
 console.log('Same actual infected identity: standing → left leg injury/crawl → death → restored corpse; original native clothing/body type, wounds, UID, origin and loot unchanged; actual canvas attack events')
})
