import type {World} from '../sim.ts'
import {roomOptions,exactIntentOf,type Intent,type Option} from './actions.ts'
import {TapHold,choiceKey,chooseAt,emptySelection,exactChoice,reconcileSelection,selectedIndex,type PrimaryTicket,type Preferred} from './context.ts'

export function roomMenu(node:HTMLElement,submit:(command:Intent)=>void,keyHint=(s:string)=>s){
 let items:Option[]=[],selection=emptySelection(),last='',preferred:Preferred|undefined
 let returnFocus:HTMLElement|undefined,menu:HTMLElement|undefined,feedback:HTMLElement|undefined
 const gesture=new TapHold<PrimaryTicket|undefined>({
  schedule:(fn,delay)=>window.setTimeout(fn,delay),
  cancel:handle=>window.clearTimeout(handle as number)
 })
 function close(){
  gesture.cancel()
  const owned=node.contains(document.activeElement)
  node.hidden=true;node.replaceChildren();items=[];last='';selection=emptySelection()
  menu=undefined;feedback=undefined;preferred=undefined
  const restore=returnFocus
  returnFocus=undefined
  if(owned&&restore)window.requestAnimationFrame(()=>{
   if(restore.isConnected&&!restore.closest('[hidden]'))restore.focus({preventScroll:true})
  })
 }
 function paintSelection(moveFocus=false,scroll=false){
  const i=selectedIndex(selection,items),buttons=node.querySelectorAll<HTMLButtonElement>('button[data-choice]')
  buttons.forEach((button,j)=>{
   button.classList.toggle('active',j===i)
   button.tabIndex=j===i?0:-1
  })
  if(feedback)feedback.textContent=selection.stale?'Объект изменился · выберите действие заново.':''
  if(moveFocus){
   const target=buttons[i]??menu
   target?.focus({preventScroll:true})
   if(scroll&&buttons[i])buttons[i].scrollIntoView?.({block:'nearest'})
  }
 }
 function focus(index:number){
  selection=chooseAt(items,index)
  paintSelection(true,true)
 }
 function pick(key=selection.key){
  // The key comes from the actual row, not its position in a rebuilt list.
  const option=exactChoice(items,key)
  if(!option){
   if(feedback&&!selection.stale)feedback.textContent=keyHint(items.find(v=>choiceKey(v)===key)?.reason??'Выберите доступное действие.')
   return
  }
  const intent=exactIntentOf(option)
  close()
  submit(intent)
 }
 function update(w:World,id:string,options?:Option[],allowed=true){
  if(node.hidden)return
  const p=w.players[id]
  if(!allowed||!p?.online||p.hp<=0||p.job||p.packing||p.vital.job||p.vital.drag||p.vital.down||p.vital.deceased||p.wake){
   close();return
  }
  const actions=options??roomOptions(w,id)
  const value=JSON.stringify(actions.map(choiceKey))
  // Even when the UI text is unchanged, refresh authoritative intent objects.
  items=actions
  if(value===last&&node.firstChild)return
  const initial=!selection.initialized,owned=node.contains(document.activeElement),scroll=node.scrollTop
  selection=reconcileSelection(selection,items,preferred)
  last=value
  node.replaceChildren()
  const header=document.createElement('header')
  header.textContent='Действия рядом'
  const hint=document.createElement('p')
  hint.textContent=items.length?'↑ ↓ · выбор / Enter · действие / Esc · закрыть':'В пределах 1,4 м нет доступных объектов. Esc — закрыть.'
  feedback=document.createElement('p')
  feedback.className='context-feedback'
  feedback.setAttribute('role','status')
  feedback.setAttribute('aria-live','polite')
  menu=document.createElement('div')
  menu.className='context-list'
  menu.setAttribute('role','menu')
  menu.setAttribute('aria-label','Действия рядом')
  menu.tabIndex=-1
  node.append(header,hint,feedback,menu)
  items.forEach((a,i)=>{
   const key=choiceKey(a),button=document.createElement('button')
   button.type='button';button.dataset.choice=key
   button.setAttribute('role','menuitem')
   button.setAttribute('aria-disabled',String(!!a.reason))
   button.textContent=keyHint(a.label)+(a.label.includes(a.object)||a.object==='Дверь'?'':' · '+a.object)
   const details=document.createElement('span')
   const time=a.seconds?String(a.seconds).replace('.',',')+' с':'сразу'
   const hands=a.hands===0?'без рук':a.hands===1?'1 рука':'2 руки'
   details.textContent=[time,hands,a.noise?'шум '+a.noise+' м':'тихо',a.tool].filter(Boolean).join(' · ')
   button.append(details)
   if(a.reason){
    const reason=document.createElement('small');reason.textContent=keyHint(a.reason);button.append(reason)
   }
   button.onclick=()=>{
    // Clicking an updated row is a NEW explicit choice; a stale detached
    // button must not activate a replacement row.
    const index=items.findIndex(v=>choiceKey(v)===key)
    if(index<0)return
    focus(index);pick(key)
   }
   // Mouse movement is explicit; merely recreating a list under a stationary
   // pointer must not silently reselect the item after a revision conflict.
   button.onpointermove=()=>{
    const index=items.findIndex(v=>choiceKey(v)===key)
    if(index>=0&&selectedIndex(selection,items)!==index)focus(index)
   }
   menu!.append(button)
  })
  node.scrollTop=scroll
  paintSelection(initial||owned,initial)
 }
 function open(show:()=>void,ticket?:PrimaryTicket){
  gesture.cancel();items=[];last='';selection=emptySelection()
  preferred=ticket?.intent?{intent:ticket.intent,key:ticket.context}:undefined
  const active=document.activeElement
  returnFocus=active instanceof HTMLElement?active:undefined
  node.hidden=false
  show()
 }
 return {
  close,update,open,
  begin(ticket:PrimaryTicket|undefined,show:()=>void){gesture.begin(ticket,()=>open(show,ticket))},
  release:()=>gesture.release(),
  cancelPending:()=>gesture.cancel(),
  pending:()=>gesture.pendingTap(),
  visible:()=>!node.hidden,
  input(code:string,shift=false){
   if(node.hidden)return false
   const index=selectedIndex(selection,items)
   if(code==='ArrowUp'||code==='Tab'&&shift)focus(index<0?-1:index-1)
   else if(code==='ArrowDown'||code==='Tab')focus(index+1)
   else if(code==='Home')focus(0)
   else if(code==='End')focus(items.length-1)
   else if(code==='Enter'||code==='Space')pick()
   else if(code==='Escape'||code==='KeyE')close()
   return true
  }
 }
}

