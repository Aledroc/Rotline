import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {inShape} from '../worldgen/shape.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID();world.mobs=[]
await playtest({world,port:5311,production:true},async({open})=>{
 const v=await open('landing-browser',id,{enter:false}),page=v.page
 assert.equal(await page.locator('#mechanic,#medic').count(),0)
 await page.locator('#customize').click();await page.locator('#creator').waitFor();await page.locator('#exitCreator').click()
 await v.shot('entry-menu')
 await page.locator('#choose').click();await page.locator('#earth').waitFor();await page.locator('#zoomDistrict').waitFor();assert.equal(await page.locator('#previewButtons').isVisible(),false);await v.shot('landing-globe')
 const osm=page.waitForResponse(r=>r.url().includes('/region-preview?')&&r.url().includes('osm-')&&r.status()===200)
 await page.locator('#real button').first().click();const real=await (await osm).json();assert.equal(real.header.kind,'osm');assert.ok(real.landings.length>5);await page.locator('#previewButtons').waitFor()
 await v.shot('landing-osm-preview')
 await page.locator('#backEarth').click();await page.locator('#search').fill('45.04, 38.98')
 const model=page.waitForResponse(r=>r.url().includes('/region-preview?')&&r.url().includes('~city')&&r.status()===200)
 await page.locator('#find').click();await page.locator('#synthetic').click()
 const data=await(await model).json();assert.equal(data.header.kind,'synthetic');assert.ok(data.landings.length>5)
 await page.locator('#previewButtons').waitFor();assert.match(await page.locator('#details').textContent(),/моделированы/)
 const viable=data.landings.map(row=>{const ring=data.footprints[row.index][0];const pt={x:ring.reduce((n,q)=>n+q[0],0)/ring.length,y:ring.reduce((n,q)=>n+q[1],0)/ring.length};return {row,pt}}).filter(x=>inShape(x.pt,data.footprints[x.row.index])).sort((a,b)=>distance(a.pt,{x:1024,y:1024})-distance(b.pt,{x:1024,y:1024}))
 assert.ok(viable.length);const {row,pt}=viable[0]
 const canvas=page.locator('#planet'),rect=await canvas.boundingBox()
 const x=rect.x+(300+(pt.x-1024)*600/2048)*rect.width/600,y=rect.y+(300-(pt.y-1024)*600/2048)*rect.height/600
 await page.mouse.move(x,y);await page.mouse.wheel(0,-2200);await page.waitForTimeout(160);await page.mouse.click(x,y)
 await page.locator('#landingStatus').filter({hasText:'Точка высадки'}).waitFor();assert.match(await page.locator('#landingStatus').textContent(),/Игровая модель/)
 await v.shot('landing-house-selected')
 await page.locator('#accept').click();await page.locator('#earth').waitFor({state:'hidden'})
 const chosen=await page.evaluate(region=>JSON.parse(localStorage.getItem('rotline:landing:'+region)),data.header.id);assert.equal(chosen.id,row.id)
 await v.enter();await v.wait((p,w)=>w.region===data.header.id&&distance(p,row.near)<36,'actual new hero near selected house',25000)
 assert.ok(distance(v.me,row.near)<10,'actual spawn near exact house')
 const nav=page.locator('#fieldNav');await nav.waitFor();assert.equal(await nav.locator('button').count(),5)
 assert.ok(await nav.locator('button').evaluateAll(xs=>xs.every((v,i)=>i===0||v.getBoundingClientRect().top>xs[i-1].getBoundingClientRect().bottom-1)))
 await v.shot('entry-world-icon-rail')
 console.log('Actual globe: prepared OSM footprints, Krasnodar clearly labelled model, zoom/pick concrete generated house, stored landing ID and server spawn nearby; role cards removed from main HUD, five vertical icon buttons.')
})
