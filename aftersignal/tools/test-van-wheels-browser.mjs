import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {verify,rootOf} from '../inventory/ledger.ts'
import {vanFixture} from '../tests/van-fixture.ts'
import {wheelAt,syncWheelCondition} from '../worldgen/van-wheels.ts'
import {canOpenVanWorkshop} from '../inventory/van-workshop-view.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID()],scene=buildScene('training'),w=district('training',scene)
for(const [i,id] of ids.entries()){w.players[id]=spawnHero(w,i?'medic':'mechanic',i);readyActor(w,id)}
const p=w.players[ids[0]],q=w.players[ids[1]],s=w.store,f=vanFixture(w,scene,...ids)
Object.assign(p,{x:f.start.x+2.85,y:f.start.y});Object.assign(q,{x:f.start.x,y:f.start.y+1.52});assert.ok(canOpenVanWorkshop(w,ids[0]))
s.items[s.equipment.auto_01].charge=80;wheelAt(s,'fl').durability=17;wheelAt(s,'fr').durability=55;wheelAt(s,'rl').durability=0;wheelAt(s,'rr').durability=81;syncWheelCondition(s)
const old=wheelAt(s,'rl'),first=wheelAt(s,'fl').id
const jack=grant(w,ids[0],'garage_01');if(!p.bag.tools_04)grant(w,ids[0],'garage_02')
const kit=grant(w,ids[0],'garage_06'),spare=grant(w,ids[0],'auto_15');spare.durability=94;refresh(w,ids[0])
for(const obj of [jack,kit,spare])assert.equal(rootOf(s,obj).owner,ids[0])
await playtest({world:w,port:5367,production:true},async({open,read,restart})=>{
 const a=await open('wheels-hood',ids[0]),b=await open('wheels-driver',ids[1])
 const bands=async(v,want,label)=>v.wait((_,world)=>JSON.stringify(world.vehicleStatus?.wheelLooks)===JSON.stringify(want),label)
 async function leftView(v){
  await v.page.bringToFront()
  // Local +Y is the left side; one Q turn from camera zero reveals
  // both original left wheels. Native zoom, not an edited screenshot.
  await v.page.keyboard.press('q')
  await v.page.mouse.move(640,360)
  for(let i=0;i<7;i++){await v.page.mouse.wheel(0,-100);await v.page.waitForTimeout(30)}
  await v.page.waitForTimeout(150)
 }
 await bands(a,[1,0,2,0],'repairer sees actual worn front-left and ruined rear-left')
 await bands(b,[1,0,2,0],'second peer sees same visual bands')
 await leftView(b);await b.shot('wheel-visual-left-before')
 await a.page.bringToFront()
 await a.page.locator('#use').filter({hasText:'капот'}).waitFor();await a.page.keyboard.press('e')
 const panel=a.page.locator('#vanWorkshop');await panel.locator('[data-part="wheel-fl"]').waitFor()
 assert.equal(await panel.locator('[data-part="wheel-rl"] .reading').textContent(),'0%')
 assert.equal(await panel.locator('[data-part="wheel-fr"] .reading').textContent(),'55%')
 assert.equal(await panel.locator('[data-part="wheel-rr"] .reading').textContent(),'81%')
 await panel.locator('[data-marker="wheel-rl"]').click();await a.shot('01-wheels-flat')
 assert.equal(await panel.locator('[data-repair="'+kit.id+'"]').isDisabled(),true,'destroyed tyre cannot be patched')
 let n=a.receipts.length;await panel.locator('[data-replacement="'+spare.id+'"]').click()
 await a.wait(()=>a.receipts.length>n&&read().store.van.wheels.rl===spare.id,'replace selected rear-left physical wheel',23000)
 await panel.locator('[data-part="wheel-rl"] .reading').filter({hasText:'94%'}).waitFor()
 assert.equal(read().store.roots[read().store.items[old.id].parent].kind,'ground');assert.equal(read().store.items[first].durability,17)
 await bands(a,[1,0,0,0],'only replaced rear-left look becomes intact')
 await bands(b,[1,0,0,0],'peer receives selected wheel visual replacement')
 await b.page.bringToFront();await b.page.waitForTimeout(150);await b.shot('wheel-visual-left-after-replacement')
 await a.page.bringToFront()
 await panel.locator('[data-marker="wheel-fl"]').click();await a.shot('02-wheels-new-rear')
 n=a.receipts.length;await panel.locator('[data-repair="'+kit.id+'"]').click()
 await a.wait(()=>a.receipts.length>n&&!read().store.items[kit.id],'consume actual patch kit',17000)
 await panel.locator('[data-part="wheel-fl"] .reading').filter({hasText:'37%'}).waitFor()
 assert.equal(read().store.van.wheels.fl,first);assert.equal(read().store.items[first].durability,37);assert.ok(verify(read().store))
 await a.shot('03-wheels-patched')
 await bands(a,[0,0,0,0],'actual front-left patch crosses worn threshold')
 await bands(b,[0,0,0,0],'peer receives repaired original left wheel look')
 await b.page.bringToFront();await b.page.waitForTimeout(150);await b.shot('wheel-visual-left-after-patch')
 await a.page.bringToFront();await a.page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});await b.page.bringToFront()
 await b.page.keyboard.press('x') // original driving camera before the existing route

 await b.page.keyboard.press('e');await b.wait((p,w)=>w.driver===ids[1],'driver seat available')
 await b.page.keyboard.down('d');await b.wait((p,w)=>Math.abs(w.sites[1].speed)>3.5,'after replacing and patching wheels, vehicle moves',13000);await b.page.keyboard.up('d')
 await Promise.all([a.page,b.page].map(x=>x.goto('about:blank')));await restart()
 const c=await open('wheels-restart',ids[0]);await c.wait(p=>p.hp>0,'restart')
 await bands(c,[0,0,0,0],'restored authority keeps four repaired visual bands')
 await leftView(c);await c.shot('wheel-visual-left-restored')
 const final=read();assert.equal(final.store.van.wheels.rl,spare.id);assert.equal(final.store.van.wheels.fl,first);assert.equal(final.store.items[kit.id],undefined);assert.ok(verify(final.store))
 console.log('Four actual mounted wheels and 4 markers. Destroyed rear-left 0% replaced with physical spare 94%; front-left 17% patched to 37% by consuming one actual kit; other wheels unchanged; old wheel remained on ground, other driver could drive, same IDs and per-wheel public visual bands persisted after restart. Actual left-side native zoom screenshots before/replacement/patch/restored.')
})
