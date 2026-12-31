import {stereo,type Cue} from './events.ts'
import {dist,visible,type World} from '../sim.ts'

/** Mono foley from impulses, short resonances and filtered noise. No samples or recordings. */
const sounds={
 step:[.17,90,.16,280,.32,1],
 rustle:[.29,118,.05,1140,.33,4],
 latch:[.19,860,.21,5200,.56,2],
 tool:[.28,910,.39,4200,.46,3],
 water:[.35,450,.4,750,.29,5],
 motor:[.34,88,.31,710,.45,3],
 hit:[.23,153,.48,630,.42,1],
 hurt:[.33,169,.46,480,.31,2],
 shot:[.54,104,.82,8100,.89,1],
 radio:[.42,1420,.08,2100,.4,6],
 crack:[.29,430,.3,3900,.8,4],
 glass:[.45,2310,.31,9000,.31,6],
 scrape:[.48,204,.16,1800,.5,7]
} as const
export function texture(e:Cue):keyof typeof sounds{
 if(e.type==='push'||e.type==='bash'||e.type==='grasp'||e.type==='fall')return 'hit'
 if(e.type==='noise')return 'tool'
 if(e.type==='gate')return 'scrape'
 if(e.type==='call'||e.type==='breath')return 'hurt'
 if(Object.hasOwn(sounds,e.type))return e.type as keyof typeof sounds
 switch(e.action){
  case 'drink':case 'Pour':case 'Refill':case 'brew':case 'mix':case 'fill':case 'clean':case 'boil':
  case 'wash':case 'filter':case 'irrigate':case 'rehydrate':return 'water'
  case 'dismantle':case 'install':case 'service':case 'repair':case 'brace':case 'fasten':case 'Dismantle':return 'tool'
  case 'receive':case 'transmit':case 'diagnose':return 'radio'
  case 'insulate':case 'cool':case 'unlock':case 'supplyCharge':case 'light':case 'chamber':case 'load':
  case 'connect':case 'wire':case 'opener':case 'openCan':case 'Load':case 'Unseal':return 'latch'
  case 'refuel':case 'boost':return 'motor'
  default:return e.action?'rustle':'latch'
 }
}
export function samples(kind:keyof typeof sounds,variant:number,rate:number){
 const [length,freq,amount,cut,volume,repeats]=sounds[kind]
 const data=new Float32Array(Math.ceil(rate*length))
 let seed=4147+variant*823
 const random=()=>{seed=Math.imul(seed,1664525)+1013904223>>>0;return seed/2147483648-1}
 const alpha=1-Math.exp(-Math.PI*2*cut/rate)
 for(let n=0;n<repeats;n++){
  let low=0,phase=0
  const at=Math.floor(n*data.length*(.62+random()*.06)/repeats)
  const pitch=freq*(1+random()*(n?.24:.03))
  const span=(data.length-at)*(repeats>1?.48:.98)
  const weight=volume*(n?.6:1)*(kind==='step'?.64:1)
  for(let i=0;i<span&&i+at<data.length;i++){
   const t=i/span
   low+=alpha*(random()-low)
   phase+=Math.PI*2*pitch*(kind==='water'?.68+t*t:1-.51*Math.sqrt(t))/rate
   const envelope=Math.min(1,i/rate*900)*Math.exp(-t*(kind==='shot'?9:5))*(1-t*t)
   data[i+at]+=weight*envelope*(amount*Math.sin(phase)+low)
  }
 }
 return data
}
export function contacts(ac:AudioContext,maxVoices=32){
 // The caller reserves one machinery source and at most four ambience loops.
 const budget=Math.max(1,Math.min(32,maxVoices))
 const cache=new Map<string,AudioBuffer>(),last=new Map<string,number>(),voices=new Set<AudioBufferSourceNode>()
 function play(w:World,id:string,angle:number,e:Cue){
  const p=w.players[id],distance=e.cost??dist(p,e),radius=e.radius??(e.type==='shot'?110:40)
  if(voices.size>=budget||distance>radius||ac.state!=='running')return
  const kind=texture(e)
  let n=e.seq%6
  if(n===last.get(kind))n=(n+1)%6
  last.set(kind,n)
  const key=kind+'/'+n
  if(!cache.has(key)){
   const sampleset=samples(kind,n,ac.sampleRate),buffer=ac.createBuffer(1,sampleset.length,ac.sampleRate)
   buffer.copyToChannel(sampleset,0)
   cache.set(key,buffer)
  }
  const source=ac.createBufferSource(),gain=ac.createGain(),pan=ac.createStereoPanner()
  const clear=!e.indirect&&(distance<.1||visible(w,p,e,false))
  pan.pan.value=stereo(e.x-p.x,e.y-p.y,angle)
  gain.gain.value=(clear?.56:.19)*(1-.75*distance/radius)/(1+distance*.12)
  source.buffer=cache.get(key)!
  if(clear)source.connect(gain)
  else{
   const filter=ac.createBiquadFilter()
   filter.type='lowpass';filter.frequency.value=Math.max(520,2150-(e.loss??11)*112)
   source.connect(filter).connect(gain)
  }
  gain.connect(pan).connect(ac.destination)
  voices.add(source)
  source.onended=()=>{voices.delete(source);source.disconnect();gain.disconnect();pan.disconnect()}
  source.start()
 }
 return {play,close:()=>{for(const voice of voices)voice.stop();voices.clear()}}
}
