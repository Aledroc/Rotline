import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {settledWaterFixture} from '../tests/fourth-bed-water-fixture.ts'
import {playtest} from './playtest.mjs'
import {distance} from '../worldgen/spatial.ts'
import {verify} from '../inventory/ledger.ts'
process.env.ROTLINE_OSM_ENDPOINT='off'
const ids=[randomUUID(),randomUUID()],f=settledWaterFixture(ids),{w:world,owner,peer,aWater,bWater,npc}=f
const label='Передать питьевую воду'
async function menu(v){await v.page.bringToFront();const buttons=await v.hold(),button=buttons.filter({hasText:label}).first();await button.waitFor();return button}
async function talk(v){await v.page.bringToFront();const buttons=await v.hold(),button=buttons.filter({hasText:'Поговорить с Искрой'}).first();await button.waitFor();await button.click();await v.page.keyboard.press('Escape')}
async function gift(v){const button=await menu(v);assert.ok(await button.isEnabled());await button.click();await v.wait(p=>p.job?.op==='fourth-water','actual timed water gift');return v.me.job}
await playtest({world,production:true,port:5505,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('real-npc-water-owner',owner),b=await open('real-npc-water-peer',peer)
 await a.wait((p,w)=>distance(p,f.aAt)<.13&&w.fourthBed?.phase==='settled'&&w.fourthBed.water?.needMl===500&&w.players[b.id]?.online,'actual existing settled NPC and own need')
 await b.wait((p,w)=>distance(p,f.bAt)<.13&&w.fourthBed?.water?.needMl===500,'actual peer near same NPC')
 const before=read().store,base=before.base.water,market=before.market.relation
 assert.ok(a.world.fourthBed.water.subject.includes('/'+aWater.id+'/')&&!a.world.fourthBed.water.subject.includes('/'+bWater.id+'/'));assert.ok(b.world.fourthBed.water.subject.includes('/'+bWater.id+'/')&&!b.world.fourthBed.water.subject.includes('/'+aWater.id+'/'))
 assert.equal(a.world.campaign.fourthBed,undefined);await a.page.bringToFront();await a.page.mouse.move(640,350);for(let n=0;n<5;n++)await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(300)
 await talk(a);await a.wait(p=>p.notice?.text.includes('нужны 500 мл'),'actual current daily need speech');await a.shot('actual-npc-water-need')
 const ready=await menu(a);assert.ok(await ready.isEnabled());await a.shot('actual-npc-water-offer');await ready.click();await a.wait(p=>p.job?.op==='fourth-water','actual timed offer')
 await a.page.keyboard.press('Escape');await a.wait((p,w)=>!p.job&&w.fourthBed?.water?.needMl===500,'actual cancellation preserves need');assert.equal(read().store.items[aWater.id].fluid.ml,500);assert.equal(read().campaign.fourthBed.water,undefined)
 await gift(a);await a.wait((p,w)=>!p.job&&w.fourthBed?.water?.trust===2&&w.fourthBed.water.needMl===0,'actual completed one water gift',15000);await b.wait((p,w)=>w.fourthBed?.water?.trust===2&&w.fourthBed.water.needMl===0,'peer same confirmed fulfilled need')
 const saved=read();assert.equal(saved.store.items[aWater.id].fluid,undefined);assert.equal(saved.store.items[bWater.id].fluid.ml,500);assert.equal(saved.campaign.fourthBed.water.trust,2);assert.equal(saved.campaign.fourthBed.water.by,a.me.profile.call);assert.equal(saved.store.base.water,base);assert.equal(saved.store.market.relation,market);assert.ok(verify(saved.store))
 await a.page.bringToFront();await a.shot('actual-npc-water-gifted')
 await b.page.setViewportSize({width:800,height:600});const denied=await menu(b);assert.ok(await denied.isDisabled());assert.match(await b.page.locator('#actions').textContent(),/уже принята/);await b.shot('actual-npc-water-same-day-denied');await b.page.keyboard.press('Escape')
 await a.page.bringToFront();await a.page.keyboard.press('i');await a.page.locator('#kitList .line').first().waitFor();await a.wait(()=>a.inventory?.items.some(v=>v.id===aWater.id&&!v.fluid),'same emptied physical bottle');const row=a.page.locator('#kit [data-id="'+aWater.id+'"]').first();await row.waitFor();await row.click();await a.shot('actual-npc-water-same-empty-bottle')
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')));await restart();const next=await open('real-npc-water-restored',owner)
 await next.wait((p,w)=>w.fourthBed?.phase==='settled'&&w.fourthBed.water?.trust===2&&w.fourthBed.water.needMl===0,'same NPC and same day memory after actual restart')
 const loaded=read();assert.deepEqual(loaded.campaign.fourthBed.water,saved.campaign.fourthBed.water);assert.equal(distance(loaded.campaign.fourthBed,npc),0);assert.equal(loaded.store.items[aWater.id].fluid,undefined);assert.equal(loaded.store.items[bWater.id].fluid.ml,500);assert.ok(verify(loaded.store))
 await talk(next);await next.wait(p=>p.notice?.text.includes('воду сегодня передал')&&p.notice.text.includes('доверие 2/100'),'actual truthful saved donor speech');await next.shot('actual-npc-water-memory-restart')
 console.log('ROTLINE_NPC_WATER_BROWSER '+JSON.stringify({plan:f.home.id,bed:npc.target.bed,ownerBottle:aWater.id,peerBottle:bWater.id,usedMl:500,trust:2,sameBottle:true,peerUnaffected:true,baseUnchanged:true,marketUnchanged:true,private:true,cancel:true,sameDayDenied:true,restart:true,profiles:3}))
})
