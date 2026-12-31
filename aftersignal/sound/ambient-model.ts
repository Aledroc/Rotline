/** Non-musical original ambience. No external recordings, no game-state
 * mutations or network messages. All parameters are cosmetic. */
import {stereo} from './events.ts'
import type {WeatherSample} from '../survival/weather.ts'
export const ambienceStorage='rotline.ambience.v1'
export const ambienceDefault={volume:70,muted:false}
export type AmbiencePrefs={volume:number,muted:boolean}
const bound=(n:number,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n))
export function parseAmbience(value:string|null):AmbiencePrefs{
 try{
  const v=JSON.parse(value??'null')
  if(v&&typeof v==='object')return {volume:typeof v.volume==='number'&&Number.isFinite(v.volume)?Math.round(bound(v.volume,0,100)):ambienceDefault.volume,muted:v.muted===true}
 }catch{}
 return {...ambienceDefault}
}
export const ambienceGain=(p:AmbiencePrefs)=>p.muted?0:(bound(p.volume,0,100)/100)**2
export type Atmosphere='town'|'fields'|'forest'|'coast'|'polar'
export type Cover='outside'|'room'|'tunnel'|'vehicle'
export const atmosphereFor=(terrain:string,region=''):Atmosphere=>{
 const value=terrain||region.split('~').at(-1)||''
 if(value==='forest')return 'forest'
 if(value==='rural'||value==='field'||value==='fields')return 'fields'
 if(value==='island'||value==='coast')return 'coast'
 if(value==='polar')return 'polar'
 return 'town'
}
export type AmbientState={terrain:Atmosphere,cover:Cover,leak:number,shore:number,night:number,angle:number,
 weather:Pick<WeatherSample,'precip'|'snow'|'windX'|'windY'>}
export type LoopKind='wind'|'rain'|'snow'|'roof'|Atmosphere
export type Layer={kind:LoopKind,gain:number,cut:number,pan:number}
const profile:Record<Atmosphere,{wind:number,texture:number,cut:number}>={
 town:{wind:.72,texture:.15,cut:1650},
 fields:{wind:1,texture:.25,cut:3600},
 forest:{wind:.68,texture:.32,cut:4900},
 coast:{wind:1.04,texture:.32,cut:2350},
 polar:{wind:1.18,texture:.16,cut:2600}
}
export const ambientLoopBudget=4
/** Rain intensity changes continuously, snow is softer, sheltered weather
 * uses a separate roof texture. Open real exterior doors leak some air. */
export function ambientTargets(s:AmbientState):Layer[]{
 const p=profile[s.terrain],w=s.weather,wind=bound(Math.hypot(w.windX,w.windY)),wet=bound(w.precip)
 const leak=s.cover==='outside'?1:s.cover==='tunnel'?.025:s.cover==='vehicle'?.32+.6*bound(s.leak):.13+.55*bound(s.leak)
 const roof=s.cover==='room'?1:s.cover==='vehicle'?.45:0
 const pan=stereo(w.windX,w.windY,s.angle)*.54*leak
 const daylight=1-.28*bound(s.night)
 const sceneGain=p.texture*daylight*(.4+.6*wind)*(s.terrain==='coast'?.12+.88*bound(s.shore):1)*(1-.37*wet)
 const airGain=(.08+.39*wind)*p.wind*(1+.14*wet)
 const airCut=620+wind*1650
 return [
  {kind:'wind',gain:airGain*leak,cut:240+(airCut-240)*leak,pan},
  {kind:s.terrain,gain:sceneGain*leak,cut:260+(p.cut-260)*leak,pan:pan*.52},
  {kind:w.snow?'snow':'rain',gain:wet*(w.snow?.18:.52)*leak,cut:360+((w.snow?3000:6200)-360)*leak,pan:pan*.35},
  {kind:'roof',gain:wet*(w.snow?.05:.39)*roof*(1-.18*bound(s.leak)),cut:s.cover==='vehicle'?1150:1800,pan:0}
 ]
}
/** Seeded buffered textures at 22.05kHz. No recurring synth per frame.
 * A short overlap blends the tail into the head, not a hard loop restart. */
