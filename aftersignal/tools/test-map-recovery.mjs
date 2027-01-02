import {playtest} from './playtest.mjs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {inShape} from '../worldgen/shape.ts'
// Default to a saved snapshot. --live explicitly requests one uncached area.
const live=process.argv.includes('--live')
assert.ok(process.env.ROTLINE_OSM_CACHE)
if(live)delete process.env.ROTLINE_OSM_ENDPOINT
else process.env.ROTLINE_OSM_ENDPOINT='off'
await playtest({production:true,port:5368},async({open,restart})=>{
  const id=randomUUID(),key='osm-48.6729,44.4547~map'
  const a=await open('vector',id,{region:'training',enter:false}),p=a.page
  await p.route('**/region-preview?**',route=>new URL(route.request().url()).pathname==='/region-preview'?route.fulfill({contentType:'text/html',body:'<html>fallback</html>'}):route.continue())
  const gameUrl=p.url()
  for(const i of [0,1]){
   if(i){await p.goto(gameUrl);a.me=undefined}
   if(i){await p.setViewportSize({width:800,height:600});await p.keyboard.press('F2')}
   await p.locator('#choose').click()
   await p.locator('#search').fill('48.6729,44.4547')
   const response=p.waitForResponse(r=>r.url().includes('/api/region-preview?region=osm-48.6729')&&r.status()===200&&r.request().method()===(live&&!i?'POST':'GET'),{timeout:45000})
   const searchTime=performance.now()
   await p.locator('#search').press('Enter')
   if(live&&!i)await p.locator('#fastSpawn').filter({hasText:'Скачать'}).waitFor()
   else await p.locator('#previewButtons').waitFor({timeout:30000})
   await a.shot('vector-map-'+i)
   const start=performance.now()
   await p.locator('#fastSpawn').click()
   const data=await (await response).json()
   assert.equal(data.header.id,key);assert.ok(data.header.vector&&!data.header.testFixture)
   await a.wait((m,w)=>m.online&&w.geo?.id===key,'spawn',30000)
   await p.locator('#task').waitFor()
   const ms=Math.round(performance.now()-start)
   const {x,y}=a.me
   for(const k of ['w','s','a','d']){
    await p.keyboard.down(k);await p.waitForTimeout(500);await p.keyboard.up(k)
    if(Math.hypot(a.me.x-x,a.me.y-y)>.4)break
   }
   assert.ok(Math.hypot(a.me.x-x,a.me.y-y)>.4)
   const selected=await p.evaluate(key=>JSON.parse(localStorage.getItem('rotline:landing:'+key)),key)
   const hit=data.landings.find(v=>inShape({x:1024,y:1024},data.footprints[v.index]))
   console.log({selected,hit:hit?.id})
   if(hit)assert.equal(selected?.id,hit.id)
   console.log({ms,total:Math.round(performance.now()-searchTime),restart:!!i,x,y,count:data.header.count,modeled:data.header.modeled})
   await a.shot('vector-game-'+i)
   await p.goto('about:blank')
   if(!i)await restart(()=>{process.env.ROTLINE_OSM_ENDPOINT='off'})
  }
 })
