import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {randomUUID} from 'node:crypto'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
// A loopback-only artificial OSM-format fixture translated to the desired
// coordinate. It verifies the server boot/import/cache path, NOT Volgograd.
const fixture=JSON.parse(readFileSync(new URL('../tests/fixtures/osm-provider-krasnodar.json',import.meta.url),'utf8'))
fixture.osm3s.copyright='ARTIFICIAL OSM-format test geometry; NOT authentic OpenStreetMap or Volgograd'
for(const n of fixture.elements)if(n.type==='node'){n.lat+=48.712-45.04;n.lon+=44.498-38.98}
let requests=0
const provider=createServer(async(req,res)=>{
 if(req.method!=='POST'||req.url!=='/api/interpreter'){res.writeHead(404).end();return}
 let raw='';for await(const chunk of req)raw+=chunk
 const query=new URLSearchParams(raw).get('data')
 assert.match(query,/48\.70/);assert.match(query,/44\.48/)
 requests++
 res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(fixture))
})
provider.listen(0,'127.0.0.1');await once(provider,'listening')
const cache=mkdtempSync(join(tmpdir(),'rotline-volgograd-'))
process.env.ROTLINE_OSM_ENDPOINT='http://127.0.0.1:'+provider.address().port+'/api/interpreter'
process.env.ROTLINE_OSM_TEST_FIXTURE='1';process.env.ROTLINE_OSM_CACHE=cache;process.env.ROTLINE_OSM_PREWARM='volgograd'
try{
 const world=district('training',buildScene('training'));world.mobs=[]
 await playtest({world,port:5393,production:true},async({open})=>{
  const a=await open('volgograd',randomUUID(),{enter:false}),p=a.page
  await p.locator('#choose').click();await p.locator('#earth').waitFor()
  const got=p.waitForResponse(r=>r.url().includes('region-preview?')&&r.url().includes('osm-48.712')&&r.status()===200)
  await p.locator('#real button').filter({hasText:'Волгоград'}).click()
  const map=await(await got).json();assert.equal(map.header.id,'osm-48.712,44.498~map');assert.equal(map.header.testFixture,true)
  await p.locator('#previewButtons').waitFor();assert.match(await p.locator('#details').innerText(),/ТЕСТОВАЯ/)
  assert.equal(requests,1,'startup and selection share one actual server request')
  await p.locator('#planet').press('ArrowRight');await p.locator('#accept').click();await a.enter()
  await a.wait((m,w)=>w.region===map.header.id,'server-entered test region',25000)
  assert.equal(requests,1,'entry reuses the same pinned source')
  await a.shot('volgograd-server-path-test-only')
  console.log('Volgograd server prewarm / globe / enter shared a single explicitly artificial fixture, no real geographic claim.')
 })
}finally{provider.closeAllConnections?.();await new Promise(r=>provider.close(r));rmSync(cache,{recursive:true,force:true})}
