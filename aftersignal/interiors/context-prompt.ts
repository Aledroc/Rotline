import type {PrimaryTicket} from './context.ts'

/** One small existing HUD region. Keep actual buttons mounted while a
 * prompt updates so keyboard/pointer focus is not lost every snapshot. */
export function contextPrompt(node:HTMLElement,submit:(ticket:PrimaryTicket)=>void,open:()=>void,cancel:()=>void,keyLabel=()=> 'E',hint=(s:string)=>s){
 let value:PrimaryTicket|undefined,quickAction:(()=>void)|undefined,mode=''
 const primary=document.createElement('button'),more=document.createElement('button'),stop=document.createElement('button'),quick=document.createElement('button')
 for(const button of [primary,more,stop,quick])button.type='button'
 primary.className='context-primary';more.className='context-more';stop.className='context-stop';quick.className='context-primary context-quick';quick.setAttribute('aria-haspopup','menu');quick.setAttribute('aria-controls','quickWheel');quick.onclick=()=>quickAction?.()
 more.setAttribute('aria-haspopup','menu');more.setAttribute('aria-controls','actions')
 more.setAttribute('aria-label','Выбрать действие рядом без удержания '+keyLabel())
 primary.onclick=()=>{if(value&&!value.reason)submit(value)}
 more.onclick=open
 stop.textContent='Esc · Прервать';stop.onclick=cancel
 const row=document.createElement('div'),detail=document.createElement('small'),message=document.createElement('span')
 row.className='context-buttons';detail.className='context-detail';message.className='context-message'
 detail.setAttribute('aria-live','polite')
 row.append(primary,more)
 const text=(element:HTMLElement,s:string)=>{if(element.textContent!==s)element.textContent=s}
 function setMode(next:string,children:HTMLElement[]){
  if(mode!==next||!node.firstChild&&children.length){node.replaceChildren(...children);mode=next}
 }
 function clear(){
  value=undefined;quickAction=undefined;mode='';node.classList.remove('busy','context-blocked')
  node.style.removeProperty('--done')
  if(node.firstChild)node.replaceChildren()
 }
 return {
  clear,
  owns(target:EventTarget|null){return target instanceof Node&&node.contains(target)},
  context(ticket:PrimaryTicket|undefined,count:number,menuOpen:boolean){
   if(menuOpen||!ticket&&!count){clear();return}
   value=ticket;quickAction=undefined
   node.classList.remove('busy');node.classList.toggle('context-blocked',!!ticket?.reason)
   node.style.removeProperty('--done')
   setMode('context',[row,detail])
   primary.hidden=!ticket
   more.hidden=!count
   primary.disabled=!!ticket?.reason
   primary.setAttribute('aria-disabled',String(!!ticket?.reason))
   more.setAttribute('aria-label','Выбрать действие рядом без удержания '+keyLabel())
   text(primary,ticket?keyLabel()+' · '+hint(ticket.detail??ticket.label):'')
   text(more,count>0?(ticket?'Список ('+count+')':'Действия рядом ('+count+')')+' · '+keyLabel()+' удержать':'')
   const info=ticket?.reason??(ticket?.seconds!==undefined?
    [ticket.seconds?String(ticket.seconds).replace('.',',')+' с':'сразу',ticket.noise?'шум '+ticket.noise+' м':'тихо',
     ticket.hands===2?'2 руки':ticket.hands===1?'1 рука':'без рук'].filter(Boolean).join(' · '):'')
   text(detail,hint(info))
   detail.hidden=!info
  },
  shortcut(label:string,openMenu:()=>void){
   value=undefined;quickAction=openMenu
   node.classList.remove('busy','context-blocked');node.style.removeProperty('--done')
   setMode('quick',[quick]);text(quick,hint(label));quick.setAttribute('aria-label',hint(label))
  },
  message(textValue:string){
   value=undefined;quickAction=undefined
   if(!textValue){clear();return}
   node.classList.remove('busy','context-blocked');node.style.removeProperty('--done')
   setMode('message',[message]);text(message,hint(textValue))
  },
  busy(label:string,remaining:number,progress:number){
   value=undefined;quickAction=undefined
   node.classList.add('busy');node.classList.remove('context-blocked')
   node.style.setProperty('--done',Math.max(0,Math.min(100,progress*100))+'%')
   setMode('busy',[message,stop])
   text(message,label+' · '+Math.max(0,remaining).toFixed(1).replace('.',',')+' с')
  }
 }
}
