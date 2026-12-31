import {get} from '../characters/ui.ts'
import {ambienceStorage,parseAmbience,type AmbiencePrefs} from './ambient-model.ts'
export function ambienceMenu(change:(prefs:AmbiencePrefs)=>void){
 let saved:string|null=null
 try{saved=localStorage.getItem(ambienceStorage)}catch{}
 let prefs=parseAmbience(saved)
 const dialog=get<HTMLDialogElement>('ambienceWindow'),range=get<HTMLInputElement>('ambienceVolume'),mute=get<HTMLInputElement>('ambienceMute'),label=get('ambienceValue')
 function display(){
  range.value=String(prefs.volume);mute.checked=prefs.muted
  label.textContent=prefs.volume+'%'+(prefs.muted||!prefs.volume?' · выкл.':'')
  get('ambienceStart').textContent='Звук окружения · '+(prefs.muted||!prefs.volume?'выкл.':prefs.volume+'%')
 }
 function commit(){
  prefs={volume:Number(range.value),muted:mute.checked}
  try{localStorage.setItem(ambienceStorage,JSON.stringify(prefs))}catch{}
  display();change({...prefs})
 }
 range.oninput=commit;mute.onchange=commit
 const close=()=>{if(dialog.open)dialog.close()}
 get('ambienceClose').onclick=close
 dialog.oncancel=e=>{e.preventDefault();close()}
 display()
 return {prefs:()=>({...prefs}),shown:()=>dialog.open,open:()=>{if(!dialog.open){display();dialog.showModal()}},close}
}
