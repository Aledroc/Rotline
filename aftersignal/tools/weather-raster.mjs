/** Optional local native software-raster evidence, not the live game or
 * a game FPS benchmark. Requires @napi-rs/canvas on the test host. */
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {weatherAt,weatherHour,weatherDay} from '../survival/weather.ts'
import {makePrecipitation,underRoofDrop,precipitationBudget} from '../worldgen/weather-render.ts'
import {SpatialIndex} from '../worldgen/spatial.ts'
import {rect,shapeBounds,outlinePath} from '../worldgen/shape.ts'
const require=createRequire(import.meta.url)
const {createCanvas}=require(process.env.CANVAS_PACKAGE||'/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/@napi-rs/canvas')
const image=createCanvas(1500,1000),c=image.getContext('2d')
const plans=[{level:0,shape:rect(-9,6,9,12),walls:[]},{level:0,shape:rect(14,-9,12,10),walls:[]}]
for(const p of plans)p.bounds=shapeBounds(p.shape)
const scene={index:new SpatialIndex(plans)},covered=q=>underRoofDrop(scene,q),seed='visual-weather'
function pick(region){
 for(let t=6*weatherHour;t<12*weatherDay;t+=500){
  const w=weatherAt(t,region,seed)
  if(w.precip>.86&&t>w.transitionEnd)return {w,t}
 }
 throw Error('Cannot find strong seeded front')
}
const {w:rain,t}=pick('training'),{w:snow,t:st}=pick('77,15~polar')
c.fillStyle='#242f2d';c.fillRect(0,0,1500,1000)
c.fillStyle='#e3dfc5';c.font='bold 25px sans-serif';c.fillText('ROTLINE · ПОГОДНЫЙ ФРОНТ',26,34)
c.font='16px sans-serif';c.fillStyle='#b9c9b9';c.fillText('Нативный Canvas-код осадков, тот же seed/мировое время/геометрическая крыша · не скриншот всей игры',26,58)
function panel(x,y,W,H,w,t,inside,label){
 const k=16,xy=(x0,y0,h=0)=>[x+W/2+k*(x0+y0),y+H/2+k*(x0-y0)/2-k*h]
 c.save();c.beginPath();c.rect(x,y,W,H);c.clip();c.fillStyle=w.snow?'#9caeae':'#4a584b';c.fillRect(x,y,W,H)
 c.save();c.transform(k,k/2,k,-k/2,x+W/2,y+H/2)
 c.strokeStyle=w.snow?'#66767c':'#3e4544';c.lineWidth=4;c.beginPath();c.moveTo(-20,0);c.lineTo(20,0);c.stroke()
 c.strokeStyle='#898e75';c.lineWidth=.12;c.setLineDash([2,3]);c.stroke();c.restore()
 if(inside){
  const floor=rect(0,0,22,18)
  outlinePath(c,floor,(x,y)=>xy(x,y));c.fillStyle='#958b74';c.fill('evenodd');c.strokeStyle='#344642';c.stroke()
  for(let i=0;i<6;i++){
   const shelf=rect(-7+3*i,4,1.8,1)
   outlinePath(c,shelf,(x,y)=>xy(x,y,.75));c.fillStyle='#6e796c';c.fill('evenodd');c.strokeStyle='#354742';c.stroke()
  }
 }else for(const p of plans){
  outlinePath(c,p.shape,(x,y)=>xy(x,y,3.1));c.fillStyle=w.snow?'#b9c6c7':'#63716b';c.fill('evenodd');c.strokeStyle='#273a3b';c.lineWidth=2;c.stroke()
 }
 const painter=makePrecipitation(),n=painter.paint(c,scene,seed,{x:0,y:0},covered,inside,w,t,xy,k)
 if(inside)assert.equal(n,0);else assert.ok(n>8&&n<=precipitationBudget)
 c.restore();c.strokeStyle='#657365';c.lineWidth=1;c.strokeRect(x,y,W,H)
 c.fillStyle='#263633';c.fillRect(x+1,y+1,W-2,34);c.fillStyle='#e1d7b7';c.font='bold 15px sans-serif'
 c.fillText(label+' · '+Math.round(w.tempC)+' °C · '+Math.round(w.precip*100)+'% интенсивности',x+12,y+23)
}
panel(18,76,724,430,rain,t,false,'ЛИВЕНЬ · ОТКРЫТАЯ УЛИЦА')
panel(758,76,724,430,rain,t,true,'ТОТ ЖЕ ФРОНТ · ПОД КРЫШЕЙ')
panel(18,524,724,430,snow,st,false,'СНЕГ · ПОЛЯРНЫЙ РАЙОН')
panel(758,524,724,430,rain,t+4,false,'ТОТ ЖЕ МИР · ДРУГОЙ МОМЕНТ')
writeFileSync(process.argv[2]||'/tmp/rotline-q27-weather.png',image.toBuffer('image/png'))
const testCanvas=createCanvas(1280,720),tc=testCanvas.getContext('2d'),xy=(x,y,h=0)=>[640+21*(x+y),360+10.5*(x-y)-21*h]
const painter=makePrecipitation(),times=[]
let total=0,max=0,calls=0
for(let n=0;n<150;n++){
 const start=performance.now(),count=painter.paint(tc,scene,seed,{x:0,y:0},q=>{calls++;return covered(q)},false,rain,t+n,xy,21)
 times.push(performance.now()-start);total+=count;max=Math.max(max,count)
}
times.sort((a,b)=>a-b)
assert.equal(painter.rebuilds(),1)
assert.ok(max<=precipitationBudget)
console.log(JSON.stringify({frames:150,meanDrops:total/150,maxDrops:max,roofQueries:calls,rebuilds:painter.rebuilds(),
 medianMs:times[75],p95Ms:times[142],inside:0}))
