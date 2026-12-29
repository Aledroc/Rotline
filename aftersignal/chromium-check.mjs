import {chromium} from 'playwright'
const browser=await chromium.launch({executablePath:process.env.WEBVIEW,headless:true,timeout:6000})
try{
const page=await browser.newPage({viewport:{width:1200,height:760}})
page.on('pageerror',console.error)
page.setDefaultTimeout(5000)
await page.goto('http://127.0.0.1:5175')
await page.click('#choose')
await page.screenshot({path:'globe.png'})
await page.fill('#search','Казань')
await page.click('#find')
await page.click('#accept')
await page.click('#enter')
await page.waitForSelector('#clock')
for(let i=0;i<4;i++){
await page.waitForTimeout(300)
await page.screenshot({path:'district'+i+'.png'})
await page.keyboard.press('KeyX')
}
}finally{await browser.close()}
