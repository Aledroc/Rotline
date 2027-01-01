/** Deterministic game weather. Shared by simulation and presentation, solely
 * from existing saved world tick/region/seed. No client wall-clock, packets,
 * weather history allocation or dependence on exploration order. */
import {stream,clamp} from '../worldgen/spatial.ts'
import {geographicClimate,type GeographicClimate} from './geographic-climate.ts'
import {validCalendarStart} from '../worldgen/solar.ts'
export const weatherHour=3000,weatherDay=24*weatherHour
export const weatherSampleTick=(t:number)=>Math.floor(Math.max(0,t)/20)*20
type Target={precip:number,temp:number,windX:number,windY:number,transition:number}
export type WeatherSample={
 /** Existing Environment.rain field is liquid-equivalent wetting intensity. */
 rain:number,tempC:number,precip:number,snow:boolean,windX:number,windY:number,
 frontStart:number,frontEnd:number,transitionEnd:number
}
function climate(region:string){
 const polar=region.endsWith('~polar'),island=region.endsWith('~island'),forest=region.endsWith('~forest')
 return {polar,base:polar?-8:island?32:forest?17:20,chance:polar?.42:island?.62:forest?.52:.35}
}
/** Four independently seeded 3–8 h fronts sum to exactly 24h. Random
 * access to any saved day costs at most four short bounded calculations. */
export function frontDurations(seed:string,day:number){
 const rand=stream(seed,'weather-front-length-v2',String(day))
 const durations:number[]=[]
 let hours=24
 for(let i=0;i<4;i++){
  const left=3-i,low=Math.max(3,hours-8*left),high=Math.min(8,hours-3*left)
  const n=low+Math.floor(rand()*(high-low+1))
  durations.push(n*weatherHour);hours-=n
 }
 return durations
}
function target(seed:string,q:ReturnType<typeof climate>,day:number,slot:number):Target{
 const rand=stream(seed,'weather-target-v2',String(day),slot)
 const wet=rand()<q.chance,precip=wet?.22+rand()*.78:0
 const temp=q.base+(rand()-.5)*(q.polar?7:q.base>=30?4:6)-precip*1.8
 const dir=rand()*2*Math.PI,magnitude=.12+rand()*.68+precip*.3
 return {precip,temp,windX:Math.cos(dir)*magnitude,windY:Math.sin(dir)*magnitude,
  transition:(15+Math.floor(rand()*26))*50}
}
export const smooth=(x:number)=>{const a=clamp(x,0,1);return a*a*(3-2*a)}
const mix=(a:number,b:number,q:number)=>a+(b-a)*q
export function weatherAt(tick:number,region:string,seed?:string,profile?:GeographicClimate,calendarStart?:number):WeatherSample{
 const t=weatherSampleTick(tick),legacy=climate(region),geographic=profile?.version===1&&validCalendarStart(calendarStart),day=Math.floor(t/weatherDay)
 const q=geographic?geographicClimate(profile!,calendarStart!,day):legacy
 // The archived non-geographical training route had no precipitation and
 // fixed temperature. Preserve that existing compatibility contract.
 if(!seed)return {rain:0,precip:0,snow:false,tempC:region.endsWith('~forest')?20:legacy.base,
  windX:0,windY:0,frontStart:0,frontEnd:weatherDay,transitionEnd:0}
 const offset=t-day*weatherDay,lengths=frontDurations(seed,day)
 let slot=0,start=0
 while(slot<3&&offset>=start+lengths[slot]){start+=lengths[slot];slot++}
 const now=target(seed,q,day,slot),last=slot?target(seed,q,day,slot-1):target(seed,geographic?geographicClimate(profile!,calendarStart!,day-1):q,day-1,3)
 const weight=smooth((offset-start)/now.transition)
 // Preserve clear initial six hours of every new geographical room,
 // with a smooth half-hour entry into the naturally selected front.
 const intro=smooth((t-6*weatherHour)/(30*50))
 const precip=mix(last.precip,now.precip,weight)*intro
 const minutes=(1100+t/50)%1440
 const diurnal=Math.cos((minutes-900)/1440*2*Math.PI)*(q.polar?1.2:q.base>=30?1.4:2.4)
 const tempC=mix(last.temp,now.temp,weight)+diurnal
 // A cold front can actually turn rain into snow in a mapped region.
 // Wetting is a continuous liquid-equivalent blend around freezing, not
 // a discontinuous jump. Legacy synthetic/old saves retain exact output.
 return {precip,snow:geographic?tempC<=0:q.polar,rain:precip*(geographic?mix(.45,1,smooth((tempC+1)/2)):q.polar?.45:1),
  tempC,
  windX:mix(last.windX,now.windX,weight),windY:mix(last.windY,now.windY,weight),
  frontStart:day*weatherDay+start,frontEnd:day*weatherDay+start+lengths[slot],
  transitionEnd:day*weatherDay+start+now.transition}
}
/** Same existing endpoints: -2 outdoors dry, +12 full rain per game hour,
 * waterproof shell keeps the existing 35% exposure. No binary switch. */
export function exposureRate(rain:number,shell:boolean){
 const i=clamp(rain,0,1)
 return -2*(1-i)+12*i*(shell?.35:1)
}
export function weatherSampler(){
 let lastRegion='',lastSeed:string|undefined,lastTime=-1,last:WeatherSample|undefined,lastVersion:number|undefined,lastLat:number|undefined,lastTerrain:string|undefined,lastStart:number|undefined
 return (t:number,region:string,seed?:string,profile?:GeographicClimate,calendarStart?:number)=>{
  const at=weatherSampleTick(t)
  const version=profile?.version,lat=profile?.latitude,terrain=profile?.terrain
  if(!last||lastRegion!==region||lastSeed!==seed||lastTime!==at||lastVersion!==version||lastLat!==lat||lastTerrain!==terrain||lastStart!==calendarStart){
   last=weatherAt(at,region,seed,profile,calendarStart);lastRegion=region;lastSeed=seed;lastTime=at;lastVersion=version;lastLat=lat;lastTerrain=terrain;lastStart=calendarStart
  }
  return last
 }
}
