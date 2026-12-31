import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {carFits,planAt} from '../worldgen/scene.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training')
for(const [i,caseName,y] of [[0,'rear-of-house',928.3],[1,'front-of-house',911.5]]){
 const w=district('training',scene),id=randomUUID(),p=w.players[id]=spawnHero(w,'mechanic');w.mobs=[];w.t=(720-1100+1440)%1440*50
 Object.assign(p,{x:914,y:920,level:0});assert.ok(clear(w,p)&&!planAt(scene,p))
 Object.assign(w.sites[1],{x:900,y,level:0,yaw:0,speed:0});assert.ok(carFits(scene,w.sites[1],{x:1,y:0}))
 await playtest({world:w,port:5386+i,production:true},async({open})=>{
  const v=await open('car-depth-'+caseName,id)
  const bodyPixels=async angle=>{
   return await v.page.evaluate(({x,y,px,py,a})=>{
    const canvas=document.querySelector('canvas'),k=21,c=canvas.getContext('2d'),cs=Math.cos(a),sn=Math.sin(a)
    const vx=canvas.width/2+k*((cs+sn)*(x-px)+(cs-sn)*(y-py)),vy=canvas.height/2+k*((cs-sn)*(x-px)-(cs+sn)*(y-py))/2
    const l=Math.max(0,Math.floor(vx-95)),t=Math.max(0,Math.floor(vy-85)),r=Math.min(canvas.width,Math.ceil(vx+95)),b=Math.min(canvas.height,Math.ceil(vy+50))
    if(r<=l||b<=t)return 0
    const data=c.getImageData(l,t,r-l,b-t).data
    let n=0;for(let i=0;i<data.length;i+=4)if((Math.abs(data[i]-140)<=2&&Math.abs(data[i+1]-154)<=2&&Math.abs(data[i+2]-139)<=2)||(Math.abs(data[i]-36)<=2&&Math.abs(data[i+1]-43)<=2&&Math.abs(data[i+2]-43)<=2))n++
    return n
   },{x:900,y,px:914,py:920,a:angle*Math.PI/2})
  }
  await v.page.waitForTimeout(600)
  const a=await bodyPixels(0);await v.shot(caseName+'-angle0')
  await v.page.keyboard.press('x');await v.page.keyboard.press('x');await v.page.waitForTimeout(400)
  const b=await bodyPixels(2);await v.shot(caseName+'-angle2')
  assert.ok(Math.max(a,b)>100,'native side and tyres visible in front; actual pixel evidence')
  if(i===0)assert.ok(a<b*.35,caseName+' rear occult '+a+' vs '+b)
  else assert.ok(b<a*.35,caseName+' front occult '+a+' vs '+b)
  console.log('CAR_DEPTH',caseName,a,b,'physical outside hull and reverse camera')
 })
}
