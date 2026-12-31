import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {carFits,traversable} from '../worldgen/scene.ts'
import {findRoute} from '../worldgen/route.ts'
import {initialize} from '../inventory/state.ts'
import {ground,rollDrops} from '../inventory/actors.ts'
import {issue,rootOf} from '../inventory/ledger.ts'
import {inVan} from '../worldgen/van-seats.ts'
import {renderFoley} from '../sound/foley.ts'
import {playtest} from './playtest.mjs'
// Real gameplay with a disposable physical stock and driveable van. A separate
// parallel tap from each audible output to a single AnalyserNode samples the
// post-gain / post-filter signal. No sound generating test hook in production.
const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
world.mobs=[{x:900,y:922,level:0,hp:100,cool:0,uid:'foley-ordinary',form:'ordinary',stagger:1000}];world.fixed=true
const parking={x:900,y:910,level:0,yaw:0,speed:0};assert.ok(carFits(scene,parking,{x:1,y:0}));Object.assign(world.sites[1],parking)
const s=initialize(world,'working-foley');s.van.fuel=5000
const stock=ground(s,{...scene.map.spawn[0],level:0},'Запас мастерской')
const inputs=[issue(s,stock,'salvage_01',3),issue(s,stock,'salvage_02'),issue(s,stock,'salvage_03')];rollDrops(world)
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const dirs=[['d',1,1],['s',1,-1],['a',-1,-1],['w',-1,1],['ds',3,-1],['dw',-1,3],['as',1,-3],['aw',-3,1]].map(([keys,x,y])=>({keys:[...keys],x:x/Math.hypot(x,y),y:y/Math.hypot(x,y)}))
// Closed-loop real keyboard walking, not a position mutation. Use the same
// immutable geographic path to propose safe initial keyboard candidates.
async function approach(v,target,ready){
 await v.page.bringToFront()
 for(let iteration=0;iteration<50;iteration++){
  if(await ready())return
  const p={x:v.me.x,y:v.me.y,level:v.me.level},route=findRoute(scene,v.world,p,target,'walk',.35,2500)
  const goal=route?.find(q=>dist(q,p)>.24)??target
  const choices=dirs.map(d=>({...d,point:{x:p.x+d.x*.18,y:p.y+d.y*.18,level:p.level}})).filter(d=>traversable(scene,v.world,p,d.point)).sort((a,b)=>dist(a.point,goal)-dist(b.point,goal))
  assert.ok(choices.length,'real legal walking step')
  const chosen=choices[0];await v.page.keyboard.down('c');for(const k of chosen.keys)await v.page.keyboard.down(k)
  await v.wait(me=>dist(me,p)>.11,'responsive real walking controls',1700)
  for(const k of chosen.keys)await v.page.keyboard.up(k);await v.page.keyboard.up('c')
  await v.page.waitForTimeout(70)
 }
 assert.fail('could not reach actual van context')
}

