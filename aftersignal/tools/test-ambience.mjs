import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {initialize} from '../inventory/state.ts'
import {weatherAt,weatherHour} from '../survival/weather.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),ids=[randomUUID(),randomUUID()]
world.mobs=[]
for(const [i,id] of ids.entries())world.players[id]=spawnHero(world,'mechanic',i)
Object.assign(world.players[ids[1]],world.sites[0].outside)
initialize(world)
const entry=scene.plans.get(world.sites[0].plan).entry
for(let t=7*weatherHour;t<=10*24*weatherHour;t+=weatherHour)
 if(weatherAt(t,world.region,world.geo.seed,world.geo.climateProfile,world.geo.calendarStart).precip>.65){world.t=t;break}
assert.ok(weatherAt(world.t,world.region,world.geo.seed,world.geo.climateProfile,world.geo.calendarStart).precip>.65,'actual deterministic rain front')
/** Test-only browser instrumentation observes the actual native WebAudio
 * graph and a digital analyser after its ambience bus, never a second
 * audible output. No production global or forced game state. */
async function installProbe(page){
 await page.addInitScript(()=>{
  const records=[],links=new WeakMap(),disconnected=new WeakSet(),targets=new WeakMap()
  const setTarget=AudioParam.prototype.setTargetAtTime
  AudioParam.prototype.setTargetAtTime=function(value,...args){targets.set(this,value);return setTarget.call(this,value,...args)}
  const target=p=>p?(targets.get(p)??p.value):0
  const create=AudioContext.prototype.createBufferSource
  AudioContext.prototype.createBufferSource=function(...args){
   const source=create.apply(this,args),record={source,started:false,stopped:false}
   records.push(record)
   const start=source.start.bind(source),stop=source.stop.bind(source)
   source.start=(...a)=>{record.started=true;return start(...a)}
   source.stop=(...a)=>{record.stopped=true;return stop(...a)}
   return source
  }
  const connect=AudioNode.prototype.connect,disconnect=AudioNode.prototype.disconnect
  AudioNode.prototype.connect=function(node,...args){
   if(node instanceof AudioNode){
    const value=links.get(this)??[];value.push(node);links.set(this,value);disconnected.delete(this)
   }
   return connect.call(this,node,...args)
  }
  AudioNode.prototype.disconnect=function(...args){
   if(!args.length){links.delete(this);disconnected.add(this)}
   return disconnect.apply(this,args)
  }
  let master,analyser
  window.__rotlineAmbientProbe=()=>{
   const active=records.filter(r=>r.started&&!r.stopped&&r.source.loop)
   const filter=r=>links.get(r.source)?.[0]
   const gain=r=>links.get(filter(r))?.[0]
   const pan=r=>links.get(gain(r))?.[0]
   const output=active[0]&&links.get(pan(active[0]))?.[0]
   if(output&&master!==output){
    master=output;analyser=output.context.createAnalyser();analyser.fftSize=2048
    output.connect(analyser)
   }
   let rms=0
   if(analyser){
    const data=new Float32Array(analyser.fftSize);analyser.getFloatTimeDomainData(data)
    rms=Math.sqrt(data.reduce((n,x)=>n+x*x,0)/data.length)
   }
   return {count:active.length,maxCut:Math.max(0,...active.map(r=>target(filter(r)?.frequency))),
    volume:target(master?.gain),rms,disconnected:!!master&&disconnected.has(master),
    allLoopSources:records.filter(r=>r.source.loop).length}
  }
 })
}
async function probe(v,expect,label){
 await v.page.bringToFront()
 const until=performance.now()+16000
 let stats
 while(performance.now()<until){
  stats=await v.page.evaluate(()=>window.__rotlineAmbientProbe())
  if(expect(stats))return stats
  await v.page.waitForTimeout(100)
 }
 assert.fail(label+' '+JSON.stringify(stats))
}
await playtest({world,port:5278},async({open})=>{
 const a=await open('ambience-room',ids[0],{beforeGoto:installProbe})
 const b=await open('ambience-field',ids[1],{beforeGoto:installProbe})
 const room=await probe(a,x=>x.count===4&&x.rms>.00015&&x.maxCut<2150&&x.volume>.4,'native room ambience and roof droplets')
 const outside=await probe(b,x=>x.count===3&&x.rms>.00015&&x.maxCut>5000,'native exposed rain')
 assert.ok(outside.maxCut>room.maxCut+1500)
 await a.page.bringToFront()
 await a.page.locator('#use .context-primary').filter({hasText:'Открыть дверь'}).click()
 await a.wait((_,w)=>w.geo.changes[entry]?.open,'actual doorway opened')
 const openDoor=await probe(a,x=>x.count===4&&x.maxCut>room.maxCut+350&&x.rms>.00015,'native acoustic doorway transition')
 await a.page.locator('#ambienceHud').click()
 await a.page.locator('#ambienceWindow[open]').waitFor()
 const volume=a.page.locator('#ambienceVolume')
 await volume.focus();await a.page.keyboard.press('Home')
 for(let i=0;i<7;i++)await a.page.keyboard.press('ArrowRight')
 assert.equal(await volume.inputValue(),'35')
 await a.page.locator('#ambienceMute').check()
 const muted=await probe(a,x=>x.count===0&&x.disconnected,'muting stops and disconnects the real ambience sources')
 assert.deepEqual(await a.page.evaluate(()=>JSON.parse(localStorage.getItem('rotline.ambience.v1'))),{volume:35,muted:true})
 await a.shot('ambience-muted-settings')
 await a.page.locator('#ambienceClose').click()
 await a.page.locator('#leaveSession').click()
 await b.wait((_,w)=>!w.players[ids[0]].online,'manual leave saves same profile')
 await a.page.reload()
 await a.page.locator('#ambienceStart').filter({hasText:'выкл.'}).waitFor()
 await a.enter()
 await a.page.waitForTimeout(1000)
 assert.equal((await a.page.evaluate(()=>window.__rotlineAmbientProbe())).count,0)
 await a.page.locator('#ambienceHud').click()
 await a.page.locator('#ambienceWindow[open]').waitFor()
 assert.equal(await volume.inputValue(),'35')
 assert.equal(await a.page.locator('#ambienceMute').isChecked(),true)
 await a.page.locator('#ambienceMute').uncheck()
 const restored=await probe(a,x=>x.count===4&&x.rms>.00008&&x.volume>.09&&x.volume<.16,'saved volume and new audio context restored without duplicate sources')
 await a.shot('ambience-restored-volume')
 await a.page.locator('#ambienceClose').click()
 console.log('Actual WebAudio analyser: closed room '+JSON.stringify(room)+'; outside '+JSON.stringify(outside)+'; open door '+JSON.stringify(openDoor)+'; muted '+JSON.stringify(muted)+'; reentered '+JSON.stringify(restored))
})
