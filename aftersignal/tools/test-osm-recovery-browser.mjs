import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
// This scene uses the actual bundled Krasnodar OSM snapshot. The provider
// is disabled, so an arbitrary city must not be relabelled as real OSM.
process.env.ROTLINE_OSM_ENDPOINT='off'
const world=district('training',buildScene('training'));world.mobs=[]
await playtest({world,port:5392,production:true},async({open})=>{
 const a=await open('osm-recovery',randomUUID(),{enter:false,beforeGoto:async page=>{
  await page.route('**/assets/countries-50m*.json',route=>route.abort())
 }})
 const p=a.page
 await p.locator('#choose').click();await p.locator('#earth').waitFor()
 await a.shot('real-globe-offline')
 // A stale/hung browser request cannot overwrite a later real map.
 await p.route('**/region-preview?*osm-55.75*',async route=>{
  await new Promise(resolve=>setTimeout(resolve,1500))
  await route.fulfill({json:{header:{id:'wrong-district'},landings:[]}}).catch(()=>{})
 },{times:1})
 await p.locator('#search').fill('55.75, 37.62')
 const stale=p.waitForRequest(r=>r.url().includes('region-preview?')&&r.url().includes('osm-55.75'))
 await p.locator('#find').click();await stale
 const got=p.waitForResponse(r=>r.url().includes('region-preview?')&&r.url().includes('osm-45.04')&&r.status()===200)
 await p.locator('#real button').filter({hasText:'Краснодар'}).click()
 const data=await(await got).json()
 assert.equal(data.header.kind,'osm');assert.ok(!data.header.testFixture)
 assert.equal(data.header.lat,45.04);assert.equal(data.header.lon,38.98)
 assert.ok(data.landings.length>0)
 await p.locator('#previewButtons').waitFor()
 await p.waitForTimeout(1700)
 assert.match(await p.locator('#place').innerText(),/Краснодар/)
 assert.ok(await p.locator('#retryDistrict').isHidden())
 assert.ok(await p.locator('#accept').isEnabled())
 await p.locator('#planet').press('ArrowRight')
 await p.locator('#landingStatus').filter({hasText:'Точка высадки'}).waitFor()
 await a.shot('real-krasnodar-offline')
 await p.locator('#accept').click();await a.enter()
 await a.wait((m,w)=>w.region===data.header.id&&distance(m,data.landings[0].near)<36,'actual bundled OSM spawn',25000)
 await a.shot('real-krasnodar-entered')
 console.log('Actual Chromium: offline bundled atlas, stale preview abandoned, real Krasnodar snapshot and house spawn with provider off, not a fixture.')
})
