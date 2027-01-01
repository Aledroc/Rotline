import {defaultRules,modes,spreadModes,spreadRules,parseRules,type Rules} from './model.ts'
import {get,tag} from '../characters/ui.ts'

const info={
 first:'Учебный режим. В одиночной игре один раз можно вызвать соседей в долг.',
 common:'Обычная взаимопомощь. Повторное падение до отдыха сокращает время спасения до 30 секунд.',
 silence:'Один шанс стабилизации до полноценного отдыха. Без дополнительной помощи; подготовьте комплект в рюкзаке.'
}
export function gameRules(place:()=>string){
 const dialog=get<HTMLDialogElement>('rulesWindow')
 const link=get<HTMLButtonElement>('survivalRules')
 const mode=get<HTMLSelectElement>('worldMode'),spread=get<HTMLSelectElement>('infectionMode')
 for(const [select,entries] of [[mode,modes],[spread,spreadModes]] as const)for(const [k,v] of Object.entries(entries)){
  const option=tag('option',v)
  option.value=k;select.append(option)
 }
 const drafts=new Map<string,Rules>()
 let key=place(),request=0,locked=false,state=defaultRules(key),ready=false
 function render(){
  mode.value=state.mode;spread.value=state.spread
  mode.disabled=spread.disabled=locked||!ready
  get('modeHint').textContent=info[state.mode]
  get('infectionHint').textContent=spreadRules[state.spread]
  get('rulesNotice').textContent=!ready?'Проверяем сохранение…':locked?
   'Условия этого мира уже заданы.':'Эти условия сохранятся для всей группы после первого входа.'
  link.textContent='Настройки мира';link.title=ready?modes[state.mode]+' · Заражение: '+spreadModes[state.spread].toLowerCase():'Проверяем настройки мира…'
 }
 async function refresh(){
  key=place()
  const token=++request
  state=drafts.get(key)??defaultRules(key)
  ready=false;render()
  if(!location.protocol){ready=true;render();return true}
  try{
   const res=await fetch('/world-rules?region='+encodeURIComponent(key),{cache:'no-store'})
   if(!res.ok)throw Error('HTTP '+res.status)
   const {exists,rules}=await res.json()
   if(request!==token)return false
   const parsed=parseRules(rules?.mode,rules?.spread)
   if(!parsed)throw Error('Неизвестный режим')
   locked=exists===true
   state=locked?parsed:drafts.get(key)??parsed
   ready=true;render();return true
  }catch(error){
   if(request!==token)return false
   const msg='Не удалось проверить условия. Нажмите, чтобы повторить.'
   link.textContent='Настройки мира';link.title=msg
   get('rulesNotice').textContent=msg
   return false
  }
 }
 mode.onchange=spread.onchange=()=>{
  const edited=parseRules(mode.value,spread.value)
  if(ready&&!locked&&edited){state=edited;drafts.set(key,state)}
  render()
 }
 link.onclick=async()=>{
  if((!ready||key!==place())&&!await refresh())return
  dialog.showModal()
 }
 get('closeRules').onclick=get('acceptRules').onclick=()=>dialog.close()
 get('earth').addEventListener('close',()=>{if(!get('earth').hasAttribute('data-enter'))void refresh()})
 void refresh()
 return {refresh,ready:()=>ready&&key===place(),query:()=>{
  const rule=key===place()?state:defaultRules(place())
  return '&mode='+rule.mode+'&spread='+rule.spread
 }}
}
