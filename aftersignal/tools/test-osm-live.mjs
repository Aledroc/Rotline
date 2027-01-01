// Explicit online smoke test. Never part of unattended CI.
import assert from 'node:assert/strict'
import {playtest} from './playtest.mjs'
import {OSM} from '../worldgen/catalog.ts'

await playtest({port:5339,production:true},async({open})=>{
 const a=await open('osm-live',undefined,{enter:false}),p=a.page
 await p.waitForFunction(()=>localStorage.getItem('district')!==null)
 assert.equal(await p.evaluate(()=>localStorage.getItem('district')),OSM[0].map.id)
 await p.locator('#choose').click()
 const coast=process.argv.includes('--coast'),forest=process.argv.includes('--forest'),city=process.argv.includes('--krasnodar')
 const prefix=forest?'44.7126,39.5559':city?'45.04,38.98':coast?'4.7633':'47.142'
 await p.locator('#search').fill(forest?'44.7126, 39.5559':city?'45.04, 38.98':coast?'4.7633, -2.0022':'47.142, 9.522')
 const response=p.waitForResponse(r=>r.url().includes('/region-preview?')&&decodeURIComponent(r.url()).includes('osm-'+prefix)&&r.request().method()==='GET'&&r.status()!==202,{timeout:155000})
 if(city&&process.argv.includes('--shortcut'))await p.locator('#real button').filter({hasText:'Краснодар'}).click()
 else await p.locator('#find').click()
 const res=await response,data=await res.json()
 assert.ok(res.ok(),data.error)
 assert.equal(data.header.kind,'osm')
 assert.ok(!data.header.testFixture&&data.landings.length>0)
 await p.locator('#previewButtons').waitFor()
 console.log('OSM',data.header.count-data.header.modeled,'modeled',data.header.modeled)
 await a.shot(forest?'osm-forest':city?'osm-krasnodar':coast?'osm-coast':'osm-live')
 if(city){
  assert.equal(data.header.id,'osm-45.04,38.98~map')
  assert.ok(data.header.count>data.header.modeled)
  await p.locator('#planet').press('ArrowRight')
  await p.locator('#landingStatus').filter({hasText:'Точка высадки'}).waitFor()
  await a.shot('osm-krasnodar-house')
 }
 await p.locator('#accept').click()
 await a.enter()
 await a.wait((_,w)=>w.region===data.header.id,'live OSM district',25000)
 console.log(data.header.id,data.header.date,data.landings.length,'accessible buildings')
})
