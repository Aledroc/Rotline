import {snapshotReader} from '../network/snapshots.ts'
import {poseSnapshotReader} from '../network/pose-snapshots.ts'
import {columnSnapshotReader} from '../network/column-snapshots.ts'
import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,existsSync,writeFileSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

/** Prepare an isolated prior save, then use the real Node server, menus, browser input
 * and WebSocket frames. Do not edit the live game or attach test globals to the client. */
export async function playtest({world,port,viewport={width:1280,height:720},production=false,expectedHttpFailures=[]},run){
 const dir=mkdtempSync(join(tmpdir(),'rotline-play-')),base=join(dir,'world.json')
 const file=world?.region?base+'.'+world.region+'.world.json':base
 const executablePath=process.env.WEBVIEW||['/usr/bin/chromium','/usr/bin/google-chrome'].find(path=>existsSync(path))
 const errors=[],expectedHttp=expectedHttpFailures.slice(),remainingHttp=expectedHttpFailures.slice()
 let restartInProgress=false,restartWindow=0,expectedDisconnects=0
 let browser,server
 const pages=[]
 const check=()=>assert.deepEqual(errors,[])
 const start=async()=>{
  server=spawn(process.execPath,['server.ts'],{env:{...process.env,...(production?{NODE_ENV:'production'}:{}),PORT:String(port),SAVE:base},stdio:['ignore','pipe','pipe'],windowsHide:true})
  server.stderr.on('data',data=>{console.error(data.toString());errors.push(data.toString())})
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server exit')})])
 }
 const stop=async()=>{
  if(server&&server.exitCode===null&&!server.signalCode){server.kill();await once(server,'exit')}
 }
 try{
  if(world)writeFileSync(file,JSON.stringify(world))
  await start()
  browser=await chromium.launch({executablePath,headless:true,timeout:30000})
  const open=async(slot,id,options={})=>{
   const page=await browser.newPage({viewport,locale:'ru-RU',hasTouch:!!options.touch})
   // Public OSM tiles are for real interactive human viewing, never automated
   // test traffic. Specific scenarios may install a later explicit fixture.
   await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#617269"/><text x="12" y="128" fill="white">TEST TILE · НЕ OSM</text></svg>'}))
   pages.push(page)
   page.setDefaultTimeout(12000)
   const view={page,id,frames:0,conflicts:[],receipts:[]}
   page.on('pageerror',err=>errors.push(err.stack))
   page.on('console',message=>{
    if(message.type()!=='error')return
    const text=message.text()
    // Opt-in expected, intentional HTTP denial only (exact same-origin URL,
    // status and multiplicity). Never hide pageerror or unexpected resources.
    const failure=remainingHttp.findIndex(e=>message.location().url==='http://127.0.0.1:'+port+e.path&&text.startsWith('Failed to load resource: the server responded with a status of '+e.status+' ('))
    if(failure>=0){remainingHttp.splice(failure,1);return}
    // Killing the actual dev server intentionally interrupts its running HTTP
    // resources. Only the exact reset message during this explicit test window
    // is expected; all application exceptions and other console errors fail.
    const restarting=restartInProgress||performance.now()<restartWindow
    // Reconnecting browsers can briefly try the same local game endpoint
    // while this intentional restart has no listener. Suppress only these
    // transport-level Chromium errors, never application exceptions.
    const expectedSocket=text.startsWith("WebSocket connection to 'ws://127.0.0.1:"+port+"/play?")&&
      (text.endsWith("failed: Error in connection establishment: net::ERR_CONNECTION_REFUSED")||
       text.endsWith("failed: Error in connection establishment: net::ERR_CONNECTION_RESET")||
       text.endsWith("failed: WebSocket is closed before the connection is established."))
    if(restarting&&(text==='Failed to load resource: net::ERR_CONNECTION_RESET'||expectedSocket)){expectedDisconnects++;return}
    errors.push(text)
   })
   if(id)await page.addInitScript(({slot,id,region,large})=>{
    if(location.hostname!=='127.0.0.1')return
    localStorage.setItem('after-'+slot,id)
    localStorage.setItem('district',region)
    localStorage.setItem('large',String(large))
   },{slot,id,region:options.region??world.region,large:options.large})
   page.on('websocket',socket=>{
    const url=new URL(socket.url())
    if(url.pathname!=='/play')return
    view.id=url.searchParams.get('id')
    view.corpseVisuals=[];view.corpseFrames=0
    const snapshots=url.searchParams.get('columns')==='1'?columnSnapshotReader(undefined,url.searchParams.get('columnsXor')==='1'):(url.searchParams.get('pose')==='1'?poseSnapshotReader:snapshotReader)()
    socket.on('framereceived',({payload})=>{
     let packet=JSON.parse(payload.toString())
     if(Array.isArray(packet.corpseVisuals)){view.corpseVisuals=packet.corpseVisuals;view.corpseFrames++;return}
     if(packet.snapshotV1===1)packet=snapshots.read(packet)
     if(!packet)return
     if(packet.tiles)view.tiles=packet.tiles
     if(packet.inventory)view.inventory=packet.inventory
     if(packet.receipt)view.receipts.push(packet.receipt)
     if(packet.conflict)view.conflicts.push(packet.conflict)
     if(packet.players){view.world=packet;view.me=packet.players[view.id];view.frames++}
    })
   })
   view.wait=async(predicate,label,ms=9000)=>{
    const deadline=performance.now()+ms
    while(!view.me||!predicate(view.me,view.world)){
     check()
     if(performance.now()>deadline)throw Error('Ожидание '+label+' • '+await page.locator('#task').textContent()+' / '+await page.locator('#use').textContent())
     await page.waitForTimeout(25)
    }
   }
   view.shot=async name=>{if(process.env.MAP_OUT)await page.screenshot({path:join(process.env.MAP_OUT,name+'.png')})}
   view.enter=async()=>{
    const n=view.frames
    await page.locator('#enter').click()
    await page.locator('#task').waitFor()
    await view.wait(()=>view.frames>n,'первый кадр')
   }
   view.hold=async()=>{
    await page.keyboard.down('e')
    await page.locator('#actions header').waitFor()
    await page.keyboard.up('e')
    return page.locator('#actions button')
   }
   if(options.beforeGoto)await options.beforeGoto(page)
   await page.goto('http://127.0.0.1:'+port+'/?profile=1&player='+encodeURIComponent(slot)+(options.query??''))
   if(options.enter!==false)await view.enter()
   return view
  }
  await run({open,expectHttpFailure:(path,status)=>{assert.ok(path.startsWith('/')&&Number.isInteger(status)&&status>=400&&status<600);const e={path,status};expectedHttp.push(e);remainingHttp.push(e)},read:()=>JSON.parse(readFileSync(file,'utf8')),restart:async(during)=>{check();restartInProgress=true;try{await stop();if(during)await during();await start()}finally{restartWindow=performance.now()+1500;restartInProgress=false}}})
  check()
  assert.deepEqual(remainingHttp,[],'Every expected HTTP denial must actually occur')
  if(expectedHttp.length)console.log('Intentional HTTP denials:',expectedHttp.map(e=>e.path+' '+e.status).join(', '))
  if(expectedDisconnects)console.log('Intentional server restart resource resets:',expectedDisconnects)
  console.log('Chromium '+browser.version()+' • профилей '+pages.length+' • исключений и ошибок консоли нет')
 }catch(error){
  if(process.env.MAP_OUT)for(const [i,page] of pages.entries())if(!page.isClosed())
   await page.screenshot({path:join(process.env.MAP_OUT,'error-'+port+'-'+i+'.png')}).catch(()=>{})
  throw error
 }finally{
  await browser?.close()
  await stop()
  rmSync(dir,{recursive:true,force:true})
 }
}


