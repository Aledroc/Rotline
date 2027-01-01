/** Deterministic geographical solar model from the saved scenario date and
 * authoritative game-local solar clock. No system time, weather query or
 * remote ephemeris. NOAA fractional-year declination (non-leap model),
 * standard 90.833° sunrise zenith; actual north = +Y, east = +X. */
export const scenarioCalendarStart=172 // 21 June, explicitly fixed scenario date
const dayMinutes=1440,ticksPerMinute=50,initialMinutes=1100,yearDays=365,rad=Math.PI/180
const monthDays=[31,28,31,30,31,30,31,31,30,31,30,31] as const
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v))
export const validCalendarStart=(v:unknown):v is number=>typeof v==='number'&&Number.isInteger(v)&&v>=1&&v<=yearDays
export function calendarAt(tick:number,startDay:number){
 const elapsed=initialMinutes+Math.floor(Math.max(0,tick)/ticksPerMinute),dayOffset=Math.floor(elapsed/dayMinutes),minute=elapsed%dayMinutes
 const dayOfYear=((startDay-1+dayOffset)%yearDays)+1
 let month=0,date=dayOfYear
 while(date>monthDays[month]){date-=monthDays[month];month++}
 return {dayOfYear,minute,dayOffset,date:String(date).padStart(2,'0')+'.'+String(month+1).padStart(2,'0')}
}
export type SolarSample=ReturnType<typeof solarAt>
export function solarAt(tick:number,latitude:number,startDay:number){
 const calendar=calendarAt(tick,startDay),phi=clamp(latitude,-90,90)*rad,gamma=2*Math.PI/yearDays*(calendar.dayOfYear-1)
 const decl=.006918-.399912*Math.cos(gamma)+.070257*Math.sin(gamma)-.006758*Math.cos(2*gamma)+.000907*Math.sin(2*gamma)-.002697*Math.cos(3*gamma)+.00148*Math.sin(3*gamma)
 const hour=(calendar.minute/4-180)*rad,sinPhi=Math.sin(phi),cosPhi=Math.cos(phi),sinDec=Math.sin(decl),cosDec=Math.cos(decl)
 const sinAltitude=clamp(sinPhi*sinDec+cosPhi*cosDec*Math.cos(hour),-1,1),altitude=Math.asin(sinAltitude)/rad
 const east=-cosDec*Math.sin(hour),north=cosPhi*sinDec-sinPhi*cosDec*Math.cos(hour),horizontal=Math.hypot(east,north)
 const threshold=Math.cos(90.833*rad),dailyCentre=sinPhi*sinDec,dailyAmplitude=cosPhi*cosDec
 const state: 'polar-day'|'polar-night'|'normal'=dailyCentre-dailyAmplitude>=threshold?'polar-day':dailyCentre+dailyAmplitude<threshold?'polar-night':'normal'
 // No imaginary arccos or invented sunrise in polar states. Exact pole
 // is handled by daily range above instead of division by nearly zero.
 const arc=state==='normal'?Math.acos(clamp((threshold-dailyCentre)/Math.max(1e-12,dailyAmplitude),-1,1))/rad:undefined
 const sunrise=arc===undefined?undefined:720-arc*4,sunset=arc===undefined?undefined:720+arc*4
 return {...calendar,altitude,sinAltitude,daylight:sinAltitude>=threshold,state,sunrise,sunset,
  shadowX:horizontal>1e-8?-east/horizontal:0,shadowY:horizontal>1e-8?-north/horizontal:0,
  key:latitude+'/'+calendar.dayOfYear+'/'+calendar.minute}
}
/** Each renderer/world retains just one sample. Identical current game
 * minute/date/location returns the same object; no per-body trig or packets. */
export function solarSampler(){
 let minute=-1,lat=NaN,start=NaN,last:SolarSample|undefined
 return (tick:number,latitude?:number,calendar?:number)=>{
  if(latitude===undefined||!Number.isFinite(latitude)||!validCalendarStart(calendar))return
  const now=Math.floor(Math.max(0,tick)/ticksPerMinute)
  if(!last||minute!==now||lat!==latitude||start!==calendar){minute=now;lat=latitude;start=calendar;last=solarAt(tick,latitude,calendar)}
  return last
 }
}
