import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {distance} from '../worldgen/spatial.ts'
import {geodesic} from '../worldgen/geo.ts'
import {cityAutoZoom,cityAutoIdleMs} from '../worldgen/city-auto.ts'
import {playtest} from './playtest.mjs'
// Public OSM tiles are never requested by automation. Common playtest
// intercepts them with a visibly labelled local fixture. Real geometry is
// still the immutable genuine bundled Krasnodar snapshot, provider off.
process.env.ROTLINE_OSM_ENDPOINT='off'
const world=district('training',buildScene('training'));world.mobs=[];const imports=[],tiles=[]
await playtest({world,production:true,port:5319},async({open,expectHttpFailure})=>{
 const v=await open('city-auto',randomUUID(),{enter:false,beforeGoto:async page=>{
  page.on('request',r=>{if(r.url().includes('/region-preview?'))imports.push(r.url())})
  await page.route('https://tile.openstreetmap.org/**',r=>{const key=new URL(r.request().url()).pathname;tiles.push(key);return r.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#d3d4bd"/><path d="M0 0H256V256H0Z M0 64H256 M0 192H256 M64 0V256 M192 0V256" fill="none" stroke="#7a8a76" stroke-width="2"/><rect x="12" y="96" width="232" height="53" fill="#273e33"/><text x="128" y="117" fill="#ffe3ad" text-anchor="middle" font-size="16">TEST TILE · НЕ OSM</text><text x="128" y="138" fill="white" text-anchor="middle" font-size="13">${key}</text></svg>`})})
 } }),p=v.page,city=p.locator('#cityMap'),zoomIn=p.locator('#cityZoomIn'),settle=cityAutoIdleMs+400
 const point=()=>city.evaluate(e=>({lat:Number(e.dataset.lat),lon:Number(e.dataset.lon),zoom:Number(e.dataset.zoom)}))
 const search=async()=>{await p.locator('#search').fill('Краснодар');await p.locator('#find').click();await city.waitFor();await p.waitForFunction(()=>[...document.querySelectorAll('#cityTiles img')].some(e=>e.dataset.state==='ready'));assert.equal((await point()).zoom,12)}
 await p.locator('#choose').click();await search();await p.waitForTimeout(settle);assert.equal(imports.length,0,'city-name search does not automatically import')
 for(let z=12;z<cityAutoZoom-1;z++)await zoomIn.click();await p.waitForTimeout(settle);assert.equal((await point()).zoom,cityAutoZoom-1);assert.equal(imports.length,0,'low zoom does not import')
 const exact='osm-45.04,38.98~map',response=p.waitForResponse(r=>r.url().includes('/region-preview?')&&decodeURIComponent(r.url()).includes(exact)&&r.status()===200,{timeout:65000});const start=performance.now();await zoomIn.click();const req=p.waitForRequest(r=>r.url().includes('/region-preview?'));await p.waitForTimeout(300);assert.equal(imports.length,0,'no early in-flight auto import');await req;const autoDelay=performance.now()-start,data=await(await response).json();assert.ok(autoDelay>=cityAutoIdleMs-30);assert.equal(data.header.id,exact);assert.equal(data.header.kind,'osm');assert.ok(!data.header.testFixture&&data.header.count>100&&data.landings.length);await p.locator('#previewButtons').waitFor();assert.equal(imports.length,1);await v.shot('actual-city-auto-krasnodar-preview')
 await p.locator('#backEarth').click();await city.waitFor();let centre=await point();assert.equal(centre.zoom,cityAutoZoom);assert.ok(geodesic(centre,{lat:45.04,lon:38.98})<.1);await p.waitForTimeout(settle);assert.equal(imports.length,1,'return does not auto loop');await p.setViewportSize({width:800,height:600});await p.waitForTimeout(settle);assert.equal(imports.length,1,'resize does not auto import')
 // Actual user panning at high zoom. Compute the exact displayed coordinates
 // while the pointer is still held; only after release may import begin.
 const box=await city.boundingBox(),cy=box.y+box.height/2;await p.mouse.move(box.x+box.width*.76,cy);await p.mouse.down();await p.mouse.move(box.x+box.width*.24,cy,{steps:10});const moved=await point(),meters=geodesic(centre,moved);assert.ok(meters>100);assert.equal(imports.length,1,'drag does not send preview');const alternate='osm-'+Number(moved.lat.toFixed(4))+','+Number(moved.lon.toFixed(4))+'~map',path='/region-preview?region='+encodeURIComponent(alternate);assert.notEqual(alternate,exact);expectHttpFailure(path,503);const denial=p.waitForResponse(r=>new URL(r.url()).pathname+new URL(r.url()).search===path&&r.status()===503);await p.mouse.up();await p.waitForTimeout(300);assert.equal(imports.length,1);const body=await(await denial).json();assert.match(body.error,/Провайдер OpenStreetMap не настроен/);assert.equal(body.header,undefined);await p.locator('#retryDistrict').waitFor();assert.equal(imports.length,2);assert.ok(await p.locator('#accept').isDisabled());assert.ok(await city.isVisible());await p.waitForTimeout(settle*1.5);assert.equal(imports.length,2,'failed automatic request is not retried on its own');await v.shot('actual-city-auto-distinct-unavailable')
 // Deliberate user search and zoom back to the exact known centre, not a
 // fake automatic snap. Native preview cache is the prior actual snapshot.
 await p.setViewportSize({width:1280,height:720});await search();for(let z=12;z<cityAutoZoom;z++)await zoomIn.click();await p.locator('#previewButtons').waitFor();assert.equal(imports.length,2,'exact automatic re-selection uses prior validated cache');await p.locator('#planet').press('ArrowRight');await p.locator('#landingStatus').filter({hasText:'Точка высадки'}).waitFor();await v.shot('actual-city-auto-real-house');const row=data.landings[0];await p.locator('#accept').click();await v.enter();await v.wait((m,w)=>w.region===exact&&distance(m,row.near)<36,'actual automatic-map selected house entry',25000);await v.shot('actual-city-auto-entered')
 console.log('ROTLINE_CITY_AUTO_BROWSER '+JSON.stringify({tileFixture:true,publicTileRequests:0,fixtureTileRequests:tiles.length,autoDelayMs:autoDelay,threshold:cityAutoZoom,cityPanMetres:meters,actualImports:imports.length,distinctProviderOffDenied:alternate,noReturnLoop:true,noFailureRetry:true,actualCache:true,actualMap:exact,actualBuildings:data.header.count,landings:data.landings.length,chosen:row.id,spawnDistance:distance(v.me,row.near),compact:true}))
})
