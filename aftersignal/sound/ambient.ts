import {ambientLoopBudget,ambientSampleRate,ambientSamples,ambientTargets,ambienceGain,
 type AmbientState,type AmbiencePrefs,type Layer,type LoopKind} from './ambient-model.ts'

type Channel={source:AudioBufferSourceNode,filter:BiquadFilterNode,gain:GainNode,pan:StereoPannerNode,
 target:Layer,idleAt?:number}
const buffers=new WeakMap<AudioContext,Map<LoopKind,AudioBuffer>>()
function bufferFor(ac:AudioContext,kind:LoopKind){
 let cache=buffers.get(ac)
 if(!cache){cache=new Map();buffers.set(ac,cache)}
 let b=cache.get(kind)
 if(!b){
  const rate=Math.min(ac.sampleRate,ambientSampleRate),samples=ambientSamples(kind,rate)
  b=ac.createBuffer(1,samples.length,rate)
  b.copyToChannel(samples,0);cache.set(kind,b)
 }
 return b
}
function ease(p:AudioParam,value:number,now:number,tau:number){
 // Starting from the actual current ramp value prevents clicks when entering
 // shelter or moving a physical volume control during a previous transition.
 if(typeof p.cancelAndHoldAtTime==='function')p.cancelAndHoldAtTime(now)
 else{const current=p.value;p.cancelScheduledValues(now);p.setValueAtTime(current,now)}
 p.setTargetAtTime(value,now,tau)
}
/** Exactly one ambient bus per game connection; at most four loop sources,
 * lazily cached buffers and no duplicate on reconnect. Existing contact SFX
 * and machinery route independently and are unaffected by this slider. */
export function ambientAudio(ac:AudioContext,start:AmbiencePrefs){
 let prefs={...start},model:AmbientState|undefined,master:GainNode|undefined,lastMaster=-1,closed=false
 let muteTimer:ReturnType<typeof setTimeout>|undefined
 const channels=new Map<LoopKind,Channel>()
 function remove(kind:LoopKind,ch:Channel){
  channels.delete(kind)
  try{ch.source.stop()}catch{}
  ch.source.disconnect();ch.filter.disconnect();ch.gain.disconnect();ch.pan.disconnect()
 }
 function dispose(){
  for(const [kind,ch] of channels)remove(kind,ch)
  master?.disconnect();master=undefined;lastMaster=-1
 }
 function bus(target:number){
  if(!master&&target>0){
   master=ac.createGain();master.gain.value=0;master.connect(ac.destination)
  }
  if(master&&lastMaster!==target){lastMaster=target;ease(master.gain,target,ac.currentTime,.075)}
 }
 function begin(layer:Layer){
  if(!master||channels.size>=ambientLoopBudget)return
  const source=ac.createBufferSource(),filter=ac.createBiquadFilter(),gain=ac.createGain(),pan=ac.createStereoPanner()
  source.buffer=bufferFor(ac,layer.kind);source.loop=true
  filter.type='lowpass';filter.frequency.value=layer.cut;filter.Q.value=.55
  pan.pan.value=layer.pan;gain.gain.value=0
  source.connect(filter).connect(gain).connect(pan).connect(master)
  const ch={source,filter,gain,pan,target:{...layer,gain:0}}
  channels.set(layer.kind,ch)
  // Layer phases independent: no simultaneous periodic gust resets.
  source.start(0,(channels.size*.71)%source.buffer.duration)
  return ch
 }
 function apply(layer:Layer,now:number){
  let ch=channels.get(layer.kind)
  if(layer.gain<.003){
   if(!ch)return
   if(ch.idleAt===undefined){ch.idleAt=now;ease(ch.gain.gain,0,now,.095);ch.target.gain=0}
   else if(now-ch.idleAt>.55)remove(layer.kind,ch)
   return
  }
  if(!ch)ch=begin(layer)
  if(!ch)return
  ch.idleAt=undefined
  if(Math.abs(ch.target.gain-layer.gain)>=.003){ease(ch.gain.gain,layer.gain,now,.14);ch.target.gain=layer.gain}
  if(Math.abs(ch.target.cut-layer.cut)>=10){ease(ch.filter.frequency,layer.cut,now,.14);ch.target.cut=layer.cut}
  if(Math.abs(ch.target.pan-layer.pan)>=.015){ease(ch.pan.pan,layer.pan,now,.16);ch.target.pan=layer.pan}
 }
 function update(next:AmbientState){
  if(closed)return
  model=next
  const volume=ambienceGain(prefs)
  if(!volume||ac.state!=='running')return
  bus(volume)
  const layers=ambientTargets(next),active=new Set(layers.map(l=>l.kind)),now=ac.currentTime
  // Different biome/snow family is a different loop; never exceed the global
  // four-layer cap during replacement. Intensity/shelter use only ramps.
  for(const [kind,ch] of channels)if(!active.has(kind))remove(kind,ch)
  // First encounter builds at most one uncached short loop per low-rate
  // listener update; avoid synthesizing every layer in one gameplay frame.
  let generated=false
  for(const l of layers){
   if(l.gain>=.003&&!channels.has(l.kind)&&!buffers.get(ac)?.has(l.kind)){
    if(generated)continue
    generated=true
   }
   apply(l,now)
  }
 }
 function settings(next:AmbiencePrefs){
  if(closed)return
  prefs={...next}
  if(muteTimer!==undefined){clearTimeout(muteTimer);muteTimer=undefined}
  if(!ambienceGain(prefs)){
   bus(0)
   if(master)muteTimer=setTimeout(()=>{muteTimer=undefined;if(!ambienceGain(prefs))dispose()},360)
  }else if(model)update(model)
 }
 function close(){
  if(closed)return
  closed=true
  if(muteTimer!==undefined)clearTimeout(muteTimer)
  dispose()
 }
 return {update,settings,close,sources:()=>channels.size}
}
