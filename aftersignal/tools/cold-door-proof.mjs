import assert from 'node:assert/strict'
import {nearbyFixtures} from '../interiors/actions.ts'
import {zoneAt} from '../interiors/layout.ts'
import {traversable} from '../worldgen/scene.ts'
import {distance} from '../worldgen/spatial.ts'
import {camera} from '../tests/exterior-foot-section-fixture.ts'
// Select only legal initial test-save stands in the original actual room.
// No movement command or pose is injected after the browser enters.
export function doorStandPair({world,scene,f,fridge,owner,partner},quarter){
 const stand=fridge.stand,points=[world.players[owner],world.players[partner]]
 for(const radius of [.35,.55,.75,.9])for(let i=0;i<16;i++)points.push({x:stand.x+radius*Math.cos(i*Math.PI/8),y:stand.y+radius*Math.sin(i*Math.PI/8),level:stand.level})
 const legal=points.filter(p=>zoneAt(f,p).id===fridge.room&&traversable(scene,world,p,p,'walk')&&nearbyFixtures(world,p).includes(fridge))
 const xy=camera(fridge.centre,35,quarter),x=p=>xy(p.x,p.y)[0]-640
 const pairs=legal.flatMap(a=>legal.filter(b=>distance(a,b)>=.65).map(b=>({a,b,score:2*Math.min(Math.abs(x(a)),Math.abs(x(b)))+Math.abs(x(a))+Math.abs(x(b))}))).sort((a,b)=>b.score-a.score)
 const pair=pairs[0];assert(pair,'two actual independently reachable same-room stands')
 for(const [id,p] of [[owner,pair.a],[partner,pair.b]])Object.assign(world.players[id],{x:p.x,y:p.y,level:p.level,track:undefined})
}
export async function hideStock(view){
 const kit=view.page.locator('#kit')
 await view.page.mouse.move(950,620)
 if(await kit.isVisible()){await view.page.keyboard.press('i');await kit.waitFor({state:'hidden'})}
}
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
