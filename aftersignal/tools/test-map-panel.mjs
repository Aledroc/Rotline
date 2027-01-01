import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {mapProjection} from '../cartography.ts'
import {mapPurposeCode,mapPurposeLabel} from '../worldgen/map-purpose.ts'
import {inShape} from '../worldgen/shape.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('osm-47.141,9.521~map'),world=district(scene.map.header.id,scene),ids=[randomUUID(),randomUUID()],p=world.players[ids[0]]=spawnHero(world,'mechanic',0),touch=world.players[ids[1]]=spawnHero(world,'mechanic',1)
world.mobs=[]
const home=scene.plans.get(world.sites[0].plan),remote=scene.plans.get(world.sites[4].plan),outside=world.sites[0].outside,f=floorOf(scene,home),spot=f.fixtures.find(x=>clear(world,x.stand))?.stand
assert.ok(home&&remote&&outside&&spot);Object.assign(p,outside);Object.assign(touch,spot)
const ground=scene.map.plans.filter(q=>q.level===0),other=ground.find((q,i)=>q.area>150&&mapPurposeCode(q)!=='unknown'&&!scene.map.overview.siteFootprints.includes(i)&&inShape(q.anchor,scene.map.overview.footprints[i])&&Math.hypot(q.anchor.x-remote.anchor.x,q.anchor.y-remote.anchor.y)>90)
assert.ok(other)
const coords=(plan,W,H,who=p,view={zoom:1,x:0,y:0})=>{const P=mapProjection(W,H,who,false,view);return [P.X(plan.anchor.x),P.Y(plan.anchor.y)]}
await playtest({world,port:5307,production:true},async({open})=>{
 const a=await open('map-desktop',ids[0],{enter:false}),page=a.page,packets=[]
 page.on('websocket',socket=>socket.on('framereceived',({payload})=>{try{const q=JSON.parse(payload.toString());if(q.directions)packets.push(q.directions)}catch{}}))
 await a.enter();await page.keyboard.press('m');const map=page.locator('#mapPanel'),tip=page.locator('#mapHover');await map.waitFor()
 assert.equal(await page.locator('#mapSites,[data-map-site]').count(),0,'no fixed list or numbered site controls')
 const [hx,hy]=coords(home,1280,720);await page.mouse.move(hx,hy);await tip.filter({hasText:'Прачечная'}).waitFor()
 await a.shot('actual-map-hover-local')
 const [ox,oy]=coords(other,1280,720);await page.mouse.move(ox,oy);await tip.filter({hasText:mapPurposeLabel(mapPurposeCode(other))}).waitFor()
 assert.equal(packets.length,0);await page.mouse.click(ox,oy);await page.waitForTimeout(250);assert.equal(packets.length,0,'no arbitrary new route for other building')
 const [rx,ry]=coords(remote,1280,720);await page.mouse.move(rx,ry);await tip.filter({hasText:'Больница'}).waitFor()
 // Observe the actual map Canvas label text and preserve normal renderer.
 const canvasText=await page.evaluate(async()=>{const p=CanvasRenderingContext2D.prototype,old=p.fillText,seen=[];p.fillText=function(text,...args){seen.push(String(text));return old.call(this,text,...args)};try{await new Promise(r=>setTimeout(r,220));return seen}finally{p.fillText=old}})
 assert.ok(canvasText.includes('СЕВЕР ↑'));assert.ok(!canvasText.some(v=>/^\d+$/.test(v)),'no numeric floating route pins')
 await a.shot('actual-map-hover-remote');await page.mouse.click(rx,ry)
 await page.waitForFunction(()=>!document.querySelector('#mapReset').disabled&& !document.querySelector('#mapRouteText').hidden)
 assert.ok(packets.some(x=>x.target===4&&x.mode==='foot'));await a.shot('actual-map-direct-route')
 await map.locator('#mapCar').click();await page.locator('#mapRouteText').filter({hasText:'Фургон'}).waitFor();assert.ok(packets.some(x=>x.target===4&&x.mode==='car'))
 await map.locator('#mapReset').click();assert.ok(await map.locator('#mapReset').isDisabled())
 // Actual wheel centred on the same building: the hover stays at its
 // current physical point. Drag across map is not a route selection.
 await page.mouse.move(hx,hy);await tip.filter({hasText:'Прачечная'}).waitFor();await page.mouse.wheel(0,-600);await tip.filter({hasText:'Прачечная'}).waitFor()
 const before=packets.length;await page.mouse.move(hx,hy);await page.mouse.down();await page.mouse.move(hx+45,hy+20,{steps:5});await page.mouse.up();assert.equal(packets.length,before)
 await map.locator('#mapClose').click();await map.waitFor({state:'hidden'})
 // One compact real Chromium touch view of the same actual world.
 const b=await open('map-touch',ids[1],{touch:true,large:true});await b.page.setViewportSize({width:800,height:600});await b.page.keyboard.press('m')
 const B=b.page.locator('#mapPanel'),T=b.page.locator('#mapHover');await B.waitFor()
 assert.ok(await B.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=innerHeight+.5&&el.scrollWidth<=el.clientWidth+1}))
 const [tx,ty]=coords(remote,800,600,touch);await b.page.touchscreen.tap(tx,ty);await T.filter({hasText:'Больница'}).waitFor();await b.page.waitForTimeout(300);assert.ok(await T.isVisible())
 await b.shot('actual-map-touch-purpose')
 if(await B.locator('#mapFloor').isVisible()){await B.locator('#mapFloor').click();assert.ok(await B.evaluate(el=>el.classList.contains('floor')));await B.locator('#mapFloor').click();assert.equal(await B.evaluate(el=>el.classList.contains('floor')),false)}
 await b.page.keyboard.press('m');await B.waitFor({state:'hidden'});assert.ok(await T.isHidden())
 console.log('ROTLINE_ACTUAL_MAP_HOVER '+JSON.stringify({actualMap:world.region,local:home.id,remote:remote.id,other:other.id,remotePurpose:'Больница',knownRoute:4,footAndCar:true,unknownNoRoute:true,touch:true,numericPins:false,oneMap:true,compact:800}))
})
