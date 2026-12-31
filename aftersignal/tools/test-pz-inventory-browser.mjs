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
 // User-arranged panes must be independent from item drag and persist locally.
 await p.setViewportSize({width:1280,height:720})
 const personal=p.locator('#kit .holdings'),near=p.locator('#kitLoot')
 const dragHeader=async(pane,x,y)=>{const box=await pane.locator('header h2').boundingBox();await p.mouse.move(box.x+5,box.y+5);await p.mouse.down();await p.mouse.move(x,y,{steps:10});await p.mouse.up()}
 await dragHeader(personal,95,390)
 await dragHeader(near,740,390)
 const pb=await personal.boundingBox(),nb=await near.boundingBox()
 assert.ok(pb.y>220&&nb.y>220&&nb.x>pb.x+200)
 // Explicitly pin nearby; personal is unpinned and closes on mouse departure.
 await p.locator('#kitPinNearby').click();await p.locator('#kitPinNearby').click()
 await p.locator('#kitPinPersonal').click();await p.mouse.move(20,680)
 await personal.waitFor({state:'hidden'});assert.ok(await near.isVisible())
 const folded=await p.locator('#kitDockPersonal').boundingBox()
 assert.ok(Math.abs(folded.x-pb.x)<2&&Math.abs(folded.y-pb.y)<2)
 await p.mouse.move(folded.x+10,folded.y+10);await personal.waitFor()
 const opened=await personal.boundingBox();assert.ok(Math.abs(opened.x-pb.x)<2&&Math.abs(opened.y-pb.y)<2)
 await a.shot('pz-inventory-moved')
 await p.mouse.move(20,680);await p.reload();await a.enter()
 await near.waitFor();assert.equal(await personal.isVisible(),false)
 const restored=await near.boundingBox();assert.ok(Math.abs(restored.x-nb.x)<2&&Math.abs(restored.y-nb.y)<2)
 await p.setViewportSize({width:800,height:600})
 assert.ok(await p.evaluate(()=>{const r=document.querySelector('#kitLoot').getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=innerWidth+.5&&r.bottom<=innerHeight+.5}))
 await a.shot('pz-inventory-restored-narrow')
 console.log('Independent header drag, hover at moved collapsed anchor, one pinned pane restored after reload, resize clamp.')

 console.log('Actual two profiles: two top inventory panes, equipped items, nearby container selection, drag item into furniture and backpack, whole bag dropped with same child ID and visible to peer.')
})
