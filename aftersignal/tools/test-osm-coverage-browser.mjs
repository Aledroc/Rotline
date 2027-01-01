import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {randomUUID,createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync,writeFileSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {execFileSync} from 'node:child_process'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {osmBounds,parseOverpass} from '../worldgen/osm-provider.ts'
import {osmSnapshotFile} from '../worldgen/osm-cache-path.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
// Real owned licensed exact Krasnodar map only. No wider coverage is
// fabricated; the independent official extract was unavailable in cloud.
const temp=mkdtempSync(join(tmpdir(),'rotline-coverage-browser-')),base={lat:45.04,lon:38.98},exact='osm-45.04,38.98~map',input='geo/krasnodar.json.gz',packed=readFileSync(input),raw=gunzipSync(packed),date=parseOverpass(raw).date,digest=createHash('sha256').update(raw).digest('hex'),posts=[],seen=[],connections=[]
const receipt=join(temp,'receipt.json');writeFileSync(receipt,JSON.stringify({...base,license:'ODbL-1.0',format:'overpass-json',sourceUrl:'https://overpass.private.coffee/api/interpreter',sourceSha256:createHash('sha256').update(packed).digest('hex'),date,coverage:osmBounds(base)}))
process.env.ROTLINE_OSM_CACHE=join(temp,'cache');process.env.ROTLINE_OSM_PREWARM='off'
const source=createServer(async(req,res)=>{if(req.method==='POST'&&req.url==='/api/interpreter'){let text='';for await(const chunk of req)text+=chunk;posts.push(text);res.writeHead(403,{'Content-Type':'text/plain'}).end('TEST provider denial');return}res.writeHead(404).end()})
try{
 source.listen(0,'127.0.0.1');await once(source,'listening')
 process.env.ROTLINE_OSM_ENDPOINT='http://127.0.0.1:'+source.address().port+'/api/interpreter'
 const cli=(...args)=>JSON.parse(execFileSync(process.execPath,['tools/import-osm-region.mjs',...args],{encoding:'utf8'}))
 const registered=cli('--coverage',input,receipt);assert.equal(registered.source,'openstreetmap');assert.equal(registered.digest,digest)
 const status=cli('--status','45.04','38.98');assert.equal(status.source,'covered-operator-import');assert.equal(status.cache.regionalSources,1);assert.equal(status.cache.files,1)
 assert.deepEqual(readdirSync(process.env.ROTLINE_OSM_CACHE),['source-'+digest+'.osm-source'])
 const world=district('training',buildScene('training'));world.mobs=[]
 await playtest({world,production:true,port:5480},async({open,expectHttpFailure,restart})=>{
  const v=await open('offline-coverage',randomUUID(),{enter:false,beforeGoto:async page=>{
   page.on('request',r=>{const u=new URL(r.url());if(u.pathname==='/region-preview'&&r.method()==='GET'&&!seen.includes(u.search)){seen.push(u.search);if(u.searchParams.get('region')!==exact)expectHttpFailure(u.pathname+u.search,503)}})
   page.on('websocket',ws=>{if(new URL(ws.url()).pathname==='/play'){connections.push(1);ws.on('close',()=>console.log('ROTLINE_COVERAGE_SOCKET_CLOSED'))}})
   page.on('requestfailed',r=>console.log('ROTLINE_COVERAGE_REQUEST_FAILED',r.method(),new URL(r.url()).pathname,r.failure()?.errorText))
  }}),p=v.page,planet=p.locator('#planet'),city=p.locator('#cityMap')
  await p.locator('#choose').click()
  const done=p.waitForResponse(r=>new URL(r.url()).searchParams.get('region')===exact&&r.status()===200&&r.request().method()==='GET',{timeout:90000});await p.locator('#real button').filter({hasText:'Краснодар'}).click();const actual=await(await done).json()
  assert.equal(actual.header.id,exact);assert.equal(actual.header.kind,'osm');assert.equal(actual.header.source,digest);assert.ok(!actual.header.testFixture&&actual.landings.length>100);assert.equal(posts.length,0);await p.locator('#previewButtons').waitFor()
  const alias=readFileSync(osmSnapshotFile(base)),head=JSON.parse(alias.toString().trim());assert.deepEqual(head.sourceRef,{kind:'coverage'});assert.ok(alias.length<4096&&alias.length<raw.length/1000)
  const pinned=cli('--status','45.04','38.98');assert.equal(pinned.source,'pinned-coverage');assert.equal(pinned.cache.files,2);assert.equal(pinned.cache.regionalSources,1)
  await planet.press('ArrowRight');const row=actual.landings[0];await p.locator('#landingStatus').filter({hasText:'Точка высадки'}).waitFor();await v.shot('actual-coverage-real-native-house');await p.locator('#accept').click()
  // The actual user pans beyond the installed regional coverage. Do not
  // pretend the original wider source was installed: exact distinct request
  // reaches only configured local test provider and receives honest error.
  const again=p.waitForResponse(r=>new URL(r.url()).searchParams.get('region')===exact&&r.status()===200&&r.request().method()==='GET',{timeout:90000});await p.locator('#choose').click();await again;await p.locator('#previewButtons').waitFor();await planet.press('Home')
  const box=await planet.boundingBox(),cy=box.y+box.height/2,fail=p.waitForResponse(r=>new URL(r.url()).pathname==='/region-preview'&&new URL(r.url()).searchParams.get('region')!==exact&&r.status()===503&&r.request().method()==='GET',{timeout:90000}),released=p.waitForResponse(r=>new URL(r.url()).pathname==='/region-preview'&&new URL(r.url()).searchParams.get('region')!==exact&&r.status()===204&&r.request().method()==='DELETE',{timeout:90000})
  await p.mouse.move(box.x+box.width*.76,cy);await p.mouse.down();await p.mouse.move(box.x+box.width*.24,cy,{steps:10});assert.equal(posts.length,0);await p.mouse.up()
  const denied=await fail,key=new URL(denied.url()).searchParams.get('region'),fault=await denied.json();assert.deepEqual(fault,{error:'Провайдер OSM отказал (HTTP 403)',code:'HTTP',status:403});await p.locator('#retryDistrict').waitFor();assert.ok(await city.isVisible());assert.ok(await p.locator('#accept').isDisabled());assert.match(await p.locator('#details').innerText(),/выгрузка с полным покрытием/);assert.equal(posts.length,1);assert.equal(Array.from(new Set(readdirSync(process.env.ROTLINE_OSM_CACHE))).length,2,'no pin for outside/denied region');await v.shot('actual-coverage-uncovered-denial')
  // Restored source references are usable even if provider is disabled.
  await released;const rules=p.waitForResponse(r=>new URL(r.url()).pathname==='/world-rules'&&new URL(r.url()).searchParams.get('region')===exact&&r.status()===200&&r.request().method()==='GET');await p.locator('#cancel').click();await (await rules).finished();await p.waitForFunction(()=>document.getElementById('survivalRules').title!=='Проверяем настройки мира…');process.env.ROTLINE_OSM_ENDPOINT='off';await restart()
  // The actual application allows 30s for the initial cold WebSocket entry;
  // the helper's generic 12s locator deadline was shorter than that.
  const coldStart=performance.now();p.setDefaultTimeout(30000)
  try{await v.enter()}catch(e){console.error('ROTLINE_COVERAGE_COLD_ENTRY',JSON.stringify({elapsedMs:performance.now()-coldStart,info:await p.locator('#info').innerText().catch(()=>''),enter:await p.locator('#enter').innerText().catch(()=>''),connections:connections.length}));throw e}
  finally{p.setDefaultTimeout(12000)}
  await v.wait((m,w)=>w.region===exact&&distance(m,row.near)<36,'actual genuine covered house after server restart',35000);const coldEntryMs=performance.now()-coldStart
  assert.ok(coldEntryMs<30000,'actual cold first entry must remain within application startup watchdog');assert.equal(connections.length,1,'no reconnect substituted for cold entry')
  assert.equal(posts.length,1);assert.deepEqual(readFileSync(osmSnapshotFile(base)),alias);await v.shot('actual-coverage-real-offline-entry')

  console.log('ROTLINE_ACTUAL_COVERAGE '+JSON.stringify({actualSource:'licensed bundled Krasnodar exact known extent',registered:registered.digest,realBuildings:actual.header.count,landings:actual.landings.length,aliasBytes:alias.length,rawBytes:raw.length,cache:pinned.cache,providerPostsForCovered:0,outside:key,outsideDenial:fault,providerPosts:posts.length,restartProviderOff:true,coldEntryMs,coldDirectJoinLatencyOpen:coldEntryMs>12000,spawnDistance:distance(v.me,row.near),publicRequests:0,adjacentLiveGeographyNotVerified:true}))
 })
}finally{source.closeAllConnections?.();if(source.listening)await new Promise(r=>source.close(r));rmSync(temp,{recursive:true,force:true})}
