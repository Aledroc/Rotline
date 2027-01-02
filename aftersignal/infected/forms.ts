import type {Mob,World} from '../sim.ts'
import {emit} from '../sound/events.ts'
import {stream} from '../worldgen/spatial.ts'
import {identifyMob} from '../characters/defence.ts'

export type Form='ordinary'|'fresh'|'limping'|'heavy'|'crawling'|'caller'
export function chooseForm(seed:string,id:string):Form{
 const r=stream(seed,'infected-form',id)()
 return r<.56?'ordinary':r<.70?'fresh':r<.82?'limping':r<.90?'heavy':r<.96?'crawling':'caller'
}
/** Pending fresh warning is a real contiguous chase, not an old memory.
 * A mob decision pass takes the previous receipt before any early return;
 * only a subsequent actual eligible movement can publish a new receipt. */
export function cancelRushWindup(m:Mob){
 if(m.rushWindupUntil!==undefined)delete m.rushWindupUntil
 if(m.rushWindupTick!==undefined)delete m.rushWindupTick
}
export function takeRushWindup(w:World,m:Mob):number|undefined{
 const until=m.rushWindupUntil,seen=m.rushWindupTick;cancelRushWindup(m)
 return m.form==='fresh'&&typeof until==='number'&&Number.isSafeInteger(until)&&until>=w.t&&until<=w.t+10&&(seen===w.t-1||seen===w.t)?until:undefined
}
/** The actual native movement kernel determines whether a warning survived.
 * Cancel a blocked tell or the first attempted new burst only, never an old
 * saved/active rush. Restoring the old optional timers is exact. */
export function finishRushMotion(w:World,m:Mob,moved:number,oldRush?:{until?:number,ready?:number}){
 if(moved>.001)return
 if(m.rushWindupUntil!==undefined)cancelRushWindup(m)
 if(oldRush&&m.rushUntil===w.t+60&&m.rushReady===w.t+160){
  if(oldRush.until===undefined)delete m.rushUntil;else m.rushUntil=oldRush.until
  if(oldRush.ready===undefined)delete m.rushReady;else m.rushReady=oldRush.ready
 }
}
/** Ten eligible movement ticks at normal pace before the original
 * three-second rush, followed by its unchanged five-second recovery. */
export function pace(w:World,m:Mob,chasing:boolean,priorWindup?:number){
 switch(m.form){
  case 'fresh':{
   const previous=priorWindup??takeRushWindup(w,m)
   // A saved/legacy already-active rush retains its actual end and speed
   // even when sight is subsequently lost; only a pending tell cancels.
   if(w.t<(m.rushUntil??0))return 2.7
   if(chasing&&m.hp>0&&w.t>=(m.rushReady??0)){
    const until=previous??w.t+10
    if(w.t>=until){m.rushUntil=w.t+60;m.rushReady=w.t+160;return 2.7}
    m.rushWindupUntil=until;m.rushWindupTick=w.t
   }
   return 1.35
  }
  case 'limping':return .85
  case 'heavy':return 1.05
  case 'crawling':return .65
  case 'caller':return 1.2
  default:return m.form?1.35:2
 }
}
/** The inhale is audible and visible one second before the call. */
export function call(w:World,m:Mob,detected:boolean){
 if(m.form!=='caller')return
 if(m.callAt&&w.t>=m.callAt){
  emit(w,{x:m.x,y:m.y,level:m.level,track:m.track,t:w.t,type:'call',radius:45,emitter:identifyMob(w,m)})
  delete m.callAt
 }
 if(detected&&!m.callAt&&w.t>=(m.callReady??0)){
  m.callAt=w.t+20;m.callReady=w.t+360
  emit(w,{x:m.x,y:m.y,level:m.level,track:m.track,t:w.t,type:'breath',radius:8,emitter:identifyMob(w,m)})
 }
}
