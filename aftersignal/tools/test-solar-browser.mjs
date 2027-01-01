import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {grant} from '../inventory/actors.ts'
import {issue} from '../inventory/ledger.ts'
import {readyActor} from '../inventory/state.ts'
import {planAt} from '../worldgen/scene.ts'
import {solarAt,scenarioCalendarStart} from '../worldgen/solar.ts'
import {playtest} from './playtest.mjs'
// Native actual mapped Vaduz and canonical procedural polar regions (not
// asserted OSM geography at the poles), same physical map/pose for each pair.
const key='osm-47.141,9.521~map',mapped=buildScene(key),ticks=m=>(m-1100+1440)%1440*50
assert.equal(mapped.map.header.kind,'osm')
function outside(scene,w){const base=w.sites[0].outside;for(let r=1;r<7;r++)for(let n=0;n<16;n++){const q={x:base.x+Math.cos(n*Math.PI/8)*r,y:base.y+Math.sin(n*Math.PI/8)*r,level:0};if(clear(w,q)&&!planAt(scene,q))return q}assert.fail('native outdoor ground location')}
function prepare(scene,tick,startDay=scenarioCalendarStart,spot){const w=district(scene.map.header.id,scene);w.mobs=[];w.t=tick;assert.equal(w.geo.calendarStart,scenarioCalendarStart);w.geo.calendarStart=startDay;const id=randomUUID(),actor=w.players[id]=spawnHero(w,'mechanic',0);spot??=outside(scene,w);Object.assign(actor,spot);readyActor(w,id);assert.ok(clear(w,actor));return {w,id,spot}}
const measure=v=>v.page.evaluate(()=>{const c=document.querySelector('canvas'),g=c.getContext('2d'),d=g.getImageData(c.width/2-35,c.height/2+12,70,30).data;let n=0;for(let i=0;i<d.length;i+=4)n+=(d[i]+d[i+1]+d[i+2])/3;return n/(d.length/4)})
const label=async(v,date,state='')=>{await v.page.waitForFunction(({date,state})=>{const t=document.querySelector('#clockText')?.textContent??'';return t.includes(date)&&(!state||t.includes(state))},{date,state});return v.page.locator('#clockText').textContent()}
const hud=async v=>{const r=await v.page.evaluate(()=>{const t=document.querySelector('#clockText').getBoundingClientRect(),p=document.querySelector('#keys').getBoundingClientRect(),m=document.querySelector('#leaveSession').getBoundingClientRect();return {width:innerWidth,height:innerHeight,contained:t.left>=p.left&&t.right<=p.right+1&&t.top>=p.top&&t.bottom<=p.bottom+1,noOverlap:t.right<=m.left+1||t.bottom<=m.top+1||m.bottom<=t.top+1,visible:t.width>0&&t.height>0&&m.width>0}});assert.ok(r.contained&&r.noOverlap&&r.visible,JSON.stringify(r));return r}
const day=prepare(mapped,0),secondId=randomUUID(),second=day.w.players[secondId]=spawnHero(day.w,'mechanic',1);let secondSpot;for(const r of [1.4,2,2.5]){for(let n=0;n<16;n++){const q={x:day.spot.x+Math.cos(n*Math.PI/8)*r,y:day.spot.y+Math.sin(n*Math.PI/8)*r,level:0};if(clear(day.w,q)&&!planAt(mapped,q)){secondSpot=q;break}}if(secondSpot)break}assert.ok(secondSpot);Object.assign(second,secondSpot);readyActor(day.w,secondId)
let dayLight,nightLight,lit,p95,realClock,afterMidnight,physicalBattery
await playtest({world:day.w,production:true,port:5455,viewport:{width:1280,height:720}},async({open})=>{
 const v=await open('summer-vaduz',day.id),peer=await open('summer-peer',secondId);await v.wait((p,w)=>w.geo?.calendarStart===172&&w.geo.id===key&&w.players[secondId]?.online,'actual mapped saved calendar shared to both');await peer.wait((p,w)=>w.geo.calendarStart===172,'peer same saved calendar');realClock=await label(v,'21.06');await label(peer,'21.06');await v.page.bringToFront();await v.page.waitForTimeout(500);dayLight=await measure(v);await hud(v);await v.shot('actual-vaduz-summer-evening');await v.page.evaluate(()=>performance.clearMeasures('rotline.draw'));await v.page.keyboard.press('x');await v.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=35,undefined,{timeout:15000});p95=await v.page.evaluate(()=>{const a=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b);return a[Math.ceil(a.length*.95)-1]});await v.shot('actual-vaduz-solar-turned-camera');assert.ok(solarAt(v.world.t,mapped.map.header.lat,172).daylight)
})
const midnight=prepare(mapped,Math.max(0,(1435-1100)*50),172,day.spot),torch=grant(midnight.w,midnight.id,'power_13'),battery=issue(midnight.w.store,torch,'power_01');battery.charge=100;torch.charge=100
await playtest({world:midnight.w,production:true,port:5456,viewport:{width:1280,height:720}},async({open,read,restart})=>{
 const v=await open('vaduz-midnight',midnight.id);await v.wait((_,w)=>w.geo.calendarStart===172,'actual midnight mapped calendar');await label(v,'21.06');await v.page.waitForTimeout(400);nightLight=await measure(v);assert.ok(nightLight<dayLight*.80,JSON.stringify({dayLight,nightLight}));await v.shot('actual-vaduz-before-midnight');await v.page.keyboard.press('f');await v.wait(p=>p.light,'actual physical flashlight on');await v.page.waitForTimeout(500);lit=await measure(v);assert.ok(lit>nightLight+8,JSON.stringify({nightLight,lit}));await v.shot('actual-vaduz-midnight-real-light');await v.wait(()=>read().store.items[battery.id].charge<100,'actual durable flashlight battery drain',5000);physicalBattery=read().store.items[battery.id].charge;assert.ok(physicalBattery<100);await v.page.keyboard.press('f');await v.wait(p=>!p.light,'physical flashlight off');await v.wait((_,w)=>w.t>=17000,'actual midnight day rollover',30000);afterMidnight=await label(v,'22.06');await v.shot('actual-vaduz-next-date');await v.page.goto('about:blank');await restart();const r=await open('vaduz-restored',midnight.id);await r.wait((_,w)=>w.t>=17000&&w.geo.calendarStart===172,'actual persistent next day');await label(r,'22.06');assert.ok(read().geo.calendarStart===172&&read().t>=17000)
})
const polar=[]
for(const [i,lat,minute] of [[0,78,60],[1,-78,720]]){
 const region=lat+',15~polar',scene=buildScene(region);assert.equal(scene.map.header.kind,'synthetic');let spot,light,dark
 for(const [j,startDay] of [172,355].entries()){
  const x=prepare(scene,ticks(minute),startDay,spot);spot=x.spot;const sun=solarAt(x.w.t,lat,startDay),state=sun.state==='polar-day'?'Полярный день':'Полярная ночь';assert.ok(sun.state!=='normal');assert.equal(sun.sunrise,undefined);assert.equal(sun.sunset,undefined)
  await playtest({world:x.w,production:true,port:5457+i*2+j,viewport:{width:800,height:600}},async({open})=>{const v=await open('polar-'+i+'-'+j,x.id);await v.wait((_,w)=>w.geo.id===region&&w.geo.calendarStart===startDay,'actual canonical procedural saved season');const clock=await label(v,sun.date,state);await hud(v);await v.page.waitForTimeout(450);const luminance=await measure(v);await v.shot('procedural-'+(lat>0?'north':'south')+'-'+sun.state);if(sun.daylight)light=luminance;else dark=luminance;polar.push({lat,minute,date:sun.date,state:sun.state,clock,luminance,procedural:true})})
 }
 assert.ok(dark<light*.80,JSON.stringify({lat,light,dark}));
}
console.log('ROTLINE_ACTUAL_SOLAR_BROWSER '+JSON.stringify({actualMapped:key,realClock,afterMidnight,dayLight,nightLight,lit,physicalBattery,drawP95AfterRotation:p95,polar,actualRestart:true,actualPeer:true}))
