import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {weatherAt} from '../survival/weather.ts'
import {stormTick,weatherPositions} from '../tests/weather-fixture.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
world.mobs=[];world.t=stormTick(world)
const {open,under}=weatherPositions(world,scene)
for(const [i,id] of ids.entries())world.players[id]=spawnHero(world,'mechanic',i)
Object.assign(world.players[ids[0]],open);Object.assign(world.players[ids[1]],under)
world.players[ids[1]].vital.wet=20
initialize(world)
await playtest({world,port:5271},async({open,read,restart})=>{
 const a=await open('weather-exterior',ids[0]),b=await open('weather-shelter',ids[1])
 const measure=async(v,role)=>{
  await v.page.bringToFront()
  await v.page.evaluate(()=>performance.clearMeasures('rotline.draw'))
  await v.page.waitForFunction(()=>performance.getEntriesByName('rotline.draw').length>=60,undefined,{timeout:15000})
  const profile=await v.page.evaluate(()=>{const a=performance.getEntriesByName('rotline.draw').map(m=>m.duration).sort((a,b)=>a-b);return {frames:a.length,p50:a[Math.floor(a.length*.5)],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1),heapMiB:Math.round(performance.memory.usedJSHeapSize/1048576)}})
  console.log('ROTLINE_WEATHER_RENDER '+JSON.stringify({role,...profile}))
 }
 if(process.env.ROTLINE_WEATHER_PROFILE_ONLY==='1'){await measure(a,'exterior');await measure(b,'shelter');return}
 const description=v=>{
  const sky=weatherAt(v.world.t,v.world.region,v.world.geo.seed,v.world.geo.climateProfile,v.world.geo.calendarStart)
  assert.ok(sky.precip>=.75)
  return (sky.snow?'Снег':sky.precip>.67?'Ливень':'Дождь')+' · '+(sky.tempC>=0?'+':'')+Math.round(sky.tempC)+' °C'
 }
 await a.page.locator('#task').filter({hasText:description(a)}).waitFor()
 await b.page.locator('#task').filter({hasText:description(b)}).waitFor()
 assert.equal(description(a),description(b))
 await a.wait(p=>p.vital.wet>.03,'exposed player actually wets')
 await b.wait(p=>p.vital.wet<20-.03,'roof protects and dries')
 await measure(a,'exterior');await measure(b,'shelter')
 await a.page.bringToFront();await a.shot('weather-real-rain-exterior')
 await b.page.bringToFront();await b.shot('weather-real-dry-interior')
 await a.page.bringToFront();await a.page.keyboard.press('x');await a.page.waitForTimeout(300)
 await a.shot('weather-real-rain-turned')
 const saved=read()
 assert.ok(saved.players[ids[0]].vital.wet>0&&saved.players[ids[1]].vital.wet<20)
 await Promise.all([a,b].map(v=>v.page.goto('about:blank')))
 await restart()
 await a.page.goto('http://127.0.0.1:5271/?profile=1&player=weather-exterior')
 await a.page.locator('#enter').waitFor();await a.enter()
 await a.page.locator('#task').filter({hasText:description(a)}).waitFor()
 assert.ok(a.me.vital.wet>0)
 await a.shot('weather-real-saved-front')
 console.log('Two actual profiles same deterministic front; exposure changes existing body state, sheltered player dries, same front and wetness persist')
})
