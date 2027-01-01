import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
// Real application/browser/server queue, explicitly artificial loopback
// provider geometry. Independent real packaged Vaduz remains actual OSM.
const raw=readFileSync(new URL('../tests/fixtures/osm-provider-krasnodar.json',import.meta.url)),cache=mkdtempSync(join(tmpdir(),'rotline-preview-queue-')),posts=[],records=[]
let releaseFirst,firstStarted,firstReleased=false,denialCentre
const first=new Promise(resolve=>firstStarted=resolve)
const source=createServer(async(req,res)=>{
 if(req.method!=='POST'||req.url!=='/api/interpreter'){res.writeHead(404).end();return}
 let body='';for await(const chunk of req)body+=chunk
 const query=new URLSearchParams(body).get('data'),box=query.match(/\((-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+)\)/);assert.ok(box)
 const centre={lat:(Number(box[1])+Number(box[3]))/2,lon:(Number(box[2])+Number(box[4]))/2};posts.push(centre)
 if(posts.length===1){const wait=new Promise(resolve=>releaseFirst=resolve);firstStarted();const max=setTimeout(()=>releaseFirst(),16000);try{await wait}finally{clearTimeout(max);firstReleased=true}}
 if(denialCentre&&Math.abs(centre.lon-denialCentre.lon)<.001&&Math.abs(centre.lat-denialCentre.lat)<.001){res.writeHead(403,{'Content-Type':'text/plain'}).end('TEST provider denial');return}
 res.writeHead(200,{'Content-Type':'application/json'}).end(raw)
})
source.listen(0,'127.0.0.1');await once(source,'listening')
process.env.ROTLINE_OSM_ENDPOINT='http://127.0.0.1:'+source.address().port+'/api/interpreter';process.env.ROTLINE_OSM_CACHE=cache;process.env.ROTLINE_OSM_TEST_FIXTURE='1';process.env.ROTLINE_OSM_PREWARM='off'
const exact='osm-45.04,38.98~map',key=point=>'osm-'+Number(point.lat.toFixed(4))+','+Number(point.lon.toFixed(4))+'~map',distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
try{
 const world=district('training',buildScene('training'));world.mobs=[]
 await playtest({world,production:true,port:5478},async({open,expectHttpFailure})=>{
  const tracking=(name)=>async page=>{
   page.on('response',async r=>{const u=new URL(r.url());if(u.pathname==='/region-preview'&&r.request().method()==='GET'){let body;try{body=await r.json()}catch{}records.push({name,region:u.searchParams.get('region'),ticket:u.searchParams.get('preview'),status:r.status(),body:body?.status,code:body?.code})}})
   page.on('request',r=>{const u=new URL(r.url());if(u.pathname==='/region-preview'&&r.method()==='GET'&&denialCentre&&u.searchParams.get('region')===key(denialCentre)&&!records.some(x=>x.failed===u.search)){records.push({failed:u.search});expectHttpFailure(u.pathname+u.search,503)}})
  }
  const a=await open('osm-queue-a',randomUUID(),{enter:false,beforeGoto:tracking('a')}),b=await open('osm-queue-b',randomUUID(),{enter:false,beforeGoto:tracking('b')})
  const view=p=>p.locator('#cityMap').evaluate(e=>({lat:Number(e.dataset.lat),lon:Number(e.dataset.lon),zoom:Number(e.dataset.zoom)}))
  const status=(p,region,phase)=>p.waitForResponse(async r=>{const u=new URL(r.url());if(u.pathname!=='/region-preview'||u.searchParams.get('region')!==region||r.status()!==202||r.request().method()!=='GET')return false;return (await r.json()).status===phase})
  async function city(tab){const p=tab.page;await p.bringToFront();await p.locator('#choose').click();await p.locator('#search').fill('Краснодар');await p.locator('#find').click();await p.locator('#cityMap').waitFor();for(let z=12;z<16;z++)await p.locator('#cityZoomIn').click();assert.equal((await view(p)).zoom,16)}
  const before=performance.now(),aStarted=status(a.page,exact,'building');await city(a);await aStarted;await first;const aLatency=performance.now()-before;assert.ok(aLatency<8000&&posts.length===1,'202 responds before slow source');assert.ok(await a.page.locator('#accept').isDisabled());await a.shot('actual-osm-preview-active-test-fixture')
  const bShared=status(b.page,exact,'building');await city(b);await bShared;assert.equal(posts.length,1,'two distinct profiles same centre share one external import');const keys=await view(b.page);assert.equal(key(keys),exact)
  async function pan(tab){const p=tab.page,city=p.locator('#cityMap'),rect=await city.boundingBox(),cy=rect.y+rect.height/2;await p.mouse.move(rect.x+rect.width*.76,cy);await p.mouse.down();await p.mouse.move(rect.x+rect.width*.24,cy,{steps:10});const point=await view(p),centre=key(point),wait=status(p,centre,'queued');await p.mouse.up();await wait;return {point,centre}}
  const stale=await pan(b);assert.notEqual(stale.centre,exact);await b.page.locator('#mapHelp').filter({hasText:'в очереди'}).waitFor();await b.shot('actual-osm-preview-queued-test-fixture')
  const staleDelete=b.page.waitForRequest(r=>r.method()==='DELETE'&&new URL(r.url()).searchParams.get('region')===stale.centre)
  const latest=await pan(b);await staleDelete;assert.notEqual(latest.centre,stale.centre);assert.ok(posts.length===1&&!firstReleased,'real stale queued requests never reach source while first active');await b.shot('actual-osm-preview-latest-test-fixture')
  // The other profile can load a genuine local packaged region despite the
  // active live request. Leaving the active preview does not abort/pin-reroll
  // the source worker; only its abandoned queued siblings vanish.
  await a.page.bringToFront();const real=a.page.waitForResponse(r=>new URL(r.url()).searchParams.get('region')==='osm-47.141,9.521~map'&&r.status()===200);await a.page.locator('#real button').filter({hasText:'Вадуц'}).click();const genuine=await(await real).json();assert.ok(genuine.header.kind==='osm'&&!genuine.header.testFixture&&genuine.landings.length);await a.page.locator('#previewButtons').waitFor();await a.page.locator('#planet').press('ArrowRight');await a.shot('actual-osm-preview-real-vaduz');assert.ok(!firstReleased,'genuine packaged region did not wait for held source')
  const latestDone=b.page.waitForResponse(r=>new URL(r.url()).searchParams.get('region')===latest.centre&&r.status()===200&&r.request().method()==='GET');releaseFirst();const marked=await(await latestDone).json();assert.equal(marked.header.id,latest.centre);assert.equal(marked.header.testFixture,true);assert.ok(marked.landings.length);await b.page.locator('#previewButtons').waitFor();assert.match(await b.page.locator('#details').innerText(),/ТЕСТОВАЯ/);await b.page.locator('#planet').press('ArrowRight');await b.shot('actual-osm-preview-latest-marked-geometry')
  assert.equal(posts.length,2,'only first and newest actual provider requests');assert.ok(Math.abs(posts[1].lon-latest.point.lon)<.001&&Math.abs(posts[1].lat-latest.point.lat)<.001);assert.ok(posts.every(p=>Math.abs(p.lon-stale.point.lon)>.001||Math.abs(p.lat-stale.point.lat)>.001),'abandoned nearby selection never requested')
  // Explicit legacy operator request shares the finished active cached source.
  const prior=await a.page.request.get('http://127.0.0.1:5478/region-preview?region='+encodeURIComponent(exact));assert.equal(prior.status(),200);assert.equal((await prior.json()).header.id,exact);assert.equal(posts.length,2)
  // A real provider denial is terminal, even with repeated status GETs and
  // native automatic city browsing; no offline fake or auto-retry.
  denialCentre={lat:45.04,lon:39.02};const deniedKey=key(denialCentre),fail=b.page.waitForResponse(r=>new URL(r.url()).searchParams.get('region')===deniedKey&&r.status()===503&&r.request().method()==='GET');await b.page.bringToFront();await b.page.locator('#search').fill('45.04, 39.02');await b.page.locator('#find').click();const fault=await(await fail).json();assert.deepEqual(fault,{error:'Провайдер OSM отказал (HTTP 403)',code:'HTTP',status:403});await b.page.locator('#retryDistrict').waitFor();assert.ok(await b.page.locator('#accept').isDisabled());assert.match(await b.page.locator('#details').innerText(),/HTTP 403/);await b.shot('actual-osm-preview-provider-denial');await b.page.waitForTimeout(1800);assert.equal(posts.length,3,'no provider denial automatic repeat')
  // Real imported Vaduz landing is still the actual playable world, not fixture.
  await a.page.bringToFront();await a.page.locator('#accept').click();await a.enter();await a.wait((m,w)=>w.region===genuine.header.id&&distance(m,genuine.landings[0].near)<36,'actual known real OSM spawn',25000);await a.shot('actual-osm-preview-real-entry')
  const pA=records.filter(x=>x.region===exact&&x.name==='a'&&x.status===202),pB=records.filter(x=>x.region===latest.centre&&x.name==='b'&&x.status===202);assert.ok(pA.length&&pB.length);assert.equal(new Set(pA.map(x=>x.ticket)).size,1);assert.equal(new Set(pB.map(x=>x.ticket)).size,1)
  console.log('ROTLINE_ACTUAL_ASYNC_OSM '+JSON.stringify({actualSource:'explicit loopback test fixture, NOT geographic data',profiles:2,first202Ms:aLatency,sharedFirst:true,stale:stale.centre,latest:latest.centre,latestMarked:true,providerPosts:posts.length,abandonedNeverRequested:true,localReal:genuine.header.id,localLandings:genuine.landings.length,realSpawnDistance:distance(a.me,genuine.landings[0].near),legacy:true,denial:fault,providerDenialNotRetried:true,publicTileRequests:0,actualStatusPolls:records.filter(x=>x.status===202).length}))
 })
}finally{releaseFirst?.();source.closeAllConnections?.();await new Promise(r=>source.close(r));rmSync(cache,{recursive:true,force:true})}
