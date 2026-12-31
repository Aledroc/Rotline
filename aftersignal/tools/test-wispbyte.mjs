import {spawn,execFileSync} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'rotline-host-'))
let server,browser
try{
 execFileSync('tar',['-xf',resolve(process.argv[2]),'-C',dir])
 const env={...process.env,BIND_HOST:'127.0.0.1'}
 for(const key of ['PORT','SERVER_PORT','SAVE'])delete env[key]
 server=spawn(process.execPath,['index.js'],{cwd:dir,env,windowsHide:true,stdio:['ignore','pipe','inherit']})
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server exit')})])
 for(const path of ['/saves/world.json','/server/main.mjs','/package.json','/index.js'])assert.equal((await fetch('http://127.0.0.1:10178'+path)).status,404)
 browser=await chromium.launch({executablePath:process.env.WEBVIEW})
 const page=await browser.newPage()
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 await page.addInitScript(()=>Object.defineProperty(crypto,'randomUUID',{value:undefined}))
 const response=await page.goto('http://127.0.0.1:10178/?player=1')
 assert.equal(response.status(),200)
 await page.locator('#enter').click({timeout:8000})
 await page.locator('#clock').filter({hasText:'Игроков: 1'}).waitFor({timeout:20000})
 assert.deepEqual(errors,[])
 console.log('OK ZIP, isolated node index.js, HTTP 10178, WS, private files')
}finally{
 await browser?.close()
 if(server?.exitCode===null){server.kill();await once(server,'exit')}
 rmSync(dir,{recursive:true,force:true})
}
