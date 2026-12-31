import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {ground,rollDrops} from '../inventory/actors.ts'
import {issue} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene)
const ids=[randomUUID(),randomUUID()],slots=['coach-first','coach-second']
world.mobs=[]
for(const [i,id] of ids.entries())world.players[id]=Object.assign(spawnHero(world,'mechanic',i),{x:900,y:917-i*.65,level:0})
assert.ok(ids.every(id=>clear(world,world.players[id])))
const store=initialize(world)
const outside=world.sites[0].outside,entry=scene.plans.get(world.sites[0].plan).entry
const cup=issue(store,ground(store,{...outside,level:0}),'camp_06');rollDrops(world)
const box=v=>v.page.locator('#trainingCoach')
const state=(v,name)=>v.page.locator('#trainingCoach[data-lesson="'+name+'"]').waitFor()
const directions=[{keys:['a'],x:-1,y:-1},{keys:['d'],x:1,y:1},{keys:['w'],x:-1,y:1},{keys:['s'],x:1,y:-1},
 {keys:['a','s'],x:1,y:-3},{keys:['d','w'],x:-1,y:3},{keys:['d','s'],x:3,y:-1},{keys:['a','w'],x:-3,y:1}]
// Real isometric keyboard only. Small confirmed feedback pulses line the actor
// up with the narrow physical doorway; never assign client/server positions.
async function steer(v,target,near=.16){
 await v.page.bringToFront();const keyboard=v.page.keyboard
 await keyboard.down('c')
 try{
  for(let n=0;n<85;n++){
   const dx=target.x-v.me.x,dy=target.y-v.me.y,d=Math.hypot(dx,dy)
   if(d<near)return
   const dot=q=>(q.x*dx+q.y*dy)/Math.hypot(q.x,q.y)
   const choice=directions.reduce((a,b)=>dot(a)>dot(b)?a:b)
   for(const key of choice.keys)await keyboard.down(key)
   await v.page.waitForTimeout(d>.6?150:70)
   for(const key of choice.keys.slice().reverse())await keyboard.up(key)
   await v.page.waitForTimeout(70)
  }
  throw Error('Could not physically approach '+JSON.stringify({target,actual:[v.me.x,v.me.y]}))
 }finally{await keyboard.up('c')}
}
async function fit(v){
 const rects=await v.page.evaluate(()=>{
  const visible=id=>{const e=document.getElementById(id);if(!e||!e.getClientRects().length)return null
   const r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom,width:r.width,height:r.height,scroll:e.scrollWidth,client:e.clientWidth}}
  return {coach:visible('trainingCoach'),use:visible('use'),keys:visible('keys'),width:innerWidth,height:innerHeight}
 })
 const r=rects.coach;assert.ok(r)
 assert.ok(r.width>100&&r.height>20&&r.left>=0&&r.top>=0&&r.right<=rects.width+.5&&r.bottom<=rects.height+.5,JSON.stringify(rects))
 assert.ok(r.scroll<=r.client+2,JSON.stringify(rects))
 const overlap=(a,b)=>a&&b&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.5
 assert.ok(!overlap(r,rects.use)&&!overlap(r,rects.keys),JSON.stringify(rects))
}
await playtest({world,port:5278},async({open,read})=>{
 const a=await open(slots[0],ids[0])
 await state(a,'walk');await fit(a);await a.shot('coach-start-720')
 const b=await open(slots[1],ids[1],{large:true})
 await state(b,'walk');assert.equal(await box(b).getAttribute('data-count'),'0')
 await steer(a,{x:900,y:914.05})
 await state(a,'door')
 await a.page.setViewportSize({width:1920,height:1080});await fit(a);await a.shot('coach-door-1080')
 const actions=await a.hold()
 const chosen=await actions.evaluateAll((nodes,entry)=>nodes.findIndex(n=>{const [subject,op]=JSON.parse(n.dataset.choice);return subject===entry&&op==='open'}),entry)
 assert.ok(chosen>=0,'the real exterior entrance has an open action')
 await actions.nth(chosen).click()
 await a.wait((p,w)=>w.sites[0].open,'actual E door open')
 // A click/open does not fake completion; only the real accepted crossing.
 assert.equal(await box(a).getAttribute('data-lesson'),'door')
 await steer(a,{x:900,y:913.48},.12)
 await steer(a,{x:900,y:912.5},.15)
 await steer(a,{x:outside.x,y:outside.y+.2})
 await state(a,'loot')
 assert.equal(await box(a).getAttribute('data-count'),'2')
 await fit(a);await a.shot('coach-loot')
 // Another profile observed the same world door and movement but gets no credit.
 assert.equal(await box(b).getAttribute('data-count'),'0')
 await a.page.keyboard.press('i')
 await a.page.locator('#kit:not([hidden])').waitFor()
 await a.page.locator('#trainingInventoryHint').waitFor()
 await a.page.locator('#kit button[data-rail="1"]').click()
 await a.page.locator('#kitList [data-id="'+cup.id+'"]').click()
 await a.page.evaluate(async()=>{const image=new Image();image.src='/sheets/icon.png';await image.decode()})
 await a.shot('coach-real-item')
 const n=a.receipts.length
 await a.page.locator('#kit button').filter({hasText:/^Забрать$/}).first().click()
 await a.wait(p=>a.receipts.length>n&&a.receipts.at(-1).code==='OK'&&p.bag.camp_06===1,'real inventory receipt')
 await a.page.keyboard.press('Escape');await state(a,'health')
 await a.page.keyboard.press('h')
 await a.page.locator('#health[open] #careMain').waitFor()
 await a.shot('coach-health')
 await a.page.keyboard.press('Escape');await state(a,'journal')
 await a.page.keyboard.press('j');await a.page.locator('#career[open] #skillList').waitFor()
 await a.page.locator('#career[open] #skillList button').first().waitFor()
 await a.page.locator('#closeCareer').click();await a.page.locator('#career:not([open])').waitFor({state:'attached'});await state(a,'complete')
 assert.equal(await box(a).getAttribute('data-count'),'5');await fit(a);await a.shot('coach-complete')
 // Different profile and narrow/large UI; skip and restart don't alter the world.
 await b.page.bringToFront();await b.page.setViewportSize({width:600,height:720})
 await fit(b);await b.shot('coach-narrow')
 await b.page.locator('#trainingSkip').click()
 await b.page.locator('#trainingCoach[data-mode=skipped]').waitFor()
 await b.page.reload();await b.enter()
 await b.page.locator('#trainingCoach[data-mode=skipped]').waitFor()
 assert.equal(await box(b).getAttribute('data-count'),'0')
 await b.page.locator('#trainingRepeat').focus()
 await b.page.keyboard.press('Enter')
 await b.page.locator('#trainingCoach[data-mode=active][data-lesson=walk]').waitFor()
 assert.equal(await box(b).getAttribute('data-count'),'0')
 assert.equal(b.world.sites[0].open,true)
 // Re-enter same completed learner; progress and physical picked item persist.
 await a.page.bringToFront();await a.page.locator('#leaveSession').click()
 await a.page.locator('#enter').waitFor();await a.enter();await state(a,'complete')
 assert.equal(a.me.bag.camp_06,1)
 assert.equal(read().store.items[cup.id].definitionId,'camp_06')
 await a.page.locator('#trainingRepeat').click();await state(a,'walk')
 assert.equal(await box(a).getAttribute('data-count'),'0')
 assert.equal(a.me.bag.camp_06,1)
 console.log('Actual first training walkthrough: stride, E door, unique item receipt, health, skill sheet, no shared progress, narrow/HD, skip/repeat, re-entry and unchanged mission')
})

