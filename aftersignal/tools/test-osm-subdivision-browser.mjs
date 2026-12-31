import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync,mkdtempSync,rmSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {createHash,randomUUID} from 'node:crypto'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {parseOverpass} from '../worldgen/osm-provider.ts'
import {extractLayer} from '../worldgen/osm.ts'
import {generateLive} from '../worldgen/generate.ts'
import {playtest} from './playtest.mjs'
import {queryBoxes,sliceFixture} from '../tests/fixtures/osm-partition-fixture.mjs'
// Real browser/server flow through a LOOPBACK TEST fixture. Its shifted
// artificial geometry is NOT a real OSM Volgograd or proof of host egress.
const fixture=JSON.parse(readFileSync(new URL('../tests/fixtures/osm-provider-krasnodar.json',import.meta.url),'utf8'))
fixture.osm3s.copyright='ARTIFICIAL OSM-format test data, NOT genuine Volgograd'
// Offset the purely artificial district so both geographic halves contain real test buildings.
for(const n of fixture.elements)if(n.type==='node'){n.lat+=48.712-45.04+.0007;n.lon+=44.498-38.98}
const cache=mkdtempSync(join(tmpdir(),'rotline-osm-split-browser-')),calls=[],parts=[]
const provider=createServer(async(req,res)=>{
 if(req.method!=='POST'||req.url!=='/api/interpreter'){res.writeHead(404).end();return}
 let raw='';for await(const chunk of req)raw+=chunk
 const query=new URLSearchParams(raw).get('data'),boxes=queryBoxes(query)
 calls.push(boxes);assert.match(query,/\(\._;>>;\);/)
 if(calls.length===1){res.writeHead(504).end('TEST resource rejection for whole district');return}
 const page=sliceFixture(fixture,boxes);parts.push(page.elements)
 page.osm3s={...page.osm3s,timestamp_osm_base:'2000-01-01T00:00:0'+(calls.length-1)+'Z'}
 res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(page))
})
provider.listen(0,'127.0.0.1');await once(provider,'listening')
process.env.ROTLINE_OSM_ENDPOINT='http://127.0.0.1:'+provider.address().port+'/api/interpreter'
process.env.ROTLINE_OSM_TEST_FIXTURE='1';process.env.ROTLINE_OSM_CACHE=cache;process.env.ROTLINE_OSM_PREWARM='off'
const region='osm-48.712,44.498~map'
const centre={lat:48.712,lon:44.498},layer=extractLayer(parseOverpass(JSON.stringify(fixture)).all,centre),terrain=layer.features.length>30?'city':layer.features.length>0?'rural':'forest'
const expected=generateLive(layer,{...centre,name:'ТЕСТОВЫЙ СНИМОК · OSM 48.7120, 44.4980',kind:'osm',id:region,mode:'map',seed:region.slice(0,-4),source:'full-test-fixture',date:'2000-01-01T00:00:01.000Z',terrain}).scene.map.overview
let source,firstLandings
async function selectAndEnter(label,port,cached){
 const world=district('training',buildScene('training'));world.mobs=[]
 await playtest({world,port,production:true},async({open})=>{
  const a=await open(label,randomUUID(),{enter:false}),p=a.page
  await p.locator('#choose').click();await p.locator('#earth').waitFor()
  const got=p.waitForResponse(r=>r.url().includes('region-preview?')&&r.url().includes('osm-48.712')&&r.status()===200,{timeout:65000})
  await p.locator('#real button').filter({hasText:'Волгоград'}).click()
  const map=await(await got).json();assert.equal(map.header.id,region);assert.equal(map.header.kind,'osm');assert.equal(map.header.modeled,0);assert.equal(map.header.testFixture,true);assert.ok(map.landings.length>10)
  assert.deepEqual(map.footprints,expected.footprints,'exact full-fixture building shapes');assert.deepEqual(map.paths,expected.paths,'exact full-fixture road paths');
  for(let i=0;i<2;i++){const other=new Set(parts[1-i].map(e=>e.type+':'+e.id)),unique=parts[i].filter(e=>e.type==='way'&&!other.has(e.type+':'+e.id));assert.ok(unique.some(e=>e.tags?.building),'each half contributes unique building geometry');assert.ok(unique.some(e=>e.tags?.highway),'each half contributes unique roads')}
  assert.equal(map.header.date,'2000-01-01T00:00:01.000Z');assert.equal(calls.length,3,'initial resource refusal + two exact half bbox queries only')
  const [file]=readdirSync(cache);const stored=readFileSync(join(cache,file)),raw=stored.subarray(stored.indexOf(10)+1),digest=createHash('sha256').update(raw).digest('hex'),merged=JSON.parse(raw.toString())
  assert.equal(map.header.source,digest);assert.equal(merged.rotline_partition.tiles.length,2);assert.equal(merged.elements.length,fixture.elements.length)
  if(cached){assert.equal(map.header.source,source);assert.deepEqual(map.landings,firstLandings)}else{source=map.header.source;firstLandings=map.landings}
  await p.locator('#previewButtons').waitFor();assert.match(await p.locator('#details').innerText(),/ТЕСТОВАЯ/)
  await p.locator('#planet').press('ArrowRight');await p.locator('#landingStatus').filter({hasText:'Точка высадки'}).waitFor()
  await a.shot(label+'-map-TEST-ONLY')
  await p.locator('#accept').click();await a.enter();await a.wait((m,w)=>w.region===region,'server-entered merged region',25000)
  assert.equal(calls.length,3,'entry and restart reuse pinned data')
  await a.shot(label+'-world-TEST-ONLY')
  console.log(`Actual Chromium ${cached?'provider-off restart':'whole-area HTTP504 recovery'}: ${map.footprints.length} TEST footprints, ${map.landings.length} actual playable fixture landing choices, zero modeled footprints; exact pinned source ${source}. NOT geographic Volgograd.`)
 })
}
try{
 await selectAndEnter('osm-partition',5394,false)
 process.env.ROTLINE_OSM_ENDPOINT='off'
 await selectAndEnter('osm-partition-restart',5395,true)
}finally{provider.closeAllConnections?.();await new Promise(r=>provider.close(r));rmSync(cache,{recursive:true,force:true})}
