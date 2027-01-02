import assert from 'node:assert/strict'
const latest=(page,id)=>page.evaluate(id=>performance.getEntriesByName('rotline.coldDoor').filter(e=>e.detail.fixture===id).at(-1)?.detail,id)
export async function frontDoor(view,fixture,open,rotate=false){
 const page=view.page;await page.bringToFront()
 if(rotate)for(let q=0;q<4;q++){
  await page.waitForTimeout(130)
  const m=await latest(page,fixture.id)
  if(m?.frontShown&&m.open===open)break
  await page.keyboard.press('q')
 }
 await page.waitForFunction(({id,opened})=>{const m=performance.getEntriesByName('rotline.coldDoor').filter(e=>e.detail.fixture===id).at(-1)?.detail;return m?.frontShown&&m.open===opened},{id:fixture.id,opened:open},{timeout:5000})
 const m=await latest(page,fixture.id);assert(m&&m.open===open&&m.frontShown&&m.reach<.520001&&(!open||m.reach>0));return m
}
export async function zoomDoor(view){await view.page.bringToFront();for(let i=0;i<5;i++){await view.page.mouse.wheel(0,-100);await view.page.waitForTimeout(35)}}
