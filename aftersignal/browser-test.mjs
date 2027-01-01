import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
import {projector} from './worldgen/geo.ts'
import {snapshotReader} from './network/snapshots.ts'
import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {rmSync,mkdtempSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const executablePath=process.env.WEBVIEW||(['/usr/bin/chromium','/usr/bin/google-chrome'].find(path=>existsSync(path)))
const dir=mkdtempSync(join(tmpdir(),'aftersignal-play-'))
// Keep the routine browser suite independent of external service outages.
// Only the isolated child may consume this labelled geometry. Live coverage:
// tools/test-osm-live.mjs. The two profiles below play on the actual Vaduz snapshot.
let attempts=0
const provider=createServer(async(req,res)=>{
 let raw=''
 for await(const part of req)raw+=part
 const query=new URLSearchParams(raw).get('data')??''
 const bounds=query.match(/way\["highway"\]\(([-.0-9,]+)\)/)
 if(!bounds||req.url!=='/api/interpreter'){res.writeHead(400).end();return}
 if(++attempts===1){res.writeHead(504).end();return}
 const [s,w,n,e]=bounds[1].split(',').map(Number)
 const from=projector({lat:45.04,lon:38.98}),to=projector({lat:(s+n)/2,lon:(w+e)/2})
 const fixture=JSON.parse(readFileSync(new URL('./tests/fixtures/osm-provider-krasnodar.json',import.meta.url),'utf8'))
 for(const node of fixture.elements)if(node.type==='node')Object.assign(node,to.unproject(from.project(node)))
 res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(fixture))
})
provider.listen(0,'127.0.0.1');await once(provider,'listening')
const server=spawn(process.execPath,[process.env.GAME_ENTRY||'server.ts'],{env:{...process.env,ROTLINE_OSM_CACHE:join(dir,'osm'),ROTLINE_OSM_TEST_FIXTURE:'1',
 ROTLINE_OSM_ENDPOINT:'http://127.0.0.1:'+provider.address().port+'/api/interpreter',PORT:'5199',SAVE:join(dir,'world.json')},windowsHide:true,stdio:['ignore','pipe','inherit']})
