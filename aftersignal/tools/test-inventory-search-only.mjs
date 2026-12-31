import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {materialize} from '../interiors/supplies.ts'
import {initialize} from '../inventory/state.ts'
import {issue} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID(),other=randomUUID()
world.mobs=[]
const room=floorOf(scene,scene.plans.get(world.sites[4].plan)),fixture=room.fixtures.find(v=>v.kind==='trolley'&&!v.binding),stairs=room.fixtures.find(v=>v.link)
assert.ok(fixture&&stairs)
for(const [i,key] of [id,other].entries()){const p=world.players[key]=spawnHero(world,'mechanic',i);Object.assign(p,i?stairs.stand:fixture.stand)}
const s=initialize(world,'search-only'),root=materialize(world,room,fixture)[0],item=issue(s,root,'med_02',1,world.t)
assert.ok(item&&!root.opened)
await playtest({world,port:5321,production:true},async({open,read})=>{
 const a=await open('search-only',id),p=a.page
 await p.bringToFront()
 assert.doesNotMatch(await p.locator('#use').textContent(),/обыскать/i)
 await p.keyboard.down('e');await p.waitForTimeout(400);await p.keyboard.up('e')
 assert.doesNotMatch(await p.locator('#actions').textContent(),/обыскать/i)
 await p.keyboard.press('Escape')
 assert.equal(read().store.roots[root.id].opened,false)
 const box=await p.locator('#kitDockNearby').boundingBox();assert.ok(box)
 await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
 const contact=p.locator('[data-search="'+fixture.id+'"]').first();await contact.waitFor()
 await a.shot('container-search-right-panel')
 await contact.click();await a.wait(()=>a.inventory?.roots.some(r=>r.id===root.id&&r.opened&&r.open),'container opened through right pane')
 assert.ok(a.inventory.items.some(v=>v.id===item.id&&v.parent===root.id))
 await a.shot('container-visible-right-panel')
 const b=await open('stairs-still-e',other);await b.page.bringToFront()
 await b.page.locator('#use .context-primary').filter({hasText:'Подняться'}).waitFor()
 await b.page.keyboard.press('e');await b.wait(m=>m.level===1,'E still climbs stairs')
 console.log('Closed trolley cannot be searched with E; right hover pane opens exact section and preserves exact item; E still climbs stairs.')
})
