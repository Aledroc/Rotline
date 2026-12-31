import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {playtest} from './playtest.mjs'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {verify} from '../inventory/ledger.ts'
import {freightFixture} from '../tests/freight-fixture.ts'

const scene=buildScene('training'),world=district('training',scene)
world.mobs=[]
const ids=[randomUUID(),randomUUID(),randomUUID()]
for(const [i,id] of ids.entries())world.players[id]=spawnHero(world,'mechanic',i)
initialize(world)
const {cargo,counter,expected}=freightFixture(world,scene)
for(const [i,id] of ids.entries())Object.assign(world.players[id],i===2?counter.v.stand:cargo.v.stand)
await playtest({world,port:5257},async({open,read,restart})=>{
 const a=await open('freight-a',ids[0]),b=await open('freight-b',ids[1]),c=await open('freight-c',ids[2])
 const bag=async v=>{
  await v.page.bringToFront()
  await v.page.keyboard.press('i')
  await v.page.locator('#kitList .line').first().waitFor()
  await v.wait(()=>!!v.inventory,'inventory')
 }
 const click=(v,label)=>v.page.locator('#kit button').filter({hasText:label}).first().click()
 const pick=(v,id)=>v.page.locator('#kitList [data-id="'+id+'"]').click()
 await bag(a);await bag(b)
 // The physical shelves are in the real Nearby tab, not personal inventory.
 for(const v of [a,b])await v.page.getByRole('button',{name:'Рядом',exact:true}).click()
 const n=a.receipts.length
 await a.page.locator('#kit [data-search="'+cargo.v.id+'"]').filter({hasText:'Полка'}).first().click()
 await a.wait(()=>a.receipts.length>n&&a.receipts.at(-1).code==='OK'&&a.inventory.roots.some(r=>r.object===cargo.v.id&&r.opened),'real shipment opened')
 await b.page.bringToFront()
 const root=a.inventory.roots.find(r=>r.object===cargo.v.id&&r.opened)
 const box=a.inventory.items.find(v=>v.parent===root.id&&v.definitionId===expected[0]&&v.contents.length)
 assert.ok(box)
 const childIds=box.contents.slice()
 await b.wait(()=>b.inventory.items.some(v=>v.id===box.id),'shared shipment')
 await Promise.all([a,b].map(v=>pick(v,box.id)))
 await a.shot('freight-opened')
 const starts=[a.receipts.length,b.receipts.length]
 await Promise.all([a,b].map(v=>click(v,/^Забрать$/)))
 await a.wait(()=>a.receipts.length>starts[0]&&b.receipts.length>starts[1],'one physical package')
 assert.deepEqual([a,b].map(v=>v.receipts.at(-1).code).sort(),['OK','STALE_CONTAINER'])
 const winner=[a,b].find(v=>v.receipts.at(-1).code==='OK'),slot=winner===a?'freight-a':'freight-b'
 await winner.wait(()=>winner.inventory.rev>=winner.receipts.at(-1).state&&!winner.inventory.work,'owner synchronized')
 assert.deepEqual(winner.inventory.items.find(v=>v.id===box.id).contents,childIds)
 assert.ok(childIds.every(id=>winner.inventory.items.find(v=>v.id===id)?.parent===box.id))
 await winner.shot('freight-one-owner')
 // Verify the exact fixture choice on a real ordinary E action, not direct server command.
 // A fixture next to a different interactable may require the existing hold-E selection.
 await c.page.bringToFront()
 const use=c.page.locator('#use')
 const label=()=>use.textContent()
 const take=async expectedLabel=>{
  if((await label())?.includes(expectedLabel))await c.page.keyboard.press('e')
  else{
   const buttons=await c.hold()
   await buttons.filter({hasText:expectedLabel}).first().click()
  }
 }
 await take('Обыскать · '+counter.v.name)
 await c.wait((p,w)=>w.geo?.changes[counter.v.id]?.stockSection===1&&!w.geo.changes[counter.v.id].empty,'drawer still unknown')
 await c.shot('freight-next-drawer')
 await take('Обыскать · '+counter.v.name+' · Ящик')
 await c.wait((p,w)=>w.geo?.changes[counter.v.id]?.empty===true,'all sections empty')
 const saved=read()
 assert.ok(verify(saved.store))
 assert.equal(saved.store.items[box.id].contents.length,childIds.length)
 await Promise.all([a,b,c].map(v=>v.page.goto('about:blank')))
 await restart()
 await winner.page.goto('http://127.0.0.1:5257/?profile=1&player='+slot)
 await winner.page.locator('#enter').waitFor()
 await winner.enter()
 await bag(winner)
 assert.deepEqual(winner.inventory.items.find(v=>v.id===box.id).contents,childIds)
 assert.ok(childIds.every(id=>winner.inventory.items.find(v=>v.id===id)?.parent===box.id))
 assert.equal(winner.world.geo.changes[counter.v.id].empty,true)
 await winner.shot('freight-restart')
 console.log('Three profiles: real two-section search, one finite shipment, same children after restart, ledger verified')
})
