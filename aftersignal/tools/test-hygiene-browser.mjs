import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {nearbyFixtures} from '../interiors/actions.ts'
import {change} from '../worldgen/scene.ts'
import {initialize,readyActor} from '../inventory/state.ts'
import {grant,owned,rollDrops} from '../inventory/actors.ts'
import {verify,touch} from '../inventory/ledger.ts'
import {washItemMl} from '../inventory/hygiene.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()];world.mobs=[]
const sink=floorOf(scene,scene.plans.get(scene.map.places[0].plan)).fixtures.find(v=>v.kind==='sink')
for(const [i,id] of ids.entries()){world.players[id]=spawnHero(world,'mechanic',i);Object.assign(world.players[id],{...sink.stand,cleanliness:80,alertness:65});assert.ok(nearbyFixtures(world,world.players[id]).some(v=>v.id===sink.id))}
const s=initialize(world,'real-hygiene');for(const id of ids)readyActor(world,id);change(world,sink.id,{water:250})
const soapA=grant(world,ids[0],'wash_01'),bottleA=grant(world,ids[0],'drink_01'),soapB=grant(world,ids[1],'wash_01'),bottleB=grant(world,ids[1],'drink_01'),shirt=grant(world,ids[1],'wear_05'),towel=grant(world,ids[1],'wash_02')
for(const id of ids)for(const v of owned(s,id))if(v.id!==bottleA.id&&v.id!==bottleB.id&&v.fluid?.type==='drink_01'){delete v.fluid;touch(s,v)}
bottleA.fluid.ml=500;bottleA.fluid.quality=100;bottleB.fluid.ml=500;bottleB.fluid.quality=45;shirt.dirt=60;shirt.wet=70;touch(s,bottleA,bottleB,shirt);rollDrops(world)
async function pick(v,id){await v.page.bringToFront();if(!await v.page.locator('#kit').isVisible())await v.page.keyboard.press('i');await v.page.locator('[data-rail="0"]').click();await v.page.locator('#kitList [data-id="'+id+'"]').click()}
async function act(v){const before=v.receipts.length;await v.page.locator('#kitUse').click();await v.wait(()=>v.receipts.length>before,'actual hygiene action',10000);return v.receipts.at(-1)}
await playtest({world,port:5297,production:true},async({open,read,restart})=>{
 const a=await open('wash-self',ids[0]),b=await open('wash-partner',ids[1]);await a.page.bringToFront();const list=await a.hold();await list.filter({hasText:'Умыться'}).click();await a.wait(p=>p.cleanliness===55,'real wash reduces grime and drains sink');assert.equal(read().geo.changes[sink.id].water,0);await a.shot('hygiene-sink-used')
 await b.page.bringToFront();const options=await b.hold();await options.filter({hasText:'Вода закончилась'}).waitFor();await b.shot('hygiene-empty-shared-tap');await b.page.keyboard.press('Escape')
 await pick(a,soapA.id);await a.shot('hygiene-soap-hint');assert.equal((await act(a)).code,'OK');await a.wait(p=>p.cleanliness===0,'real inventory soap same body result');assert.equal(read().store.items[bottleA.id].fluid.ml,400);assert.equal(read().store.items[soapA.id],undefined)
 await pick(b,soapB.id);await b.page.locator('#kitOther').selectOption(shirt.id);await b.shot('hygiene-wash-equipment');assert.equal((await act(b)).code,'OK');await b.wait(()=>read().store.items[shirt.id].dirt===15,'dirty worn item physically cleaned');const cost=washItemMl(shirt),saved=read().store;assert.equal(saved.items[bottleB.id].fluid.ml,500-cost);assert.ok(!saved.items[soapB.id]);assert.equal(b.me.cleanliness,80)
 await pick(b,towel.id);await b.page.locator('#kitOther').selectOption(shirt.id);const before=read().store.items[shirt.id].wet;assert.equal((await act(b)).code,'OK');const final=read().store;assert.equal(final.items[shirt.id].wet,Math.max(0,before-55));assert.equal(final.items[shirt.id].dirt,15);assert.equal(final.items[towel.id].durability,97);assert.ok(verify(final));assert.equal(read().geo.changes[sink.id].water,0)
 await b.page.locator('#kitList [data-id="'+shirt.id+'"]').click();await b.shot('hygiene-clean-dry-item');console.log(`Actual two profiles: tap spends exact 250ml and grime80→55; shared empty tap visible, soap body 100ml clean and grime55→0; item soap uses ${cost}ml technical water, dirt60→15; towel wetness ${before}→${final.items[shirt.id].wet}, no magical dirt reduction or duplicate liquid.`)
})
