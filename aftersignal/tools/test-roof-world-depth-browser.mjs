import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {actualRainWorld} from '../tests/large-rain-fixture.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {playtest} from './playtest.mjs'
import {mapProjection} from '../cartography.ts'
// Actual imported Vaduz geometry, expressly sustained deterministic rain
// test weather. All rain, crafting, pouring, filtering, cleaning and folding
// happen through the real native server and browser controls.
const ids=[randomUUID(),randomUUID()],{w:world,scene,at,peer,metal,boards,tarp,screen,tube,seal,nails,hammer,bottle,filter,bucket}=actualRainWorld(ids)
const select=async(v,rail,id)=>{await v.page.bringToFront();if(!await v.page.locator('#kit').isVisible())await v.page.keyboard.press('i');await v.page.locator('#kitList .line').first().waitFor();await v.page.locator('[data-rail="'+rail+'"]').click();const row=v.page.locator('#kit [data-id="'+id+'"]');await row.waitFor();await row.click()}
const receipt=async(v,n,label,ms=20000)=>{await v.wait(()=>v.receipts.length>n,label,ms);return v.receipts.at(-1)}
const click=async(v,selector,label,ms=20000)=>{const n=v.receipts.length;await v.page.locator(selector).click();const r=await receipt(v,n,label,ms);assert.equal(r.code,'OK',r.message);return r}
await playtest({world,production:true,port:5466,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const a=await open('rain-builder',ids[0]),b=await open('rain-partner',ids[1]);await a.wait(p=>Math.hypot(p.x-at.x,p.y-at.y)<.2,'actual builder outside');await b.wait(p=>Math.hypot(p.x-peer.x,p.y-peer.y)<.2,'actual partner outside')
 const tankIDs=()=>Object.values(read().store.items).filter(v=>v.definitionId==='camp_15').map(v=>v.id).sort(),priorTanks=tankIDs();console.log('ROTLINE_ACTUAL_PREEXISTING_TANKS '+JSON.stringify(priorTanks))
 await select(a,3,'rainTank');await a.page.locator('#kitUse:enabled').waitFor();await a.shot('actual-large-rain-tank-recipe');const made=await click(a,'#kitUse','actual physical tank',25000);const tank=made.itemId;assert.ok(tank&&read().store.items[tank].definitionId==='camp_15'&&!priorTanks.includes(tank));assert.deepEqual(tankIDs(),[...priorTanks,tank].sort(),'only the actual craft adds a tank ID');for(const v of [...metal,tube,seal])assert.equal(read().store.items[v.id],undefined)
 if(rootOf(read().store,read().store.items[tank]).owner===a.id){await select(a,0,tank);await click(a,'#kitDetail button:text-is("На землю")','actual empty tank to ground')}
 await select(a,3,'rainFrame');await a.page.locator('#kitCraftTarget').selectOption(tank);await a.page.locator('#kitUse:enabled').waitFor();await a.shot('actual-large-rain-frame-recipe');const built=await click(a,'#kitUse','actual same-tank 2m² installation',25000);assert.equal(built.itemId,tank);for(const v of [...boards,tarp,screen,nails])assert.equal(read().store.items[v.id],undefined)
 const mounted=rootOf(read().store,read().store.items[tank]),yaw=mounted.rain.yaw;assert.ok(Number.isFinite(yaw)&&read().store.items[tank].rainFrame);assert.ok(verify(read().store))
 await select(b,1,tank);await b.wait(()=>b.inventory?.items.find(v=>v.id===tank)?.fluid?.ml>=1500,'actual native rain 2m² fills tank',40000);const before=read().store.items[tank];assert.ok(before.fluid.ml>=1500&&before.fluid.ml<5000);assert.ok(before.fluid.quality<80&&before.rainFrame.dirt>0);await b.shot('actual-large-rain-finite-water-ui')
 await click(b,'[data-rain-pour="'+bottle.id+'"]','actual 500ml transfer');assert.equal(read().store.items[bottle.id].fluid.ml,500);assert.equal(read().store.items[bottle.id].fluid.quality,45)
 await select(b,0,filter.id);await b.page.locator('#kitOther').selectOption(bottle.id);await click(b,'#kitUse','actual timed filter',30000);assert.equal(read().store.items[bottle.id].fluid.quality,100)
 // Same actual tank and source visible to both players. Native screen
 // cleaning changes clog only, not polluted water. Camera views show tarp.
 await select(b,1,tank);await b.page.locator('[data-large-rain="clean"]:enabled').waitFor();await click(b,'[data-large-rain="clean"]','actual shared screen clean');assert.ok(read().store.items[tank].rainFrame.dirt<1);assert.equal(read().store.items[tank].fluid.quality,45);await b.shot('actual-large-rain-cleaned-water-still-technical')
 await a.page.bringToFront();if(await a.page.locator('#kit').isVisible())await a.page.keyboard.press('i');await a.page.mouse.move(640,350);for(let n=0;n<5;n++)await a.page.mouse.wheel(0,-100);await a.page.waitForTimeout(300)
 const sample=async(name)=>{await a.page.evaluate(()=>performance.clearMeasures('rotline.draw'));await a.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=35,undefined,{timeout:15000});await a.shot(name);return await a.page.evaluate(()=>{const arr=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b);return {samples:arr.length,p95:arr[Math.ceil(arr.length*.95)-1]}})}
 const angle0=await sample('actual-roof-depth-rain-mounted');await a.page.keyboard.press('x');await a.page.waitForTimeout(300);const angle2=await sample('actual-roof-depth-rain-opposite')
 // Observe the actual native Canvas text drawing, not a debug render or a
 // changed game state. Restore the original method immediately after sample.
 const floating=await a.page.evaluate(async()=>{const p=CanvasRenderingContext2D.prototype,original=p.fillText,seen=[];p.fillText=function(text,...args){seen.push(String(text));return original.call(this,text,...args)};try{await new Promise(r=>setTimeout(r,220));return seen}finally{p.fillText=original}})
 assert.ok(floating.some(v=>v.includes('Фургон')),'native actor/vehicle labels remain in actual draw')
 assert.ok(!floating.some(v=>v.includes('Прачечная')),'no floating building name above actual roof')
 await a.page.keyboard.press('m');await a.page.locator('#mapPanel').waitFor({state:'visible'})
 const home=scene.plans.get(world.sites[0].plan),projection=mapProjection(1280,720,at,false,{zoom:1,x:0,y:0});await a.page.mouse.move(projection.X(home.anchor.x),projection.Y(home.anchor.y));await a.page.locator('#mapHover').filter({hasText:'Прачечная'}).waitFor()
 await a.shot('actual-roof-depth-map-purpose');await a.page.keyboard.press('m');await a.page.locator('#mapPanel').waitFor({state:'hidden'})
 
 const actor=read().players[a.id],partner=read().players[b.id]
 console.log('ROTLINE_ACTUAL_NEIGHBOR_RAIN '+JSON.stringify({sameMap:scene.map.header.id,at,peer,actualActor:{x:actor.x,y:actor.y,level:actor.level},actualPartner:{x:partner.x,y:partner.y,level:partner.level},tank:mounted.where,yaw,angle0,angle2,nativeBuildingLabelsRemoved:true,nativeMapPurposeRetained:true,actualSameAssembly:true}))

 await Promise.all([a,b].map(v=>v.page.goto('about:blank')));await restart();const next=await open('rain-restored',ids[0]),other=await open('rain-peer-restored',ids[1]);await next.wait((p,v)=>v.drops.some(d=>d.id===mounted.id&&d.rainYaw===yaw),'actual mounted tank restart');assert.equal(read().store.items[tank].fluid.quality,45);assert.equal(read().store.items[bottle.id].fluid.quality,100);assert.ok(verify(read().store))
 // Actual peer drains into their physical bucket. Then owner can fold/carry
 // the same assembly and redeploy; no second frame material is consumed.
 await select(other,1,tank);await other.page.locator('[data-rain-pour="'+bucket.id+'"]:enabled').waitFor();await click(other,'[data-rain-pour="'+bucket.id+'"]','actual reserve into 10L bucket',25000);assert.ok(read().store.items[bucket.id].fluid.ml>0);if((read().store.items[tank].fluid?.ml??0)>400){await select(other,1,tank);await click(other,'[data-rain-pour="'+bucket.id+'"]','actual extra transfer to make tank carryable')}
 await next.page.setViewportSize({width:800,height:600});await select(next,1,tank);await click(next,'#kitUse:enabled','fold and retrieve same physical assembly');assert.equal(rootOf(read().store,read().store.items[tank]).owner,next.id);assert.ok(read().store.items[tank].rainFrame);assert.equal(read().store.roots[mounted.id]?.rain,undefined);await select(next,0,tank);await click(next,'[data-large-rain="deploy"]','redeploy same tank and frame');assert.ok(rootOf(read().store,read().store.items[tank]).rain);assert.ok(verify(read().store));assert.deepEqual(tankIDs(),[...priorTanks,tank].sort(),'no new or missing physical tank after exact same assembly restart/redeploy');await next.shot('actual-large-rain-same-tank-compact')
 console.log('ROTLINE_ACTUAL_LARGE_RAIN_BROWSER '+JSON.stringify({actualMap:scene.map.header.id,tank,cleanCatchMl:before.fluid.ml,initialDirt:before.rainFrame.dirt,filtered:read().store.items[bottle.id].fluid.quality,actualRestart:true,actualRedeployed:true,weatherFixture:'sustained rain',nativeProfiles:4}))
})
