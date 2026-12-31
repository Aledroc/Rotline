import test from 'node:test'
import assert from 'node:assert/strict'
import {weatherAt,weatherHour,weatherDay,frontDurations,weatherSampler,exposureRate} from '../survival/weather.ts'
import {weatherDrops,precipitationBudget,underRoofDrop,makePrecipitation} from '../worldgen/weather-render.ts'
import {SpatialIndex} from '../worldgen/spatial.ts'
import {rect,shapeBounds} from '../worldgen/shape.ts'
import type {Scene} from '../worldgen/scene.ts'

test('Weather fronts: saved seed/time reproduce, every front 3–8 h, transition 15–40 min, smooth edges and polar snow',()=>{
 const seed='test-weather',region='55.79,49.12~forest'
 for(const day of [-1,0,1,123456]){
  const slots=frontDurations(seed,day)
  assert.equal(slots.reduce((a,b)=>a+b),weatherDay)
  assert.ok(slots.every(v=>v>=3*weatherHour&&v<=8*weatherHour))
 }
 assert.equal(weatherAt(6*weatherHour,region,seed).precip,0)
 let change=0,wet=0
 for(let t=6*weatherHour;t<5*weatherDay;t+=20){
  const a=weatherAt(t,region,seed),b=weatherAt(t+20,region,seed)
  assert.ok(a.frontEnd-a.frontStart>=3*weatherHour&&a.frontEnd-a.frontStart<=8*weatherHour)
  assert.ok(a.transitionEnd-a.frontStart>=15*50&&a.transitionEnd-a.frontStart<=40*50)
  assert.ok(a.precip>=0&&a.precip<=1)
  assert.ok(Math.abs(a.precip-b.precip)<.045,'no discrete switch')
  change=Math.max(change,Math.abs(a.precip-b.precip));wet=Math.max(wet,a.precip)
 }
 assert.ok(wet>.5&&change>0)
 const t=13*weatherDay+600
 assert.deepEqual(weatherAt(t,region,seed),weatherAt(t,region,seed))
 assert.notDeepEqual(weatherAt(t,region,seed),weatherAt(t,region,'different-seed'))
 const sample=weatherSampler(),first=sample(t,region,seed)
 assert.equal(sample(t+1,region,seed),first)
 assert.deepEqual(sample(t,region,seed),weatherAt(t,region,seed))
 const polar=weatherAt(t,'77,15~polar',seed)
 assert.equal(polar.snow,true);assert.ok(polar.tempC<0);assert.equal(polar.rain,polar.precip*.45)
 assert.equal(weatherAt(t,'training').rain,0)
 assert.equal(weatherAt(t,'training').tempC,20)
 assert.equal(exposureRate(0,false),-2);assert.equal(exposureRate(1,false),12)
 assert.ok(Math.abs(exposureRate(1,true)-4.2)<1e-8)
 assert.equal(exposureRate(.5,false),5)
})
test('Deterministic bounded particles: roof landings rejected; cache survives frames; player roof suppresses all strokes',()=>{
 const shape=rect(0,0,12,10),plan={level:0,shape,bounds:shapeBounds(shape),walls:[]}
 const scene={index:new SpatialIndex([plan])} as unknown as Scene
 const covered=(p:{x:number,y:number})=>underRoofDrop(scene,p)
 assert.equal(covered({x:0,y:0}),true);assert.equal(covered({x:10,y:10}),false)
 const a=weatherDrops('local',{x:0,y:0},covered),b=weatherDrops('local',{x:.1,y:.1},covered)
 assert.deepEqual(a,b);assert.ok(a.length<=precipitationBudget&&a.length>20)
 assert.ok(a.every(p=>!covered(p)))
 const c=weatherDrops('local',{x:3.6,y:0},covered)
 const overlap=a.filter(v=>c.some(q=>v.x===q.x&&v.y===q.y))
 assert.ok(overlap.length>=a.length*.7)
 const noop=()=>{},ctx={canvas:{width:1280,height:720},save:noop,restore:noop,beginPath:noop,
  moveTo:noop,lineTo:noop,arc:noop,ellipse:noop,stroke:noop,fill:noop} as unknown as CanvasRenderingContext2D
 const weather={rain:1,tempC:20,precip:1,snow:false,windX:.4,windY:.2,frontStart:0,frontEnd:12000,transitionEnd:1000}
 const renderer=makePrecipitation(),xy=(x:number,y:number,h=0)=>[640+12*(x+y),360+6*(x-y)-12*h]
 let checks=0
 const mask=(q:{x:number,y:number})=>{checks++;return covered(q)}
 assert.ok(renderer.paint(ctx,scene,'local',{x:0,y:0},mask,false,weather,0,xy,12)>0)
 const tested=checks
 for(let t=1;t<=120;t++)renderer.paint(ctx,scene,'local',{x:.1,y:.1},mask,false,weather,t,xy,12)
 assert.equal(checks,tested);assert.equal(renderer.rebuilds(),1)
 assert.equal(renderer.paint(ctx,scene,'local',{x:0,y:0},mask,true,weather,121,xy,12),0)
 assert.equal(checks,tested)
})
