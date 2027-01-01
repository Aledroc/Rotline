import test from 'node:test'
import assert from 'node:assert/strict'
import {ambientSamples,ambientSampleRate,ambientSeconds,ambientTargets,ambienceGain,parseAmbience,
 atmosphereFor,type AmbientState,type LoopKind} from '../sound/ambient-model.ts'
import {ambientAudio} from '../sound/ambient.ts'
import {ambientReader} from '../sound/ambient-world.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {setOpen} from '../worldgen/scene.ts'
import {weatherAt} from '../survival/weather.ts'
import {setTimeout as delay} from 'node:timers/promises'

const weather={precip:.75,snow:false,windX:.67,windY:.24}
const state:AmbientState={terrain:'forest',cover:'outside',leak:0,shore:0,night:.15,angle:0,weather}
const selected=(x:AmbientState,kind:LoopKind)=>ambientTargets(x).find(a=>a.kind===kind)!
const rms=(a:Float32Array)=>Math.sqrt(a.reduce((n,x)=>n+x*x,0)/a.length)
test('Regional noise textures are original bounded deterministic loops, distinct spectra and level structure',()=>{
 const kinds:LoopKind[]=['wind','town','fields','forest','coast','polar','rain','snow','roof']
 const signatures=new Set<string>(),spectral=new Map<LoopKind,number>(),levels=new Map<LoopKind,number>()
 for(const kind of kinds){
  const a=ambientSamples(kind)
  assert.equal(a.length,ambientSampleRate*ambientSeconds)
  let peak=0,diff=0
  for(let i=0;i<a.length;i++){assert.ok(Number.isFinite(a[i]));peak=Math.max(peak,Math.abs(a[i]));if(i)diff+=(a[i]-a[i-1])**2}
  const level=rms(a)
  assert.ok(peak<=.780001&&level>.012,kind+' peak '+peak+' rms '+level)
  // The tail/head seam is an ordinary adjacent sample, not a hard full-amplitude jump.
  assert.ok(Math.abs(a[0]-a[a.length-1])<3*Math.sqrt(diff/a.length),kind+' seam beyond natural adjacent-noise scale')
  const signature=Array.from(a.slice(17000,17064)).join(',')
  signatures.add(signature);spectral.set(kind,diff/(a.length*level*level));levels.set(kind,level)
 }
 assert.equal(signatures.size,kinds.length)
 assert.deepEqual(ambientSamples('rain').slice(1000,1300),ambientSamples('rain').slice(1000,1300))
 assert.ok(spectral.get('forest')!>spectral.get('town')!*1.5)
 assert.ok(spectral.get('rain')!>spectral.get('roof')!*1.5)
 assert.ok(levels.get('rain')!>levels.get('snow')!)
 console.log('Original loops, normalized sample RMS:',JSON.stringify(Object.fromEntries(levels)))
})
test('Real shelter, intense rain, opening a portal, polar snow, coastline and local volume have different targets',()=>{
 const indoor={...state,cover:'room' as const,leak:0},open={...indoor,leak:.6},tunnel={...state,cover:'tunnel' as const}
 assert.ok(selected(state,'wind').gain>selected(indoor,'wind').gain)
 assert.ok(selected(state,'rain').cut>selected(open,'rain').cut)
 assert.ok(selected(open,'rain').cut>selected(indoor,'rain').cut)
 assert.equal(selected(state,'roof').gain,0);assert.ok(selected(indoor,'roof').gain>.1)
 assert.equal(selected(tunnel,'roof').gain,0);assert.ok(selected(tunnel,'rain').gain<.02)
 const snow={...state,terrain:'polar' as const,weather:{...weather,snow:true}}
 assert.ok(selected(snow,'snow').gain<selected(state,'rain').gain)
 const dry={...state,weather:{...weather,precip:0}}
 assert.equal(selected(dry,'rain').gain,0)
 const shore={...state,terrain:'coast' as const,shore:1}
 assert.ok(selected(shore,'coast').gain>selected({...shore,shore:0},'coast').gain*5)
 assert.equal(atmosphereFor('forest'),'forest');assert.equal(atmosphereFor('','10,20~polar'),'polar')
 assert.equal(atmosphereFor('rural'),'fields');assert.equal(atmosphereFor('city'),'town')
 assert.deepEqual(parseAmbience('{"volume":140,"muted":true}'),{volume:100,muted:true})
 assert.deepEqual(parseAmbience('broken'),{volume:70,muted:false})
 assert.ok(Math.abs(ambienceGain({volume:50,muted:false})-.25)<1e-8)
 assert.equal(ambienceGain({volume:50,muted:true}),0)
 const scene=buildScene('training'),world=district('training',scene)
 const p=world.players.p=spawnHero(world,'mechanic'),read=ambientReader()
 const sky=weatherAt(world.t,world.region,world.geo?.seed,world.geo?.climateProfile,world.geo?.calendarStart),plan=scene.plans.get(world.sites[0].plan!)!,door=plan.walls.find(e=>e.id===plan.entry)
 assert.ok(door)
 const closed=read(world,'p',scene,sky,0,0)!
 assert.equal(closed.cover,'room');assert.equal(closed.leak,0)
 setOpen(world,door,true)
 assert.equal(read(world,'p',scene,sky,0,100),undefined,'bounded geometry refresh')
 const opened=read(world,'p',scene,sky,0,250)!
 assert.equal(opened.cover,'room');assert.ok(opened.leak>.2,opened.leak.toString())
 Object.assign(p,world.sites[0].outside)
 assert.equal(read(world,'p',scene,sky,0,500)!.cover,'outside')
})
class Param{
 value=0
 cancelAndHoldAtTime(){}
 cancelScheduledValues(){}
 setValueAtTime(v:number){this.value=v}
 setTargetAtTime(v:number){this.value=v}
}
class AudioNodeStub{
 gain=new Param()
 frequency=new Param()
 pan=new Param()
 Q=new Param()
 loop=false
 type=''
 buffer?:{duration:number}
 stopped=false
 disconnected=false
 connect(target:AudioNodeStub){return target}
 disconnect(){this.disconnected=true}
 start(){}
 stop(){this.stopped=true}
}
test('Ambience graph lazily creates bounded sources, mutes/stops, reuses buffers and releases on session exit',async()=>{
 const nodes:AudioNodeStub[]=[],sources:AudioNodeStub[]=[]
 let buffers=0
 const node=()=>{const n=new AudioNodeStub();nodes.push(n);return n}
 const ac={currentTime:0,state:'running',sampleRate:8000,destination:new AudioNodeStub(),
  createGain:node,createBiquadFilter:node,createStereoPanner:node,
  createBufferSource:()=>{const n=node();sources.push(n);return n},
  createBuffer:(_channels:number,length:number,rate:number)=>{buffers++;return {duration:length/rate,copyToChannel(){}}}}
 const audio=ambientAudio(ac as unknown as AudioContext,{volume:70,muted:false})
 assert.equal(audio.sources(),0)
 const dry={...state,weather:{...weather,precip:0}}
 audio.update(dry);assert.equal(audio.sources(),1)
 audio.update(dry);assert.equal(audio.sources(),2)
 audio.update({...state,cover:'room'});assert.equal(audio.sources(),3)
 audio.update({...state,cover:'room'});assert.equal(audio.sources(),4)
 assert.equal(buffers,4)
 const count=sources.length
 audio.update({...state,cover:'room'});assert.equal(sources.length,count)
 audio.update(dry);ac.currentTime+=.8;audio.update(dry);assert.equal(audio.sources(),2)
 audio.settings({volume:70,muted:true});await delay(400)
 assert.equal(audio.sources(),0);assert.ok(sources.every(v=>v.stopped&&v.disconnected))
 audio.settings({volume:35,muted:false});assert.equal(audio.sources(),2);assert.equal(buffers,4)
 audio.close();audio.close();assert.equal(audio.sources(),0)
 assert.ok(nodes.every(n=>n.disconnected));audio.update(state);assert.equal(audio.sources(),0)
})
