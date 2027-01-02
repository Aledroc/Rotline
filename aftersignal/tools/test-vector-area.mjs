import {playtest} from './playtest.mjs'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

// Explicit replay of an already downloaded area. No public tile traffic.
const dir=process.env.ROTLINE_REPLAY_AREA
if(!dir)throw Error('Set ROTLINE_REPLAY_AREA to the saved z14 x-y.pbf files for 48.655,44.438')
if(process.env.ROTLINE_REPLAY_CHILD==='1'){
 globalThis.fetch=async url=>{
  if(url==='https://tiles.openfreemap.org/planet')return Response.json({maxzoom:14,tiles:[url+'/20261227_080001_pt/{z}/{x}/{y}.pbf']})
  const m=String(url).match(/\/14\/(\d+)\/(\d+)\.pbf$/)
  if(!m||process.env.ROTLINE_REPLAY_OFFLINE)throw Error('Unexpected request '+url)
  return new Response(readFileSync(dir+'/'+m[1]+'-'+m[2]+'.pbf'))
 }
}else{
 process.env.ROTLINE_REPLAY_CHILD='1'
 process.env.NODE_OPTIONS='--import='+import.meta.url
 delete process.env.ROTLINE_OSM_CACHE
 delete process.env.ROTLINE_OSM_ENDPOINT
 await playtest({production:true,port:5368},async({open,restart})=>{
  const id=randomUUID(),key='osm-48.655,44.438~map'
  const a=await open('vector',id,{region:'training',enter:false}),p=a.page
  const gameUrl=p.url()
  for(const i of [0,1]){
   if(i){await p.goto(gameUrl);a.me=undefined}
   if(i){await p.setViewportSize({width:800,height:600});await p.keyboard.press('F2')}
   await p.locator('#choose').click()
   await p.locator('#search').fill('48.655,44.438')
   const response=p.waitForResponse(r=>r.url().includes('region-preview?region=osm-48.655')&&r.status()===200&&r.request().method()==='GET'&&(i||r.url().includes('area=download')),{timeout:45000})
   const searchTime=performance.now()
   await p.locator('#search').press('Enter')
   if(!i)await p.locator('#fastSpawn').filter({hasText:'Скачать'}).waitFor()
   if(i)await p.locator('#previewButtons').waitFor({timeout:30000})
   await a.shot('vector-map-'+i)
   const start=performance.now()
   await p.locator('#fastSpawn').click()
   const data=await (await response).json()
   assert.equal(data.header.id,key);assert.ok(data.header.vector&&!data.header.testFixture)
   await a.wait((m,w)=>m.online&&w.geo?.id===key,'spawn',30000)
   await p.locator('#task').waitFor()
   const ms=Math.round(performance.now()-start)
   const {x,y}=a.me
   await p.keyboard.down('w')
   try{await a.wait(m=>Math.hypot(m.x-x,m.y-y)>.4,'move',4000)}finally{await p.keyboard.up('w')}
   console.log({ms,total:Math.round(performance.now()-searchTime),offline:!!i,x,y,count:data.header.count,modeled:data.header.modeled})
   await a.shot('vector-game-'+i)
   await p.goto('about:blank')
   if(!i)await restart(()=>{process.env.ROTLINE_REPLAY_OFFLINE='1'})
  }
 })
}
