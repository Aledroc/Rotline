import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {playtest} from './playtest.mjs'

process.env.ROTLINE_OSM_ENDPOINT='off'
delete process.env.ROTLINE_OSM_CACHE
await playtest({production:true,port:5369},async({open})=>{
 for(const [i,coords] of ['48.505,44.4741','48.712,44.498'].entries()){
  const a=await open('osm'+i,randomUUID(),{enter:false,region:'training'}),p=a.page
  if(i){await p.setViewportSize({width:800,height:600});await p.keyboard.press('F2')}
  await p.locator('#choose').click()
  const response=p.waitForResponse(r=>r.url().includes('region-preview?region=osm-'+coords.split(',')[0])&&r.status()===200,{timeout:30000})
  const t=performance.now()
  if(i)await p.locator('#real').getByText('Волгоград',{exact:true}).click()
  else{await p.locator('#search').fill(coords);await p.locator('#search').press('Enter')}
  const start=p.locator('#fastSpawn')
  if(!i){await a.shot('map0');await start.click()}
  const data=await (await response).json()
  assert.equal(data.header.kind,'osm')
  assert.ok(!data.header.testFixture&&!data.header.modeled)
  assert.equal(data.header.id,'osm-'+coords+'~map')
  if(i){
   await p.locator('#previewButtons').waitFor()
   await p.locator('#planet').press('ArrowRight')
   await start.scrollIntoViewIfNeeded()
   await a.shot('map'+i)
   await start.click()
  }
  await p.locator('#task').waitFor()
  await a.wait((m,w)=>m.online&&w.geo?.id===data.header.id,'OSM spawn')
  const ms=Math.round(performance.now()-t)
  const {x,y}=a.me
  const id=await p.evaluate(()=>JSON.parse(localStorage.getItem('rotline:landing:'+localStorage.district))?.id)
  const entry=data.landings.find(v=>v.id===id)
  assert.ok(entry&&Math.hypot(entry.near.x-x,entry.near.y-y)<36)
  await p.keyboard.down('w')
  try{await a.wait(m=>Math.hypot(m.x-x,m.y-y)>.4,'движение героя',2500)}
  finally{await p.keyboard.up('w')}
  await a.shot('game'+i)
  console.log({coords,ms,id,x,y,moved:Math.hypot(a.me.x-x,a.me.y-y)})
 }
})
