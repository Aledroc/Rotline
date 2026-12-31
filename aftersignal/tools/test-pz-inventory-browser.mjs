import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {materialize} from '../interiors/supplies.ts'
import {initialize} from '../inventory/state.ts'
import {grant,carrying,refresh,ground} from '../inventory/actors.ts'
import {issue} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()];world.mobs=[]
const hospital=floorOf(scene,scene.plans.get(world.sites[4].plan)),trolley=hospital.fixtures.find(v=>v.kind==='trolley'&&!v.binding)
assert.ok(trolley)
for(const [i,id] of ids.entries()){const p=world.players[id]=spawnHero(world,'mechanic',i);Object.assign(p,trolley.stand)}
const s=initialize(world,'pz-2pane'),bag=carrying(s,ids[0],'carry_01'),cup=grant(world,ids[0],'camp_06')
assert.ok(bag&&cup);refresh(world,ids[0])
const bins=materialize(world,hospital,trolley);for(const b of bins){b.open=true;b.opened=true}
const fixture=bins[0],floor=ground(s,world.players[ids[0]],'На полу');issue(s,floor,'paper_02',1,world.t)
await playtest({world,port:5317,production:true},async({open})=>{
 const a=await open('pz-personal',ids[0]),b=await open('pz-nearby',ids[1]),p=a.page
 await p.bringToFront()
 await p.locator('#kitDockPersonal').waitFor();assert.equal(await p.locator('#kit').isVisible(),false)
 await a.shot('pz-collapsed')
 const h=await p.locator('#kitDockPersonal').boundingBox();await p.mouse.move(h.x+h.width/2,h.y+h.height/2);await p.locator('#kit .holdings').waitFor();assert.equal(await p.locator('#kitLoot').isVisible(),false)
 await a.shot('pz-personal-hover')
 await p.mouse.move(640,560);await p.locator('#kit').waitFor({state:'hidden'})
 const h2=await p.locator('#kitDockNearby').boundingBox();await p.mouse.move(h2.x+h2.width/2,h2.y+h2.height/2);await p.locator('#kitLoot').waitFor();assert.equal(await p.locator('#kit .holdings').isVisible(),false)
 await p.locator('#kitPinNearby').click();await p.mouse.move(640,560);await p.waitForTimeout(280);assert.ok(await p.locator('#kitLoot').isVisible())
 await p.locator('#kitPinNearby').click();await p.mouse.move(640,560);await p.locator('#kit').waitFor({state:'hidden'})
 await p.keyboard.press('i');await p.locator('#kitList .line').first().waitFor();await p.locator('#kitNearbyList .line').first().waitFor()
 assert.ok(await p.locator('#kitEquipped .equipMini').count()>0)
 assert.equal(await p.locator('#kitInspector').isVisible(),false)
 await a.shot('pz-inventory-two-windows')
 const tab=(pane,id)=>p.locator(pane+' [data-container="'+id+'"]')
 const row=(pane,id)=>p.locator(pane+' [data-id="'+id+'"]')
 await tab('#kitNearbyTabs',fixture.id).click()
 assert.equal(await p.locator('#kitNearbyTabs [aria-pressed=true]').getAttribute('data-container'),fixture.id)
 await tab('#kitNearbyTabs',floor.id).click()
 assert.equal(await p.locator('#kitNearbyTabs [aria-pressed=true]').getAttribute('data-container'),floor.id)
 await row('#kitList',cup.id).dragTo(tab('#kitNearbyTabs',fixture.id))
 await a.wait(()=>a.inventory?.items.some(v=>v.id===cup.id&&v.parent===fixture.id),'drag to actual nearby bin')
 await tab('#kitNearbyTabs',fixture.id).click()
 await row('#kitNearbyList',cup.id).dragTo(tab('#kitPersonalTabs',bag.id))
 await a.wait(()=>a.inventory?.items.some(v=>v.id===cup.id&&v.parent===bag.id),'drag into actual backpack')
 await tab('#kitPersonalTabs',bag.id).click();await row('#kitList',cup.id).waitFor()
 await a.shot('pz-backpack-selected')
 await tab('#kitPersonalTabs','').click();await p.locator('#kitEquipped [data-gear="'+bag.id+'"]').dragTo(p.locator('#kitNearbyTabs .groundTab'))
 await a.wait((m,w)=>w.drops.some(d=>d.definitionId==='carry_01')&&a.inventory?.items.some(v=>v.id===cup.id&&v.parent===bag.id),'whole bag dropped with contents')
 await b.page.bringToFront();await b.page.keyboard.press('i')
 await b.page.locator('#kitNearbyList [data-id="'+bag.id+'"]').waitFor()
 await b.shot('pz-other-player-visible-bag')
 await p.bringToFront();await p.setViewportSize({width:800,height:600});await p.keyboard.press('F2');await p.waitForTimeout(100)
 assert.ok(await p.evaluate(()=>['#kit .holdings','#kit .loot'].every(q=>{const n=document.querySelector(q),r=n.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight*.6&&n.scrollWidth<=n.clientWidth+1})))
 await a.shot('pz-inventory-narrow')
 console.log('Actual two profiles: two top inventory panes, equipped items, nearby container selection, drag item into furniture and backpack, whole bag dropped with same child ID and visible to peer.')
})
