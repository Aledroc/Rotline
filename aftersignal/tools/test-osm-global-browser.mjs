import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {inShape} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
// Integration fixture deliberately NOT real Krasnodar or a claim of live OSM.
// Only the explicit loopback test mode may accept this marked response.
const fixture=readFileSync(new URL('../tests/fixtures/osm-provider-krasnodar.json',import.meta.url))
let requests=0
const source=createServer(async(req,res)=>{
 if(req.method!=='POST'||req.url!=='/api/interpreter'){res.writeHead(404).end();return}
 let raw='';for await(const chunk of req)raw+=chunk
 const data=new URLSearchParams(raw).get('data')
 assert.match(data,/45\./);assert.match(data,/38\./)
 requests++;res.writeHead(200,{'Content-Type':'application/json'}).end(fixture)
})
source.listen(0,'127.0.0.1');await once(source,'listening')
const cache=mkdtempSync(join(tmpdir(),'rotline-osm-global-'))
process.env.ROTLINE_OSM_ENDPOINT='http://127.0.0.1:'+source.address().port+'/api/interpreter'
process.env.ROTLINE_OSM_CACHE=cache;process.env.ROTLINE_OSM_TEST_FIXTURE='1'
try{
 const scene=buildScene('training'),world=district('training',scene);world.mobs=[]
 await playtest({world,port:5314,production:true},async({open})=>{
  const a=await open('osm-global',randomUUID(),{enter:false}),p=a.page
  await p.locator('#choose').click();await p.locator('#earth').waitFor()
  await p.locator('#search').fill('45.04, 38.98')
  const before=await p.evaluate(()=>localStorage.getItem('district'))
  await p.route('**/region-preview?*osm-45.04*',route=>route.fulfill({json:{header:{id:'wrong-district'},landings:[]}}),{times:1})
  await p.locator('#find').click()
  await p.locator('#retryDistrict').waitFor()
  assert.match(await p.locator('#details').innerText(),/не соответствует/)
  await p.locator('#retryDistrict + #real button').filter({hasText:'Вадуц'}).click()
  await p.locator('#previewButtons').waitFor()
  assert.match(await p.locator('#place').innerText(),/Вадуц/)
  assert.equal(await p.evaluate(()=>localStorage.getItem('district')),before)
  assert.ok(await p.locator('#retryDistrict').isHidden())
  await p.locator('#search').fill('45.04, 38.98')
  assert.ok(await p.locator('#accept').isDisabled())
  assert.ok(await p.locator('#previewButtons').isHidden())
  assert.equal(await p.evaluate(()=>localStorage.getItem('district')),before)
  // A captive portal can return HTML instead of a map. No wrong district
  // may be accepted, and a retry must reuse the selected coordinates.
  await p.route('**/region-preview?*',route=>route.fulfill({contentType:'text/html',body:'<html></html>'}),{times:1})
  await p.locator('#search').press('Enter')
  await p.locator('#retryDistrict').waitFor()
  assert.ok(await p.locator('#accept').isDisabled())
  assert.match(await p.locator('#details').innerText(),/Не удалось прочитать карту/)
  await a.shot('osm-retry')
  await p.setViewportSize({width:800,height:600});await p.keyboard.press('F2')
  await p.locator('#retryDistrict').scrollIntoViewIfNeeded()
  await a.shot('osm-retry-compact')
  const got=p.waitForResponse(r=>r.url().includes('/region-preview?')&&r.url().includes('osm-45.04')&&r.status()===200)
  await p.locator('#retryDistrict').click()
  const data=await(await got).json()
  await p.setViewportSize({width:1280,height:720});await p.keyboard.press('F2')
  assert.equal(data.header.kind,'osm');assert.equal(data.header.testFixture,true);assert.ok(data.landings.length);assert.ok(data.landings.some(v=>v.label==='Больница'&&v.levels===2&&v.levelSource==='tag'),'explicit 2-storey hospital fixture')
  await p.locator('#previewButtons').waitFor();assert.match(await p.locator('#details').textContent(),/ТЕСТОВАЯ/)
  const map=p.locator('#planet'),status=p.locator('#landingStatus')
  await map.press('ArrowLeft')
  assert.ok((await status.innerText()).includes('Точка высадки · '+data.landings.at(-1).label))
  await map.press('ArrowRight')
  assert.ok((await status.innerText()).includes('Точка высадки · '+data.landings[0].label))
  await a.shot('osm-keyboard')
  await map.press('Home')
  assert.match(await status.innerText(),/обычной точки/)
  const viable=data.landings.map(row=>{const ring=data.footprints[row.index][0];const pt={x:ring.reduce((a,b)=>a+b[0],0)/ring.length,y:ring.reduce((a,b)=>a+b[1],0)/ring.length};return {row,pt}}).filter(x=>inShape(x.pt,data.footprints[x.row.index])).sort((a,b)=>distance(a.pt,{x:1024,y:1024})-distance(b.pt,{x:1024,y:1024}))
  assert.ok(viable.length);const {row,pt}=viable[0]
  const rect=await p.locator('#planet').boundingBox(),x=rect.x+(300+(pt.x-1024)*600/2048)*rect.width/600,y=rect.y+(300-(pt.y-1024)*600/2048)*rect.height/600
  await p.mouse.move(x,y);await p.mouse.wheel(0,-2200);await p.waitForTimeout(130);await p.mouse.click(x,y)
  await p.locator('#landingStatus').filter({hasText:'Точка высадки'}).waitFor()
  assert.match(await p.locator('#landingStatus').textContent(),/ТЕСТОВАЯ/)
  await a.shot('osm-provider-fixture-house')
  await p.locator('#accept').click();await a.enter();await a.wait((m,w)=>w.region===data.header.id&&distance(m,row.near)<36,'server selected house',25000)
  assert.equal(requests,1,'preview and entry share one cached request')
  console.log('Actual Chromium OSM integration using marked loopback fixture: request, data conversion, house preview, server spawn, one provider request')
 })
}finally{source.closeAllConnections?.();await new Promise(r=>source.close(r));rmSync(cache,{recursive:true,force:true})}
