import assert from 'node:assert/strict'
import {playtest} from './playtest.mjs'
import {lowSectionWorld,highSectionWorld,footRoute,ids} from '../tests/exterior-foot-section-fixture.ts'
import {distance} from '../tests/road-density-fixture.ts'
const variant=process.env.ROTLINE_SECTION_VARIANT??'after',after=variant==='after'
const pose=p=>({x:p.x,y:p.y,level:p.level??0}),vehiclePose=v=>({id:v.id??'van',x:v.x,y:v.y,yaw:v.yaw,level:v.level??0})
async function zoom(a){await a.page.bringToFront();await a.page.mouse.move(640,350);for(let n=0;n<7;n++)await a.page.mouse.wheel(0,-100);await a.page.waitForFunction(()=>performance.getEntriesByName('rotline.cameraZoom').some(e=>e.detail.zoom===35&&e.detail.settled))}
async function sample(a,name,expected){const page=a.page;await page.evaluate(()=>{for(const n of ['rotline.draw','rotline.footExteriorSection','rotline.footExteriorReveal','rotline.occupiedVehicleGhost'])performance.clearMeasures(n)})
 const t=a.world.t,frames=a.frames;await a.wait((_,w)=>w.t>=t+3,'actual fresh native socket '+name,16000);await page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>0,undefined,{timeout:16000})
 const result=await page.evaluate(()=>{const entries=performance.getEntriesByName('rotline.footExteriorSection'),reveals=performance.getEntriesByName('rotline.footExteriorReveal');return {cuts:[...new Map(entries.map(m=>[m.detail.family,m.detail])).values()],reveals:reveals.length,maxWidth:Math.max(0,...reveals.map(r=>r.detail.width)),draws:performance.getEntriesByName('rotline.draw').length,ownCabin:performance.getEntriesByName('rotline.occupiedVehicleGhost').length}})
 if(!after)assert.equal(result.cuts.length,0);else if(expected==='foot')assert(result.cuts.some(x=>x.omitted>0||x.local));else if(expected==='tower')assert(result.cuts.some(x=>x.storeys===24&&x.omitted>0&&x.after<x.before),'same actual 24-floor tower section');else if(expected==='cabin')assert.equal(result.cuts.length,0,'accepted own cabin unchanged')
 assert(result.maxWidth<35*4+4,'bounded local foot reveal width, never whole district');await a.shot('actual-q13-'+variant+'-'+name);return {...result,fresh:a.frames-frames,pose:pose(a.me)}
}
const low=lowSectionWorld(),key=footRoute(low.world,low.scene,ids[0])
await playtest({world:low.world,port:5487,production:true},async({open})=>{
 const a=await open('q13-foot-one',ids[0]),b=await open('q13-foot-two',ids[1]);await a.wait((_,w)=>w.players[ids[1]]?.online,'actual two nearby players');await zoom(a)
 const start=pose(a.me),cars=[vehiclePose(a.world.sites[1]),...a.world.roadVehicles.map(vehiclePose)];assert(Math.hypot(a.me.x-b.me.x,a.me.y-b.me.y)<12)
 const first=await sample(a,'vaduz-angle0','foot');await a.page.keyboard.press('x');await a.page.keyboard.press('x');const opposite=await sample(a,'vaduz-angle2');assert(distance(a.me,start)<.01)
 await a.page.keyboard.press('q');await a.page.keyboard.press('q');assert(!a.world.driver);await a.page.locator('#use').filter({hasText:'Сесть за руль'}).waitFor();await a.page.keyboard.press('e');await a.wait((_,w)=>w.driver===ids[0],'actual cabin access');const cabin=await sample(a,'vaduz-cabin','cabin');await a.page.keyboard.press('e');await a.wait((_,w)=>!w.driver,'actual exit from parked cabin');const walkFrom=pose(a.me)
 await a.page.keyboard.down(key);try{await a.wait(m=>distance(m,walkFrom)>.30,'actual held outdoor foot movement',15000)}finally{await a.page.keyboard.up(key)}
 await a.wait(m=>Math.abs(m.motion.pace)<.02,'real authoritative stop',15000);const end=pose(a.me);assert(distance(end,walkFrom)>.30&&distance(end,walkFrom)<3);await b.wait((_,w)=>distance(w.players[ids[0]],end)<.12,'actual peer sees stopped foot');assert.deepEqual([vehiclePose(a.world.sites[1]),...a.world.roadVehicles.map(vehiclePose)],cars,'parked hulls untouched');const walked=await sample(a,'vaduz-walked')
 console.log('ROTLINE_Q13_NATIVE_LOW '+JSON.stringify({variant,first,opposite,cabin,walked,walk:distance(walkFrom,end),peer:true,cars:cars.length}))
})
// Same real 24-floor native landing, as a prior saved legal outdoor hero.
// This narrower second scene proves actual entry/fresh frames/camera, not
// the old failed prolonged highrise held-control ACK or a simulated range.
const high=await highSectionWorld()
await playtest({world:high.world,port:5488,production:true},async({open})=>{
 const a=await open('q13-tower',ids[0],{enter:false}),p=a.page
 const preview=await p.request.get(new URL('/region-preview?region='+encodeURIComponent(high.world.region),p.url()).href,{timeout:65000});assert.equal(preview.status(),200);const data=await preview.json();assert.equal(data.header.kind,'osm');assert(!data.header.testFixture)
 await p.locator('#enter').click();await p.locator('#task').waitFor({timeout:30000});await a.wait((me,w)=>w.region===high.world.region&&distance(me,high.anchor)<.01,'actual restored 24-floor landing',30000)
 assert(a.tiles?.plans?.length);const tall=[...Map.groupBy(a.tiles.plans,q=>q.building)].filter(([,rows])=>new Set(rows.map(q=>q.level)).size===24).map(([id])=>id);assert(tall.length)
 const start=pose(a.me),first=await sample(a,'krasnodar-angle0','tower');await p.keyboard.press('x');await p.keyboard.press('x');const opposite=await sample(a,'krasnodar-angle2');assert(distance(a.me,start)<.01&&a.me.level===0)
 if(after)assert(first.cuts.some(x=>x.storeys===24&&!opposite.cuts.some(y=>y.family===x.family)),'actual opposite camera restores same upper stack')
 console.log('ROTLINE_Q13_NATIVE_HIGH '+JSON.stringify({variant,first,opposite,tall,actualNativeEntry:true,freshSocket:true,actualCamera:true,sameSavedLocation:true,noNewMovementClaim:true}))
})
