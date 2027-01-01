import type {Mob,World} from '../sim.ts'
import {emit} from '../sound/events.ts'
import {stream} from '../worldgen/spatial.ts'
import {identifyMob} from '../characters/defence.ts'

export type Form='ordinary'|'fresh'|'limping'|'heavy'|'crawling'|'caller'
export function chooseForm(seed:string,id:string):Form{
 const r=stream(seed,'infected-form',id)()
 return r<.56?'ordinary':r<.70?'fresh':r<.82?'limping':r<.90?'heavy':r<.96?'crawling':'caller'
}
/** Rush has a three-second active window and a five-second recovery. */
export function pace(w:World,m:Mob,chasing:boolean){
 switch(m.form){
  case 'fresh':
   if(chasing&&w.t>=(m.rushReady??0)){
    m.rushUntil=w.t+60;m.rushReady=w.t+160
   }
   return w.t<(m.rushUntil??0)?2.7:1.35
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
