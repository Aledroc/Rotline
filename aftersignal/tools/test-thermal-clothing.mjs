import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {grant,refresh,stow,limit} from '../inventory/actors.ts'
import {verify} from '../inventory/ledger.ts'
import {thermalOutfit,thermalLabel} from '../survival/thermal.ts'
import {weatherPositions} from '../tests/weather-fixture.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()];world.mobs=[]
const {open}=weatherPositions(world,scene);world.settlement.day={rain:1,tempC:-8,windX:.8,windY:0}
for(const [i,id] of ids.entries()){const p=world.players[id]=spawnHero(world,'mechanic',i);Object.assign(p,open);p.vital.cold=15;p.vital.wet=15}
const s=initialize(world),hero=world.players[ids[0]],coat=grant(world,ids[0],'wear_08')
assert.equal(stow(s,ids[0],coat,1,limit(hero)).code,'');refresh(world,ids[0]);assert.notEqual(hero.clothing.coat,'wear_08')
await playtest({world,port:5291,production:true},async({open,read,restart})=>{
 const a=await open('thermal-a',ids[0]),b=await open('thermal-b',ids[1]);await a.page.bringToFront()
 await a.page.keyboard.press('i');await a.wait(()=>!!a.inventory,'physical wardrobe')
 const row=a.page.locator('#kit [data-id="'+coat.id+'"]');await row.click();await a.page.locator('#kitDetail').filter({hasText:'Защита от ветра'}).waitFor();await a.page.evaluate(async()=>{const image=new Image();image.src='/sheets/icon.png';await image.decode()});await a.shot('thermal-item-before')
 const n=a.receipts.length;await a.page.locator('#kitUse').click();await a.wait(()=>a.receipts.length>n,'actual equip',12000);assert.equal(a.receipts.at(-1).code,'OK');await a.wait(p=>p.clothing.coat==='wear_08','worn coat from actual inventory');await b.wait((p,w)=>w.players[ids[0]].clothing.coat==='wear_08','second peer sees same coat')
 await a.page.keyboard.press('Escape');await a.page.keyboard.press('h');const label=thermalLabel(thermalOutfit(a.me.clothing));await a.page.locator('#healthStats').click();await a.page.locator('#conditionList').filter({hasText:label}).waitFor();await a.page.getByText(label,{exact:false}).first().scrollIntoViewIfNeeded();await a.shot('thermal-health-worn')
 await a.page.keyboard.press('Escape');const startA=a.me.vital.cold,startB=b.me.vital.cold,t=a.world.t
 await a.wait((p,w)=>w.t>=t+80,'four actual seconds cold exposure');assert.ok(a.me.vital.cold-startA<b.me.vital.cold-startB,'layer protection changes authoritative cold gain')
 const saved=read();assert.equal(saved.players[ids[0]].clothing.coat,'wear_08');assert.ok(verify(saved.store));assert.equal(saved.store.items[coat.id].slot,'coat')
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')));await restart();await a.page.goto('http://127.0.0.1:5291/?profile=1&player=thermal-a');await a.page.locator('#enter').waitFor();await a.enter();await a.wait(p=>p.clothing.coat==='wear_08','same coat after restart')
 assert.ok(a.me.vital.cold>=saved.players[ids[0]].vital.cold);await a.page.keyboard.press('h');await a.page.locator('#healthStats').click();await a.page.locator('#conditionList').filter({hasText:label}).waitFor();await a.page.getByText(label,{exact:false}).first().scrollIntoViewIfNeeded();await a.shot('thermal-health-restart')
 console.log('Actual equipped coat, item stats, private health hints, shared appearance, measured slower cold gain, same instance and state after restart')
})
