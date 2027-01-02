import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {mechanicsFixture} from '../tests/mechanics-expertise-fixture.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
import {hideStock} from './cold-door-proof.mjs'
const ids=[randomUUID(),randomUUID()],{w,a,b,s}=mechanicsFixture(ids),mounted=structuredClone(s.roadElectrical),originalVan=structuredClone(s.equipment)
const select=async(v,item)=>{await v.page.bringToFront();const kit=v.page.locator('#kit');if(!await kit.isVisible())await v.page.keyboard.press('i');await kit.waitFor({state:'visible'});await v.page.locator('[data-rail="0"]').click();const row=v.page.locator('#kit [data-id='+JSON.stringify(item.id)+']').first();await row.waitFor();await row.click()}
const panel=async(v,open)=>{await hideStock(v);await v.page.keyboard.press('v');const wheel=v.page.locator('#quickWheel');await wheel.waitFor();const btn=wheel.locator('[data-quick="road-panel"][aria-disabled="false"]'),other=wheel.locator('[data-quick="road-wheel-other"][aria-disabled="false"]');await btn.or(other).first().waitFor();if(!await btn.count()&&await other.count())await other.click();await btn.waitFor();assert.match(await btn.textContent(),open?/Открыть/:/Закрыть/);await btn.click()}
const road=(state,id)=>state.roadVehicles.find(v=>v.id===id)
const compare=async(v,row,resource)=>{await select(v,row.part);const expect='донор '+resource+'% / установлено '+Math.floor(row.installed.durability)+'%';await v.page.locator('#kitDetail').filter({hasText:expect}).waitFor();return expect}
await playtest({world:w,production:true,port:5507},async({open,read,restart})=>{
 const [x,y]=await Promise.all([open('mechanics-six',a.id),open('mechanics-seven',b.id)])
 const done=[]
 for(const [v,row,level,expected] of [[x,a,6,33],[y,b,7,39]]){
  const page=v.page;await select(v,row.part);assert(!v.inventory.sizes[row.part.id].info.some(t=>t.includes('Механика 3')));await v.shot('actual-mechanic-'+level+'-closed')
  await panel(v,true);await v.wait((_,state)=>road(state,row.v.id).serviceOpen,'actual native service panel');await compare(v,row,25);await v.shot('actual-mechanic-'+level+'-before')
  assert(!v.inventory.items.some(item=>item.id===row.installed.id));assert(!v.inventory.items.some(item=>item.id===(row===a?b.part.id:a.part.id)))
  if(level===7)assert(v.inventory.sizes[row.part.id].info.some(t=>t.includes('Механика 7')))
  else assert(!v.inventory.sizes[row.part.id].info.some(t=>t.includes('Механика 7')))
  const parent=read().store.items[row.part.id].parent,charge=read().store.items[row.part.id].charge
  await select(v,row.tool);await page.locator('#kitOther').selectOption(row.part.id);const use=page.locator('#kitUse');assert(!await use.isDisabled());let n=v.receipts.length;await use.click()
  await v.wait(()=>!!v.inventory?.work,'actual selected real physical repair job');await v.shot('actual-mechanic-'+level+'-working')
  await v.wait(()=>v.receipts.length>n&&v.receipts.at(-1).code==='OK'&&!v.inventory?.work&&read().store.items[row.part.id].durability===expected,'actual finite tool completed selected physical repair',16000)
  const saved=read().store;assert.equal(saved.items[row.part.id].parent,parent);assert.equal(saved.items[row.part.id].charge,charge);assert.equal(saved.items[row.part.id].maxDurability,95);assert.equal(saved.items[row.tool.id].durability,78);assert.deepEqual(saved.roadElectrical,mounted);assert.deepEqual(saved.equipment,originalVan);assert(verify(saved))
  await compare(v,row,expected);await v.shot('actual-mechanic-'+level+'-after');done.push({level,part:row.part.id,car:row.v.id,installed:Math.floor(row.installed.durability),before:25,after:expected,tool:78,parent,charge})
  await panel(v,false);await v.wait((_,state)=>!road(state,row.v.id).serviceOpen,'actual closed real panel');await select(v,row.part);await page.locator('#kitDetail').filter({hasNotText:'Механика 3'}).waitFor();await hideStock(v)
 }
 assert.equal(read().players[a.id].skills.mechanics.xp,0);assert.equal(read().players[b.id].skills.mechanics.xp,3)
 await Promise.all([x.page,y.page].map(page=>page.goto('about:blank')));await restart()
 const z=await open('mechanics-seven-restored',b.id);await select(z,b.part);assert.equal(read().store.items[b.part.id].durability,39);assert.equal(read().players[b.id].skills.mechanics.level,7);assert.equal(read().players[b.id].skills.mechanics.xp,3);assert.equal(read().store.items[b.tool.id].durability,78);assert.deepEqual(read().store.roadElectrical,mounted);assert.deepEqual(read().store.equipment,originalVan);await z.shot('actual-mechanic-seven-restart')
 console.log('ROTLINE_ACTUAL_MECHANICS_BROWSER '+JSON.stringify({done,skill6XP:0,skill7XP:3,private:true,panelClosedNoCompare:true,restart:true,profiles:3}))
})
