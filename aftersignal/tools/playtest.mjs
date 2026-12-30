import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,existsSync,writeFileSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'

/** Prepare an isolated prior save, then use the real Node server, menus, browser input
 * and WebSocket frames. Do not edit the live game or attach test globals to the client. */
export async function playtest({world,port,viewport={width:1280,height:720},onTick},run){
 const dir=mkdtempSync(join(tmpdir(),'rotline-play-')),base=join(dir,'world.json')
 const file=world?.region?base+'.'+world.region+'.world.json':base
 const executablePath=process.env.WEBVIEW||['/usr/bin/chromium','/usr/bin/google-chrome'].find(path=>existsSync(path))
 const errors=[]
 let browser,server
 const pages=[]
 const check=()=>assert.deepEqual(errors,[])
 const start=async()=>{
  const env={...process.env,PORT:String(port),SAVE:base}
  const stdio=['ignore','pipe','pipe']
  if(onTick){env.ROTLINE_TIMING='1';stdio.push('ipc')}
  server=spawn(process.execPath,['server.ts'],{env,stdio,windowsHide:true})
  if(onTick)server.on('message',onTick)
  server.stderr.on('data',data=>{console.error(data.toString());errors.push(data.toString())})
  await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server exit')})])
 }
 const stop=async()=>{
  if(server&&server.exitCode===null&&!server.signalCode){server.kill();await once(server,'exit')}
 }
 try{
  if(world)writeFileSync(file,JSON.stringify(world))
  await start()
  browser=await chromium.launch({executablePath,headless:true,timeout:14000})
  const open=async(slot,id,options={})=>{
   const page=await browser.newPage({viewport,locale:'ru-RU'})
   pages.push(page)
   page.setDefaultTimeout(12000)
   const view={page,id,frames:0,conflicts:[],receipts:[]}
   page.on('pageerror',err=>errors.push(err.stack))
   page.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
   if(id)await page.addInitScript(({slot,id,region,large})=>{
    if(location.hostname!=='127.0.0.1')return
    localStorage.setItem('after-'+slot,id)
    localStorage.setItem('district',region)
    localStorage.setItem('large',String(large))
   },{slot,id,region:world.region,large:options.large})
   const receive=payload=>{
     const packet=JSON.parse(payload.toString())
     if(packet.tiles)view.tiles=packet.tiles
     if(packet.inventory)view.inventory=packet.inventory
     if(packet.receipt)view.receipts.push(packet.receipt)
     if(packet.conflict)view.conflicts.push(packet.conflict)
     if(packet.players){view.world=packet;view.me=packet.players[view.id];view.frames++}
   }
   const delay=Number(process.env.PLAYTEST_ONE_WAY_MS??0)
   assert.ok(Number.isFinite(delay)&&delay>=0&&delay<=1000)
   if(delay){
    await page.routeWebSocket(/\/play\?/,socket=>{
     view.id=new URL(socket.url()).searchParams.get('id')
     const server=socket.connectToServer()
     const timers=new Set()
     const later=fn=>{
      const timer=setTimeout(()=>{timers.delete(timer);if(!page.isClosed())fn()},delay)
      timers.add(timer)
     }
     page.once('close',()=>{for(const t of timers)clearTimeout(t)})
     socket.onMessage(data=>later(()=>server.send(data)))
     server.onMessage(data=>later(()=>{socket.send(data);receive(data)}))
    })
   }else page.on('websocket',socket=>{
    const url=new URL(socket.url())
    if(url.pathname!=='/play')return
    view.id=url.searchParams.get('id')
    socket.on('framereceived',({payload})=>receive(payload))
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
   const query=new URLSearchParams({player:slot})
   if(options.profile!==false)query.set('profile','1')
   await page.goto('http://127.0.0.1:'+port+'/?'+query)
   if(options.enter!==false)await view.enter()
   return view
  }
  await run({open,read:()=>JSON.parse(readFileSync(file,'utf8')),restart:async()=>{await stop();await start()}})
  check()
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