const fingerprint=data=>data.length+':'+Array.from({length:18},(_,i)=>Math.round(data[Math.min(data.length-1,211+i*103)]*10000)).join(',')
await playtest({world,port:5289,production:true},async({open,read})=>{
 const a=await open('foley-listener',id,{beforeGoto:async page=>page.addInitScript(()=>{
  localStorage.setItem('rotline.ambience.v1',JSON.stringify({volume:0,muted:true}))
  const taps=new WeakMap(),buffers=[],active=new Set(),stats={peak:0,rms:0,maxActive:0,loopActive:0,loops:0,starts:0},sourceStart=AudioBufferSourceNode.prototype.start,connect=AudioNode.prototype.connect
  const fingerprint=data=>data.length+':'+Array.from({length:18},(_,i)=>Math.round(data[Math.min(data.length-1,211+i*103)]*10000)).join(',')
  AudioNode.prototype.connect=function(destination,...args){
   if(destination instanceof AudioDestinationNode){let analyser=taps.get(this.context)
    if(!analyser){analyser=this.context.createAnalyser();analyser.fftSize=1024;taps.set(this.context,analyser);const data=new Float32Array(1024)
     setInterval(()=>{analyser.getFloatTimeDomainData(data);let sum=0;for(const x of data){stats.peak=Math.max(stats.peak,Math.abs(x));sum+=x*x}stats.rms=Math.max(stats.rms,Math.sqrt(sum/data.length))},20)
    }connect.call(this,analyser)
   }return connect.call(this,destination,...args)
  }
  AudioBufferSourceNode.prototype.start=function(...args){
   if(this.buffer){const entry={key:fingerprint(this.buffer.getChannelData(0)),rate:this.buffer.sampleRate,duration:this.buffer.duration,loop:this.loop};buffers.push(entry);stats.starts++;active.add(this);if(this.loop){stats.loops++;stats.loopActive++}stats.maxActive=Math.max(stats.maxActive,active.size)
    this.addEventListener('ended',()=>{active.delete(this);if(this.loop)stats.loopActive--},{once:true})}
   return sourceStart.apply(this,args)
  }
  window.__foleyProbe={stats,buffers,reset:()=>{stats.peak=stats.rms=0},rates:()=>Array.from(active).filter(x=>x.loop&&x.buffer?.duration===1.5).map(x=>x.playbackRate.value)}
 })}),page=a.page
 const snapshot=()=>page.evaluate(()=>({...window.__foleyProbe.stats,buffers:window.__foleyProbe.buffers.slice(),rates:window.__foleyProbe.rates()}))
 const heard=async(kind,offset)=>{await page.waitForFunction(({keys,offset})=>window.__foleyProbe.buffers.slice(offset).some(e=>keys.includes(e.key)),{keys:[...Array(6)].map((_,i)=>fingerprint(renderFoley(kind,i,32000))),offset},{timeout:8000});await page.waitForTimeout(170);const v=await snapshot();assert.ok(v.rms>.00015,kind+' post-spatial RMS '+v.rms);assert.ok(v.peak<1.01,kind+' peak');return Number(v.rms.toFixed(5))}
 const start=async()=>{await page.waitForTimeout(600);await page.evaluate(()=>window.__foleyProbe.reset());return (await snapshot()).buffers.length}
 const measured={};await page.bringToFront()
 measured.infected=await heard('zgroan',0)
 await page.keyboard.press('i');await page.locator('#kitList .line').first().waitFor();await page.locator('[data-rail="1"]').click()
 let off=await start();await page.locator('[data-take="'+stock.id+'"]').click();await a.wait(()=>!a.inventory?.work&&inputs.every(v=>{const state=read().store;return state.items[v.id]&&rootOf(state,state.items[v.id]).owner===id}),'physical supplies picked from shared floor');measured.pickup=await heard('pickup',off)
 await page.locator('[data-rail="3"]').click();await page.locator('#kitList [data-id="curtain"]').click();await page.locator('#kitUse:enabled').waitFor();off=await start();const before=a.receipts.length
 await page.locator('#kitUse').click();await a.wait(()=>a.receipts.length>before,'real craft job',16000);assert.equal(a.receipts.at(-1).code,'OK');measured.sew=await heard('stitch',off)
 await page.keyboard.press('i');await page.locator('#use').filter({hasText:'Открыть дверь'}).waitFor();off=await start();await page.keyboard.press('e');await a.wait((_,w)=>w.sites[0].open,'real door opens');measured.door=await heard('doorOpen',off)
 off=await start();await approach(a,{x:900,y:911.4,level:0},()=>page.locator('#use').filter({hasText:'Сесть за руль'}).isVisible());const walk=await snapshot();assert.ok(walk.buffers.length>off);measured.steps=walk.rms;assert.ok(measured.steps>.00015)
 off=await start();await page.keyboard.press('e');await a.wait((_,w)=>w.driver===id,'real driver');measured.start=await heard('motorStart',off)
 await page.waitForTimeout(400);const idle=await snapshot();assert.equal(idle.loopActive,1);assert.equal(idle.rates.length,1)
 await page.evaluate(()=>window.__foleyProbe.reset());await page.keyboard.down('s');await a.wait((_,w)=>Math.abs(w.sites[1].speed)>1.5,'vehicle actually moving',10000);await page.waitForTimeout(400);const moving=await snapshot();assert.equal(moving.loopActive,1);assert.ok(moving.rates[0]>idle.rates[0]+.015);assert.ok(moving.rms>.00015);measured.engine=moving.rms;await a.shot('actual-engine-motion')
 await page.keyboard.up('s');await a.wait((_,w)=>w.sites[1].speed===0,'safe stop');off=await start();await page.keyboard.press('e');await a.wait((_,w)=>!inVan(w,id),'actual vehicle exit');measured.stop=await heard('motorStop',off);await page.waitForTimeout(700)
 const final=await snapshot();assert.equal(final.loopActive,0);assert.equal(final.loops,1);assert.ok(final.maxActive<=25)
 console.log(JSON.stringify({postGainPeakRms:measured,engineIdleRate:idle.rates[0],engineMovingRate:moving.rates[0],engineLoops:final.loops,maxAudioBufferSources:final.maxActive,bufferStarts:final.starts},null,2))
})