export const ambientSampleRate=22050
export const ambientSeconds=12
const kinds:LoopKind[]=['wind','town','fields','forest','coast','polar','rain','snow','roof']
export function ambientSamples(kind:LoopKind,rate=ambientSampleRate){
 if(!kinds.includes(kind)||!Number.isInteger(rate)||rate<8000||rate>48000)throw Error('Unsupported ambience texture')
 const length=rate*ambientSeconds,fade=Math.floor(rate*.42),raw=new Float32Array(length+fade)
 let seed=(0x7d1b3+7919*(kinds.indexOf(kind)+1))>>>0
 const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2147483648-1}
 const alpha=(hz:number)=>1-Math.exp(-Math.PI*2*hz/rate)
 const lo=alpha(75),mid=alpha(650),fast=alpha(3900),slow=alpha(.7),swell=alpha(.19),leaf=alpha(8)
 let a=0,b=0,c=0,gust=0,wave=0,flutter=0,drop=0,resonance=0,previous=0,previousSample=0
 const gustPeriod=Math.max(1,Math.floor(rate*.17)),wavePeriod=Math.max(1,Math.floor(rate*.93))
 const dropletDecay=Math.exp(-1/(rate*(kind==='roof'?.023:.007)))
 const resonDecay=Math.exp(-1/(rate*.037))
 // The per-kind shape is broad-band turbulent noise/irregular transients,
 // not repeating notes or a beat. Relative weights intentionally different.
 for(let i=0;i<raw.length;i++){
  const n=rand()
  a+=lo*(n-a);b+=mid*(n-b);c+=fast*(n-c)
  // Slowly varying random gust/pulse energy, using held random shots rather
  // than the mean of per-sample white noise (the latter modulates inaudibly).
  if(i%gustPeriod===0)previous=rand()
  gust+=slow*(previous-gust)
  if(i%wavePeriod===0)resonance=rand()
  wave+=swell*(resonance-wave)
  flutter+=leaf*((n>0?.85:-.85)-flutter)
  const d=rand()
  if(d>.9993)drop=.42+.55*rand()
  drop*=dropletDecay
  let value=0
  if(kind==='wind')value=(a*3.1+(b-a)*.49+(c-b)*.12)*(.47+.48*bound(gust+.4))
  else if(kind==='town')value=(a*3.4+(b-a)*.54+(c-b)*.13)*(.67+.24*gust)+(b-a)*drop*.42
  else if(kind==='fields')value=(b-a)*(.58+.42*bound(gust+.35))+(c-b)*(.13+.48*bound(flutter*5+.4))+(c-b)*drop*.22
  else if(kind==='forest')value=(b-a)*(.35+.35*bound(gust+.5))+(c-b)*(.43+.76*bound(flutter*7+.32))+(n-c)*drop*.39
  else if(kind==='coast')value=(a*1.55+(b-a)*.85+(c-b)*.28)*(.19+.81*bound(wave*1.6+.47)**2)
  else if(kind==='polar')value=(a*1.4+(b-a)*.74+(c-b)*.36)*(.48+.48*bound(gust+.55))+(c-b)*drop*.18
  else if(kind==='rain')value=(c-b)*.50+(n-c)*(.38+.55*drop)+(b-a)*drop*.39
  else if(kind==='snow')value=(c-b)*(.19+.2*bound(gust+.5))+(b-a)*.38+(n-c)*.13*drop
  else if(kind==='roof'){
   // Muffled random roof impacts. Envelope and low-frequency jitter only;
   // there is no pitched tune and no external impulse recording.
   const tap=d>.9993?.35+.5*rand():0
   previousSample=previousSample*resonDecay+tap
   value=a*1.5+(b-a)*(.19+previousSample*1.45)+(c-b)*.08*drop
  }
  raw[i]=value
 }
 const result=new Float32Array(length)
 let peak=0,mean=0
 for(let i=0;i<length;i++){
  const q=i<fade?i/fade:1
  const v=raw[i]*q+(i<fade?raw[length+i]*(1-q):0)
  result[i]=v;mean+=v
 }
 mean/=length
 for(let i=0;i<length;i++){result[i]-=mean;peak=Math.max(peak,Math.abs(result[i]))}
 const scale=peak>.78?.78/peak:1
 if(scale!==1)for(let i=0;i<length;i++)result[i]*=scale
 return result
}
