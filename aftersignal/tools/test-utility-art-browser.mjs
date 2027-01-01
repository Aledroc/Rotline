import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {actualSolarWorld} from '../tests/base-solar-fixture.ts'
import {ground,rollDrops,updateCarry} from '../inventory/actors.ts'
import {issue,rootOf,verify} from '../inventory/ledger.ts'
import {clear,visible} from '../sim.ts'
import {distance} from '../worldgen/spatial.ts'
import {catalog} from '../inventory/catalog.ts'
import {playtest} from './playtest.mjs'
// Actual pinned Vaduz open solar site. The three physical utility items
// are explicit test stock; the native ledger and player actions are real.
const id=randomUUID(),{w:world,s,scene,at,chosen,panel}=actualSolarWorld([id,randomUUID()]),points=[]
for(const radius of [1.18,1.30])for(let n=0;n<16&&points.length<2;n++){
 const q={x:at.x+radius*Math.cos(n*Math.PI/8),y:at.y+radius*Math.sin(n*Math.PI/8),level:0}
 if(distance(q,chosen.where)<.9||points.some(v=>distance(v,q)<.9)||!clear(world,q)||!visible(world,at,q,false))continue;points.push(q)
}
assert.equal(points.length,2,'actual nearby non-overlapping native ground spots');const filter=issue(s,ground(s,points[0]),'camp_08'),cartridge=issue(s,ground(s,points[1]),'camp_09');rollDrops(world);updateCarry(world);assert.ok(verify(s))
const targets=[panel,filter,cartridge],cells=targets.map(v=>[...catalog.keys()].indexOf(v.definitionId)),key=i=>`${i%20*128},${Math.floor(i/20)*128}`
await playtest({world,production:true,port:5482},async({open,read})=>{
 const a=await open('utility-art',id,{beforeGoto:async page=>page.addInitScript(()=>{
  const draw=CanvasRenderingContext2D.prototype.drawImage;window.__utilityFloorDraws={};CanvasRenderingContext2D.prototype.drawImage=function(image,...args){if(image instanceof HTMLImageElement&&image.src.endsWith('/sheets/floor.png')&&args.length===8){const k=args[0]+','+args[1];window.__utilityFloorDraws[k]=(window.__utilityFloorDraws[k]||0)+1}return draw.call(this,image,...args)}
 })}),p=a.page
 const select=async(rail,item)=>{await p.bringToFront();if(!await p.locator('#kit').isVisible())await p.keyboard.press('i');await p.locator('[data-rail="'+rail+'"]').click();const row=p.locator('#kit [data-id="'+item.id+'"]');await row.waitFor();await row.click();const sprite=p.locator('#kitDetail .subject .sprite');await sprite.waitFor();const cell=[...catalog.keys()].indexOf(item.definitionId);assert.equal(await sprite.evaluate(e=>e.style.backgroundImage),'url("/sheets/icon.png")');const pos=await sprite.evaluate(e=>e.style.backgroundPosition.split(' ').map(parseFloat));assert.ok(Math.abs(pos[0]-(cell%20)/19*100)<.01&&Math.abs(pos[1]-Math.floor(cell/20)/19*100)<.01);return sprite}
 const click=async(selector,label)=>{const n=a.receipts.length;await p.locator(selector).click();await a.wait(()=>a.receipts.length>n,label,15000);const r=a.receipts.at(-1);assert.equal(r.code,'OK',r.message)}
 await a.wait(m=>distance(m,at)<.2,'actual Vaduz outdoor site')
 await select(0,panel);await a.shot('actual-utility-solar-inventory');await click('[data-solar-action="deploy"]','actual native panel unfold')
 const mounted=rootOf(read().store,read().store.items[panel.id]);assert.ok(mounted.solar);assert.equal(read().store.items[panel.id].bound,'deployed-solar')
 if(await p.locator('#kit').isVisible())await p.keyboard.press('i');await p.mouse.move(640,350);for(let n=0;n<7;n++)await p.mouse.wheel(0,-100);await p.waitForTimeout(300);await a.shot('actual-utility-solar-open-model')
 await select(1,panel);await click('[data-solar-action="fold"]','same physical module folds');assert.equal(read().store.items[panel.id].bound,undefined);assert.equal(rootOf(read().store,read().store.items[panel.id]).kind,'ground')
 await select(1,filter);assert.match(await p.locator('#kitDetail').textContent(),/Фильтр воды/);await a.shot('actual-utility-filter-inventory')
 await p.setViewportSize({width:800,height:600});await select(1,cartridge);assert.match(await p.locator('#kitDetail').textContent(),/Сменный картридж/);await a.shot('actual-utility-cartridge-compact')
 await p.setViewportSize({width:1280,height:720});if(await p.locator('#kit').isVisible())await p.keyboard.press('i');await p.evaluate(()=>{window.__utilityFloorDraws={}})
 await p.waitForFunction(keys=>keys.every(k=>window.__utilityFloorDraws[k]>0),cells.map(key));const actualDraws=await p.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,window.__utilityFloorDraws[k]])),cells.map(key));await a.shot('actual-utility-folded-ground');await p.keyboard.press('x');await p.waitForTimeout(220);await a.shot('actual-utility-ground-opposite')
 const saved=read().store;for(const v of targets)assert.equal(saved.items[v.id].definitionId,v.definitionId);assert.ok(verify(saved))
 console.log('ROTLINE_UTILITY_ART_BROWSER '+JSON.stringify({map:scene.map.header.id,nativeProfiles:1,threePhysicalIds:targets.map(v=>v.id),actualInventoryIcons:3,actualGroundCells:actualDraws,actualFoldedSameId:true,compact:true,ledgerValid:true}))
})
