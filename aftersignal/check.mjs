import {chromium} from 'playwright'
const browser=await chromium.launch({executablePath:process.env.BROWSER,channel:process.env.CHANNEL,timeout:6000})
try{
const a=await browser.newPage({viewport:{width:1200,height:760}})
const b=await browser.newPage()
for(const page of [a,b]){
page.on('pageerror',console.error)
await page.goto('http://127.0.0.1:5175',{waitUntil:'networkidle'})
if(page===a)await page.screenshot({path:'menu.png'})
await page.click('#enter')
await page.waitForSelector('#hud:not([hidden])',{timeout:5000})
}
await a.waitForTimeout(500)
console.log(await a.locator('#clock').innerText())
await a.screenshot({path:'game.png'})
await a.keyboard.press('e')
await a.waitForTimeout(200)
await a.keyboard.down('w');await a.keyboard.down('d')
await a.waitForTimeout(1280)
await a.keyboard.up('w');await a.keyboard.up('d')
await a.waitForTimeout(200);await a.keyboard.press('e')
await a.waitForTimeout(200)
console.log(await b.locator('#task').innerText())
await a.keyboard.press('Tab');await a.waitForTimeout(300)
await a.screenshot({path:'loot.png'})
}finally{await browser.close()}