let browser
try{
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server exit')})])
 browser=await chromium.launch({executablePath,headless:true,timeout:30000})
 console.log(browser.version())
 const errors=[]
 const pages=[]
 const views=[]
 const shot=async(page,name)=>{if(process.env.MAP_OUT)await page.screenshot({path:join(process.env.MAP_OUT,name+'.png')})}
 for(const i of [1,2]){
 const page=await browser.newPage({viewport:{width:1280,height:720},locale:'ru-RU'})
 pages.push(page)
 page.setDefaultTimeout(15000)
 const view={}
 views.push(view)
 page.on('websocket',socket=>{
  const url=new URL(socket.url())
  if(url.pathname!=='/play')return
  view.id=url.searchParams.get('id')
  assert.equal(url.searchParams.get('control'),'2')
  view.controls=[]
  socket.on('framesent',({payload})=>{
   const packet=JSON.parse(payload.toString())
   if(Number.isSafeInteger(packet.inputSeq)&&!packet.key&&Number.isFinite(packet.x)&&Number.isFinite(packet.y)){
    view.controls.push(packet)
    if(view.controls.length>128)view.controls.shift()
   }
  })
  const snapshots=snapshotReader()
  socket.on('framereceived',({payload})=>{
   let packet=JSON.parse(payload.toString())
   if(packet.snapshotV1===1)packet=snapshots.read(packet)
   if(!packet)return
   if(packet.tiles)view.tiles=packet.tiles
   if(packet.directions)view.directions=packet.directions
   if(packet.players)view.world=packet
  })
 })
 page.on('pageerror',err=>errors.push(err.stack))
 page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
 await page.goto('http://127.0.0.1:5199/?profile=1&player='+i)
 await page.locator('#scale').click()
 await page.locator('#choose').click()
 if(i===1){
  await shot(page,'browser-globe')
  const search=page.locator('#search')
  await search.fill('0, 0');await search.press('Enter')
  assert.ok(await page.locator('#accept').isDisabled())
  // A suggested shore is a dynamic OSM district. Entry requires a validated
  // preview, which can arrive after the click and the provider timeout.
  const coast=page.waitForResponse(r=>r.url().includes('/region-preview?region=osm-'),{timeout:45000})
  await page.locator('#shore').filter({hasText:'км'}).click()
  const coastResponse=await coast,coastData=await coastResponse.json()
  assert.ok(coastResponse.ok(),coastData.error)
  assert.equal(coastData.header.kind,'osm')
  assert.equal(coastData.header.testFixture,true)
  assert.equal(attempts,2)
  await page.locator('#previewButtons').waitFor()
  assert.ok(await page.locator('#accept').isEnabled())
  await search.fill('55.79, 49.12');await search.press('Enter')
  await page.locator('#place').filter({hasText:'Казань'}).waitFor()
  await page.locator('#pin').click()
  await page.locator('#queue').click()
  await page.locator('#notice').filter({hasText:'добавлена'}).waitFor()
  await page.locator('#copyCode').click()
  await page.locator('#notice').filter({hasText:'Код'}).waitFor()
  const code=(await page.locator('#notice').innerText()).match(/R\d+-[A-Z0-9]{7}-[A-Z0-9]{7}/)[0]
  assert.ok(!code.includes(','))
  await search.fill(code);await search.press('Enter')
  await page.locator('#place').filter({hasText:'Казань'}).waitFor()
  await page.locator('#real button').nth(1).click()
  await page.locator('#details').filter({hasText:'Медпункт вымышлен'}).waitFor()
 }
 await page.locator('#real button').first().click()
 assert.match(await page.locator('#place').innerText(),/Вадуц/)
 if(i===1){
  await page.locator('#turnPreview').click()
  await page.locator('#mode').selectOption('fill')
  await page.locator('#details').filter({hasText:'Смоделировано ещё'}).waitFor()
  await page.locator('#turnPreview').waitFor()
  await page.locator('#mode').selectOption('map')
  await page.locator('#turnPreview').waitFor()
  await shot(page,'browser-preview')
 }
 await page.locator('#accept').click()
 if(i===2){await page.locator('#customize').click();await page.locator('#createNav button').filter({hasText:'Профессия'}).click();await page.locator('[data-job=medic]').click();await page.locator('#saveBuild').click()}
 const entered=performance.now()
 await page.locator('#enter').click()
 await page.locator('#task').waitFor()
 await page.locator('#use').filter({hasText:'Открыть дверь'}).waitFor()
 console.log('Вход профиля '+i+' в тёплый район',Math.round(performance.now()-entered),'мс')
 assert.equal(view.world.region,'osm-47.141,9.521~map')
 assert.equal(view.tiles.warm.length,81)
 assert.ok(view.tiles.plans.some(p=>p.id===view.world.sites[0].plan))
 }
 const [a,b]=pages
 await a.locator('#clock').filter({hasText:'Игроков: 2'}).waitFor()
 await shot(a,'browser-spawn')
 await a.keyboard.press('Tab')
 await a.keyboard.press('p')
 await b.locator('#task').filter({hasText:'Вам предлагают'}).waitFor()
 await b.keyboard.press('y')
 await a.locator('#bag').filter({hasNotText:'Вода 500 мл'}).waitFor()
 await a.keyboard.press('Tab')
 await a.keyboard.press('e')
 await b.locator('#use').filter({hasText:'Закрыть дверь'}).waitFor()
 await b.keyboard.press('Tab')
 await b.locator('#bag').filter({hasText:'Вода 500 мл × 2'}).waitFor()
 await b.keyboard.press('Tab')
 await b.keyboard.press('m')
 await b.waitForTimeout(300)
 if(process.env.MAP_OUT)await b.screenshot({path:join(process.env.MAP_OUT,'browser-map.png')})
 await b.keyboard.press('Shift+5')
 const until=Date.now()+5000
 while(!views[1].directions&&Date.now()<until)await b.waitForTimeout(100)
 const route=views[1].directions
 assert.ok(route?.mode==='car'&&route.path.distance>700&&route.target===4)
 await b.mouse.move(440,360);await b.mouse.wheel(0,-400)
 await b.waitForTimeout(300)
 await shot(b,'browser-route')
 await b.keyboard.press('r')
 while(!views[1].directions.avoid&&Date.now()<until)await b.waitForTimeout(75)
 const alt=views[1].directions
 assert.ok(alt.avoid&&!alt.path?.lanes.includes(alt.avoid))
 await b.keyboard.press('m')
 await b.locator('#clock').waitFor()
 // Move with real keys. A mapped entrance can face any direction. Only read incoming snapshots.
 const view=views[0],held=new Set()
 const start=view.world.players[view.id]
 // The server can process a release after the latest received position.
 // Let movement settle, then correct any overshoot using a fresh snapshot.
 const controlWait=async(check,label)=>{
  const until=Date.now()+3500
  while(!check()&&Date.now()<until)await a.waitForTimeout(35)
  assert.ok(check(),label)
 }
 const marker=view.controls.at(-1)?.inputSeq??0
 const destination=view.world.sites[0],dx=destination.x-start.x,dy=destination.y-start.y
 const probe=['d','w','a','s'].map((key,i)=>({key,advance:[dx+dy,dy-dx,-dx-dy,dx-dy][i]})).sort((a,b)=>b.advance-a.advance)[0].key
 const pulses=()=>view.controls.filter(p=>p.inputSeq>marker&&(p.x||p.y))
 await a.bringToFront()
 const beforeVisual=await a.evaluate(()=>performance.getEntriesByName('rotline.visual').length)
 await a.keyboard.down(probe)
 await a.waitForTimeout(350)
 await controlWait(()=>pulses().length>=3,'Удержание клавиши не отправило heartbeat')
 assert.ok(pulses().every((p,i,list)=>!i||list[i-1].inputSeq<p.inputSeq),'Номера управления не возрастают')
 await a.waitForFunction(n=>performance.getEntriesByName('rotline.visual').length>n,beforeVisual,{timeout:3500})
 console.log('Rotline intermediate visual paints during confirmed movement',await a.evaluate(n=>performance.getEntriesByName('rotline.visual').length-n,beforeVisual))
 const blurring=pulses().at(-1).inputSeq
 await a.evaluate(()=>window.dispatchEvent(new Event('blur')))
 const neutral=()=>view.controls.find(p=>p.inputSeq>blurring&&!p.x&&!p.y)
 await controlWait(()=>neutral()&&(view.world.inputAck??0)>=neutral().inputSeq,'Blur не отправил подтверждённый нейтральный ввод')
 const frozen={...view.world.players[view.id]},frozenTick=view.world.t
 await controlWait(()=>view.world.t>=frozenTick+4,'Нет тиков после blur')
 assert.equal(view.world.players[view.id].x,frozen.x);assert.equal(view.world.players[view.id].y,frozen.y)
 await a.keyboard.up(probe)
 for(let attempt=0;attempt<4;attempt++){
  for(let step=0;step<60;step++){
   const q=view.world.players[view.id],s=view.world.sites[0]
   const x=s.x-q.x,y=s.y-q.y
   if(Math.hypot(x,y)<1.02)break
   const best=['d','w','a','s'].map((key,i)=>({key,advance:[x+y,y-x,-x-y,x-y][i]}))
     .sort((a,b)=>b.advance-a.advance)[0].key
   for(const key of held)if(key!==best){await a.keyboard.up(key);held.delete(key)}
   if(!held.has(best)){await a.keyboard.down(best);held.add(best)}
   await a.waitForTimeout(75)
  }
  for(const key of held)await a.keyboard.up(key)
  held.clear()
  await a.waitForTimeout(300)
  const q=view.world.players[view.id],s=view.world.sites[0]
  if(Math.hypot(s.x-q.x,s.y-q.y)<1.02)break
 }
 const moved=view.world.players[view.id]
 assert.ok(Math.hypot(moved.x-start.x,moved.y-start.y)>1.8)
 assert.ok(Math.hypot(moved.x-view.world.sites[0].x,moved.y-view.world.sites[0].y)<1.02,'Не удалось подойти к прачечной')
 assert.equal(view.world.sites[0].open,true)
 assert.equal(views[1].world.sites[0].open,true)
 // A nearby interior door can take priority over the search even within reach.
 // Move through nearby real positions until the actual search prompt is offered.
 let searchCorrections=0
 for(const [ox,oy] of [[.55,0],[0,.55],[-.55,0],[0,-.55],[.4,.4],[-.4,.4],[-.4,-.4],[.4,-.4]]){
  if((await a.locator('#use').textContent())?.includes('Обыскать'))break
  searchCorrections++
  for(let step=0;step<16;step++){
   const q=view.world.players[view.id],s=view.world.sites[0],x=s.x+ox-q.x,y=s.y+oy-q.y
   if(Math.hypot(x,y)<.3)break
   const best=['d','w','a','s'].map((key,i)=>({key,advance:[x+y,y-x,-x-y,x-y][i]})).sort((a,b)=>b.advance-a.advance)[0].key
   for(const key of held)if(key!==best){await a.keyboard.up(key);held.delete(key)}
   if(!held.has(best)){await a.keyboard.down(best);held.add(best)}
   await a.waitForTimeout(75)
  }
  for(const key of held)await a.keyboard.up(key)
  held.clear()
  await a.waitForTimeout(300)
 }
 if(searchCorrections)console.log('Уточнение подхода к обыску:',searchCorrections)
 try{await a.locator('#use').filter({hasText:'Обыскать'}).waitFor()}
 catch(error){
  const q=view.world.players[view.id],s=view.world.sites[0]
  console.error('Диагностика подхода:',{x:q.x,y:q.y,pace:q.motion?.pace,siteX:s.x,siteY:s.y,distance:Math.hypot(s.x-q.x,s.y-q.y),prompt:await a.locator('#use').textContent()})
  await shot(a,'browser-search-failure')
  throw error
 }
 await a.keyboard.press('e')
 const searchDeadline=Date.now()+15000
 while(!view.world.sites[0].empty&&Date.now()<searchDeadline)await a.waitForTimeout(50)
 assert.equal(view.world.sites[0].empty,true,'Сервер не подтвердил обыск')
 await a.keyboard.press('Tab')
 try{await a.locator('#bag').filter({hasText:'Приёмник'}).waitFor()}
 catch(error){
  const q=view.world.players[view.id],s=view.world.sites[0]
  console.error('Диагностика обыска:',{x:q.x,y:q.y,pace:q.motion?.pace,siteX:s.x,siteY:s.y,distance:Math.hypot(s.x-q.x,s.y-q.y),empty:s.empty,prompt:await a.locator('#use').textContent()})
  await shot(a,'browser-loot-failure')
  throw error
 }
 if(process.env.MAP_OUT)await a.screenshot({path:join(process.env.MAP_OUT,'browser-bag.png')})
 assert.equal(view.world.sites[0].empty,true)
 await a.keyboard.press('Tab')
 for(let j=0;j<4;j++){
  await a.keyboard.press('x');await a.waitForTimeout(120)
  await shot(a,'browser-angle-'+j)
 }
 const report=async (page)=>{
  await page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=60)
  const metrics=await page.evaluate(()=>{
   const frames=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b)
   return {size:[innerWidth,innerHeight],frames:frames.length,p95:Math.round(frames[Math.ceil(frames.length*.95)-1]*100)/100,heapMiB:Math.round(performance.memory.usedJSHeapSize/1048576)}
  })
  console.log('Отрисовка, мс',metrics)
 }
 await report(a)
 await a.setViewportSize({width:1920,height:1080})
 await a.evaluate(()=>performance.clearMeasures('rotline.draw'))
 await report(a)
 await shot(a,'browser-1080')
 await a.setViewportSize({width:1280,height:720})
 await a.reload()
 await a.locator('#enter').click()
 await a.locator('#clock').filter({hasText:'Игроков: 2'}).waitFor()
 await a.keyboard.press('Tab')
 await a.locator('#bag').filter({hasText:'Приёмник'}).waitFor()
 assert.equal(view.world.sites[0].empty,true)
 assert.deepEqual(errors,[])
 console.log('OK • два профиля, 1280×720, 160%, Вадуц, перенос на сушу, очередь, код, оба режима, общая дверь, карта, обыск, 4 ракурса и переподключение')
}finally{
 provider.closeAllConnections();provider.close()
 await browser?.close()
 if(server.exitCode===null){server.kill();await once(server,'exit')}
 rmSync(dir,{recursive:true,force:true})
}
