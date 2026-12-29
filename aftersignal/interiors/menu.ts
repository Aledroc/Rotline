import type {World} from '../sim.ts'
import {roomOptions,intentOf,type Intent,type Option} from './actions.ts'

export function roomMenu(node:HTMLElement,submit:(command:Intent)=>void){
 let keys:Option[]=[],selected=0,last=''
 let alarm:number|undefined
 let used=false
 const stop=()=>{clearTimeout(alarm);alarm=undefined}
 const close=()=>{stop();node.hidden=true;node.replaceChildren();keys=[];last=''}
 function pick(index:number){
  const option=keys[index]
  if(!option||option.reason)return
  close()
  submit(intentOf(option))
 }
 function focus(index:number){
  if(!keys.length)return
  selected=(index+keys.length)%keys.length
  const buttons=node.querySelectorAll('button')
  buttons.forEach((v,i)=>v.classList.toggle('active',i===selected))
  buttons[selected]?.scrollIntoView?.({block:'nearest'})
 }
 function update(w:World,id:string){
  if(node.hidden)return
  if(!w.players[id]?.online||w.players[id].job){close();return}
  const actions=roomOptions(w,id)
  const value=actions.map(o=>[o.subject,o.op,o.rev,o.label,o.reason].join('|')).join('\n')
  if(value===last&&node.firstChild)return
  last=value
  node.replaceChildren()
  const header=document.createElement('header')
  header.textContent='Действия рядом'
  const hint=document.createElement('p')
  hint.textContent=actions.length?'↑ ↓  Выбор   ·   Enter  Действие   ·   Esc  Закрыть':'В пределах 1,4 м нет доступных объектов. Esc — закрыть.'
  node.append(header,hint)
  keys=actions
  actions.forEach((a,i)=>{
   const button=document.createElement('button')
   button.type='button'
   button.setAttribute('aria-disabled',String(!!a.reason))
   button.textContent=a.label+(a.label.includes(a.object)||a.object==='Дверь'?'':' · '+a.object)
   const details=document.createElement('span')
   const time=a.seconds?String(a.seconds).replace('.',',')+' с':'сразу'
   const hands=a.hands===0?'без рук':a.hands===1?'1 рука':'2 руки'
   details.textContent=[time,hands,a.noise?'шум '+a.noise:'тихо',a.tool].filter(Boolean).join(' · ')
   button.append(details)
   if(a.reason){
    const reason=document.createElement('small');reason.textContent=a.reason;button.append(reason)
   }
   button.onclick=()=>pick(i)
   button.onmouseenter=()=>focus(i)
   node.append(button)
  })
  focus(selected)
 }
 return {
  close,update,
  begin(show:()=>void){
   stop();used=false
   alarm=window.setTimeout(()=>{used=true;selected=0;show();node.hidden=false},310)
  },
  release(){
   const tap=alarm!==undefined&&!used
   stop();return tap
  },
  visible:()=>!node.hidden,
  input(code:string){
   if(node.hidden)return false
   if(code==='ArrowUp')focus(selected-1)
   else if(code==='ArrowDown')focus(selected+1)
   else if(code==='Enter'||code==='Space')pick(selected)
   else if(code==='Escape'||code==='KeyE')close()
   return true
  }
 }
}
