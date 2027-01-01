import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {randomUUID,createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {osmBounds,parseOverpass} from '../worldgen/osm-provider.ts'
import {geodesic,projector} from '../worldgen/geo.ts'
import {distance} from '../worldgen/spatial.ts'
import {panPreview,clampPreviewCentre,previewPoint} from '../cartography.ts'
import {playtest} from './playtest.mjs'
// Actual immutable Krasnodar source + independent explicitly NOT geographical
// loopback adjacent fixture and deliberate HTTP403. No public tile/API traffic.
const temp=mkdtempSync(join(tmpdir(),'rotline-native-edge-')),cache=join(temp,'cache'),posts=[],requests=[],tiles=[]
const base={lat:45.04,lon:38.98},exact='osm-45.04,38.98~map',key=point=>'osm-'+Number(point.lat.toFixed(4))+','+Number(point.lon.toFixed(4))+'~map'
const input='geo/krasnodar.json.gz',packed=readFileSync(input),raw=readFileSync('tests/fixtures/osm-provider-krasnodar.json')
const receipt=join(temp,'receipt.json');writeFileSync(receipt,JSON.stringify({...base,license:'ODbL-1.0',format:'overpass-json',sourceUrl:'https://overpass.private.coffee/api/interpreter',sourceSha256:createHash('sha256').update(packed).digest('hex'),date:parseOverpass(gunzipSync(packed)).date,coverage:osmBounds(base)}))
process.env.ROTLINE_OSM_ENDPOINT='off';process.env.ROTLINE_OSM_CACHE=cache;process.env.ROTLINE_OSM_PREWARM='off'
const source=createServer(async(req,res)=>{
 if(req.method!=='POST'||req.url!=='/api/interpreter'){res.writeHead(404).end();return}
 let text='';for await(const chunk of req)text+=chunk
 const query=new URLSearchParams(text).get('data'),box=query.match(/\((-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+),(-?\d+\.\d+)\)/);assert.ok(box)
 const centre={lat:(Number(box[1])+Number(box[3]))/2,lon:(Number(box[2])+Number(box[4]))/2};posts.push(centre)
 if(posts.length===1){res.writeHead(200,{'Content-Type':'application/json'}).end(raw);return}
 res.writeHead(403,{'Content-Type':'text/plain'}).end('TEST provider denial')
})
try{
 const report=JSON.parse(execFileSync(process.execPath,['tools/import-osm-region.mjs',input,receipt],{encoding:'utf8'}));assert.equal(report.source,'openstreetmap')
 source.listen(0,'127.0.0.1');await once(source,'listening')
 process.env.ROTLINE_OSM_ENDPOINT='http://127.0.0.1:'+source.address().port+'/api/interpreter';process.env.ROTLINE_OSM_TEST_FIXTURE='1'
 const world=district('training',buildScene('training'));world.mobs=[]
 await playtest({world,production:true,port:5479},async({open,expectHttpFailure})=>{
  const v=await open('native-edge',randomUUID(),{enter:false,beforeGoto:async page=>{
   // Inspect only the actual scale/compass labels drawn by native Canvas;
   // never mutate a game variable or force a server handler.
   await page.addInitScript(()=>{const fill=CanvasRenderingContext2D.prototype.fillText;window.nativeScale={};CanvasRenderingContext2D.prototype.fillText=function(text,...args){if(this.canvas.id==='planet'){if(/^Север [↑→↓←]$/.test(String(text)))window.nativeScale.compass=text;else if(/^\d+ м$/.test(String(text)))window.nativeScale.scale=text}return fill.call(this,text,...args)}})
   page.on('request',r=>{const u=new URL(r.url());if(u.pathname==='/region-preview'&&r.method()==='GET'){const row={region:u.searchParams.get('region'),ticket:u.searchParams.get('preview'),url:u.pathname+u.search};if(!requests.some(x=>x.url===row.url)){requests.push(row);if(posts.length>=1&&row.region!==exact&&!requests.some(x=>x.region===row.region&&x!==row))expectHttpFailure(row.url,503)}}})
   await page.route('https://tile.openstreetmap.org/**',r=>{tiles.push(new URL(r.request().url()).pathname);return r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#617269"/><text x="12" y="128" fill="white">TEST TILE · НЕ OSM</text></svg>'})})
  }}),p=v.page,planet=p.locator('#planet'),city=p.locator('#cityMap')
  const result=(region,status)=>p.waitForResponse(r=>new URL(r.url()).pathname==='/region-preview'&&new URL(r.url()).searchParams.get('region')===region&&r.status()===status&&r.request().method()==='GET',{timeout:90000})
  const scale=()=>p.evaluate(()=>({...window.nativeScale})),stored=()=>p.evaluate(region=>({district:localStorage.getItem('district'),landing:localStorage.getItem('rotline:landing:'+region)}),exact)
  const distinct=()=>[...new Set(requests.map(x=>x.region))]
  await p.locator('#choose').click();const loaded=result(exact,200);await p.locator('#real button').filter({hasText:'Краснодар'}).click();const actual=await(await loaded).json();assert.ok(actual.header.kind==='osm'&&!actual.header.testFixture&&actual.landings.length>100);await p.locator('#previewButtons').waitFor()
  await planet.press('ArrowRight');const row=actual.landings[0];await p.locator('#landingStatus').filter({hasText:'Точка высадки'}).waitFor()
  // The chosen house approach is at the centre, except for the native bounds
  // clamp. Click its exact displayed marker through the real pointer path.
  const c=clampPreviewCentre(row.near,16),k=16*600/2048,box=await planet.boundingBox()
  await p.mouse.click(box.x+(300+(row.near.x-c.x)*k)*box.width/600,box.y+(300-(row.near.y-c.y)*k)*box.height/600)
  await p.locator('#accept').click();const prior=await stored();assert.equal(prior.district,exact);assert.equal(JSON.parse(prior.landing).id,row.id);assert.equal(posts.length,0)
  const again=result(exact,200);await p.locator('#choose').click();await again;await p.locator('#previewButtons').waitFor();await planet.press('Home');await p.locator('#turnPreview').click()
  let rect=await planet.boundingBox();await p.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await p.mouse.wheel(0,-462);await p.waitForTimeout(150)
  const nativeScale=await scale();assert.deepEqual(nativeScale,{compass:'Север →',scale:'256 м'})
  async function drag(from,to,release=true){
   const r=await planet.boundingBox(),x=r.x+r.width*.5,y=r.y+r.height*from,dy=r.height*(to-from)
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+dy,{steps:10})
   if(release)await p.mouse.up()
   return {dx:0,dy:dy*600/(await planet.evaluate(e=>e.clientHeight)),x,y}
  }
  // Recover the exact actual pixel->world pan; CSS fractional bounding box
  // and rounded PointerEvent pixels can differ by at most one CSS pixel.
  const short=await drag(.62,.44);const zoom=Math.exp(462*.0015),centre=panPreview({x:1024,y:1024},short.dx,short.dy,1,zoom).centre
  await p.waitForTimeout(1100);assert.deepEqual(distinct(),[exact]);assert.equal(posts.length,0);assert.ok(await planet.isVisible())
  const canceled=await drag(.80,.28,false);await p.locator('#mapHelp').filter({hasText:'Отпустите'}).waitFor();await p.mouse.move(canceled.x,canceled.y,{steps:10});await p.mouse.up();await p.waitForTimeout(1100);assert.deepEqual(distinct(),[exact]);assert.match(await p.locator('#mapHelp').innerText(),/За краем/)
  await v.shot('actual-native-edge-real-first-district')
  const over=await drag(.80,.28,false);await p.locator('#mapHelp').filter({hasText:'Отпустите'}).waitFor();await v.shot('actual-native-edge-release-hint');assert.deepEqual(distinct(),[exact]);assert.equal(posts.length,0);const wanted=panPreview(centre,over.dx,over.dy,1,zoom).wanted,expected=projector(base).unproject(wanted)
  // Subscribe before release. Expected adjacent identifier is computed by
  // the actual geographic inverse, not by moving to some fixed city.
  const pending=p.waitForResponse(r=>new URL(r.url()).pathname==='/region-preview'&&new URL(r.url()).searchParams.get('region')!==exact&&r.status()===200&&r.request().method()==='GET',{timeout:90000})
  await p.mouse.up();await city.waitFor();const geo=await city.evaluate(e=>({lat:Number(e.dataset.lat),lon:Number(e.dataset.lon),zoom:Number(e.dataset.zoom)}));assert.ok(geodesic(geo,expected)<12,'screen/WGS84 inverse matches real handoff');assert.equal(geo.zoom,16);assert.ok(geodesic(base,geo)>600);await p.waitForTimeout(250);assert.equal(posts.length,0);assert.deepEqual(await stored(),prior)
  const adjacent=await(await pending).json(),adjacentKey=adjacent.header.id;assert.equal(adjacentKey,key(geo));assert.notEqual(adjacentKey,exact);assert.equal(adjacent.header.testFixture,true);assert.ok(adjacent.landings.length>0);await p.locator('#previewButtons').waitFor();assert.deepEqual(await scale(),nativeScale);assert.match(await p.locator('#details').innerText(),/ТЕСТОВАЯ/);assert.match(await p.locator('#landingStatus').innerText(),/Выберите здание/);assert.deepEqual(await stored(),prior);assert.equal(posts.length,1);await v.shot('actual-native-edge-adjacent-marked-fixture')
  // Return to browse, even at z16, must not trigger an automatic loop.
  await p.locator('#backEarth').click();await city.waitFor();await p.waitForTimeout(1200);assert.equal(posts.length,1);assert.deepEqual(distinct(),[exact,adjacentKey])
  // Explicit re-selection uses validated cache. Zoom/rotation on ordinary
  // explicit return intentionally follow old semantics, not an edge intent.
  await p.locator('#zoomDistrict').click();await p.locator('#previewButtons').waitFor();await p.setViewportSize({width:800,height:600});await planet.waitFor()
  // Now use whole-map pan in compact UI. This next distinct real request is
  // deliberately rejected by the loopback provider, with no silent fallback.
  const fail=p.waitForResponse(r=>new URL(r.url()).pathname==='/region-preview'&&![exact,adjacentKey].includes(new URL(r.url()).searchParams.get('region'))&&r.status()===503&&r.request().method()==='GET',{timeout:90000})
  await drag(.8,.3,false);assert.equal(posts.length,1);await p.locator('#mapHelp').filter({hasText:'Отпустите'}).waitFor();await p.mouse.up();const deniedResponse=await fail,fault=await deniedResponse.json(),deniedKey=new URL(deniedResponse.url()).searchParams.get('region')
  assert.deepEqual(fault,{error:'Провайдер OSM отказал (HTTP 403)',code:'HTTP',status:403});await p.locator('#retryDistrict').waitFor();assert.ok(await city.isVisible());assert.ok(await planet.isHidden());assert.ok(await p.locator('#accept').isDisabled());assert.match(await p.locator('#details').innerText(),/HTTP 403/);assert.deepEqual(await stored(),prior);await p.waitForTimeout(1700);assert.equal(posts.length,2);assert.deepEqual(distinct(),[exact,adjacentKey,deniedKey]);await v.shot('actual-native-edge-compact-error')
  await p.locator('#cancel').click();await p.setViewportSize({width:1280,height:720});await v.enter();await v.wait((m,w)=>w.region===exact&&distance(m,row.near)<36,'old committed real house remains after refused neighbor',25000);await v.shot('actual-native-edge-original-house-entry')
  console.log('ROTLINE_NATIVE_EDGE_BROWSER '+JSON.stringify({realMap:exact,realBuildings:actual.header.count,realLandings:actual.landings.length,ordinaryPanNoRequest:true,outAndBackNoRequest:true,releaseOnly:true,adjacent:adjacentKey,adjacentDistance:geodesic(base,geo),inverseError:geodesic(geo,expected),nativeScale,adjacentTestFixture:true,adjacentLandings:adjacent.landings.length,failed:deniedKey,denial:fault,providerPosts:posts.length,distinctRegions:distinct(),oldCommitIntact:true,noAutoLoop:true,publicTileRequests:0,fixtureTileRequests:tiles.length,actualRealSpawnDistance:distance(v.me,row.near),compact:true}))
 })
}finally{source.closeAllConnections?.();if(source.listening)await new Promise(r=>source.close(r));rmSync(temp,{recursive:true,force:true})}
