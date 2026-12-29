import {chromium} from 'playwright'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {rmSync,mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const dir=mkdtempSync(join(tmpdir(),'aftersignal-play-'))
const server=spawn(process.execPath,['server.ts'],{env:{...process.env,PORT:'5199',SAVE:join(dir,'world.json')},windowsHide:true,stdio:['ignore','pipe','inherit']})
let browser
try{
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server exit')})])
 browser=await chromium.launch({executablePath:process.env.WEBVIEW,headless:true,timeout:12000})
 console.log(browser.version())
 const errors=[]
 const pages=[]
 for(const i of [1,2]){
 const page=await browser.newPage({viewport:{width:1280,height:720},locale:'ru-RU'})
 pages.push(page)
 page.setDefaultTimeout(7500)
 page.on('pageerror',err=>errors.push(err.stack))
 await page.goto('http://127.0.0.1:5199/?player='+i)
 await page.locator('#scale').click()
 await page.locator('#choose').click()
 await page.locator('#real button').first().click()
 assert.match(await page.locator('#place').innerText(),/Вадуц/)
 await page.locator('#accept').click()
 if(i===2)await page.locator('#medic').click()
 await page.locator('#enter').click()
 await page.locator('#task').waitFor()
 await page.locator('#use').filter({hasText:'Открыть дверь'}).waitFor()
 }
 const [a,b]=pages
 await a.locator('#clock').filter({hasText:'2/4'}).waitFor()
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
 await b.keyboard.press('m')
 await b.locator('#clock').waitFor()
 await a.keyboard.down('w');await a.keyboard.down('d')
 await a.waitForTimeout(1250)
 await a.keyboard.up('w');await a.keyboard.up('d')
 await a.locator('#use').filter({hasText:'Обыскать'}).waitFor()
 await a.keyboard.press('e')
 await a.keyboard.press('Tab')
 await a.locator('#bag').filter({hasText:'Приёмник'}).waitFor()
 if(process.env.MAP_OUT)await a.screenshot({path:join(process.env.MAP_OUT,'browser-bag.png')})
 assert.deepEqual(errors,[])
 console.log('OK • два профиля, 1280×720, 160%, Вадуц, общая дверь, карта и обыск')
}finally{
 await browser?.close()
 if(server.exitCode===null){server.kill();await once(server,'exit')}
 rmSync(dir,{recursive:true,force:true})
}
