import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {pharmacyFridgeFixture} from '../tests/pharmacy-fridge-fixture.ts'
import {coldPowerRoot} from '../inventory/refrigerator.ts'
import {verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
import {frontDoor,zoomDoor,doorStandPair} from './cold-door-proof.mjs'
const ids=[randomUUID(),randomUUID()],fixture=pharmacyFridgeFixture(ids),{world,fridge,key,block,control,owner,partner,expected}=fixture
doorStandPair(fixture,0) // actual focused raster q0, strongest front
const choice=(view,op)=>view.page.locator('#actions button[data-choice^='+JSON.stringify(JSON.stringify([fridge.id,op]).slice(0,-1)+',')+']')
await playtest({world,production:true,port:5487,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 let [a,b]=await Promise.all(ids.map((id,i)=>open('pharmacy-fridge-'+i,id)));await b.page.setViewportSize({width:800,height:600})
 await zoomDoor(a);const beforeDoor=await frontDoor(a,fridge,false,true);await a.shot('actual-pharmacy-door-closed-before')
 await b.page.bringToFront();await b.hold();await choice(b,'unlock').waitFor();assert.equal(await choice(b,'unlock').getAttribute('aria-disabled'),'true');assert.equal(await choice(b,'mount-cold').count(),0);assert.ok(!read().store.searched[fridge.id]);await b.shot('actual-pharmacy-locked');await b.page.keyboard.press('Escape')
 const choose=async(view,op,shot)=>{await view.page.bringToFront();await view.hold();const button=choice(view,op);await button.waitFor();assert.equal(await button.getAttribute('aria-disabled'),'false');if(shot)await view.shot(shot);await button.click()}
 await choose(a,'unlock','actual-pharmacy-key');await a.wait((p,w)=>!p.job&&w.geo.changes[fridge.id]?.unlocked,'actual existing physical key opens original cabinet');assert.ok(read().store.items[key.id]);await b.wait((_,w)=>w.geo.changes[fridge.id]?.unlocked,'peer sees actual unlock')
 assert.ok(!read().store.searched[fridge.id],'actual unlock alone does not materialize hidden stock');const keyedDoor=await frontDoor(a,fridge,true);await a.shot('actual-pharmacy-door-open-keyed-before-search')
 // The original search materializes the same deterministic role stock, not
 // a new power-generated loot table. Only its actually opened shelf is known.
 await b.page.bringToFront();await b.page.keyboard.press('i');await b.page.locator('#kitList .line').first().waitFor();await b.page.locator('[data-rail="1"]').click()
 const search=b.page.locator('[data-search='+JSON.stringify(fridge.id)+']').filter({hasText:'Осмотреть'}).first();await search.waitFor();let n=b.receipts.length;await search.click();await b.wait(()=>b.receipts.length>n&&b.inventory?.roots.some(r=>r.object===fridge.id&&r.opened),'real original section opened');assert.equal(b.receipts.at(-1).code,'OK')
 const initial=read().store,root=initial.searched[fridge.id][0],stock=initial.searched[fridge.id].flatMap(k=>initial.roots[k].contents),sample=initial.items[stock[0]],sampleId=sample.id,born=sample.born,warm=sample.warm
 assert.equal(sample.definitionId,'clinic_12');assert.ok(sample.tempC===20&&warm>0);assert.deepEqual(stock.map(id=>[initial.items[id].definitionId,initial.items[id].count]),expected.map(v=>[v.id,v.count]));await b.page.locator('#kitNearbyList [data-id='+JSON.stringify(sampleId)+']').click();await b.shot('actual-pharmacy-original-stock');await b.page.keyboard.press('Escape')
 await zoomDoor(b);await frontDoor(b,fridge,true,true);await b.shot('actual-pharmacy-door-peer')
 await choose(a,'mount-cold','actual-pharmacy-mount-menu');await a.wait((p,w)=>!p.job&&!!w.geo.changes[fridge.id]?.coldPower&&!w.geo.changes[fridge.id].coldPower.on,'actual finite physical block mounted');assert.equal(read().store.items[block.id].parent,coldPowerRoot(fridge.id));await a.shot('actual-pharmacy-mounted-off')
 await choose(a,'chill','actual-pharmacy-switch-menu');await b.wait((_,w)=>w.geo.changes[fridge.id]?.coldPower?.on,'peer sees actual local cooling');await a.wait(()=>{const s=read().store;return s.items[sampleId].tempC===4&&s.items[control.id].tempC===20&&s.items[block.id].charge<9.9},'existing finite local cold cycle',15000)
 assert.equal(a.world.power,false);assert.equal(a.world.fridge,false);await frontDoor(a,fridge,true);await a.shot('actual-pharmacy-powered-open')
 await choose(a,'shut','actual-pharmacy-close');await a.wait((p,w)=>!p.job&&!w.geo.changes[fridge.id]?.open&&w.geo.changes[fridge.id]?.coldPower?.watts===48,'closed original cabinet uses existing 48W game cycle');await frontDoor(a,fridge,false);await b.wait((_,w)=>w.geo.changes[fridge.id]?.open===false,'peer sees same physical close');await a.shot('actual-pharmacy-powered-closed')
 const before=read().store,battery=before.items[block.id].charge;assert.ok(battery>0&&battery<10);assert.ok(before.items[sampleId].warm>=warm);assert.equal(before.items[sampleId].born,born);assert.deepEqual(before.searched[fridge.id].flatMap(k=>before.roots[k].contents),stock)
 await Promise.all([a.page,b.page].map(page=>page.goto('about:blank')));await restart()
 ;[a,b]=await Promise.all(ids.map((id,i)=>open('pharmacy-restored-'+i,id)));await a.wait((_,w)=>w.geo.changes[fridge.id]?.coldPower?.on&&w.geo.changes[fridge.id]?.unlocked,'same medical cabinet power and key state restored')
 assert.equal(read().store.items[block.id].parent,coldPowerRoot(fridge.id));assert.ok(read().store.items[block.id].charge<=battery+.01);assert.equal(read().store.items[sampleId].parent,root);assert.equal(read().store.items[sampleId].born,born);await a.shot('actual-pharmacy-restarted')
 await choose(a,'chill','actual-pharmacy-switch-off');await a.wait((p,w)=>!p.job&&!w.geo.changes[fridge.id]?.coldPower?.on,'actual local stop');await choose(a,'remove-cold','actual-pharmacy-remove');await b.wait((_,w)=>!w.geo.changes[fridge.id]?.coldPower,'peer sees same physical block removed')
 const end=read().store;assert.ok(end.items[block.id].charge>0&&end.items[block.id].charge<10);assert.equal(end.roots[end.items[block.id].parent].kind,'ground');assert.deepEqual(end.searched[fridge.id].flatMap(k=>end.roots[k].contents),stock);assert.equal(end.items[sampleId].born,born);assert.ok(end.items[sampleId].warm>=warm);assert.ok(verify(end));await a.shot('actual-pharmacy-reclaimed')
 console.log('ROTLINE_ACTUAL_PHARMACY_COLD '+JSON.stringify({fixture:fridge.id,key:key.id,stock,sample:sampleId,originalBorn:born,initialWarm:warm,savedWarm:end.items[sampleId].warm,coldTemp:4,controlTemp:20,sameBlock:block.id,chargeRemaining:end.items[block.id].charge,actualDoor:{shape:beforeDoor.shape,reach:keyedDoor.reach,unknownStockBeforeSearch:true,peer:true},lockedDenied:true,closedPower48:true,restart:true,noNewStock:true,noCampaignPower:true,profiles:4}))
})
