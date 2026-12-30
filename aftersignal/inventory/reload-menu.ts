import type {ReloadSource} from './reload-sources.ts'
/** A short tap reloads normally; holding R requests a private server-side source list. */
export function reloadMenu(node:HTMLElement,request:()=>void,submit:(v:ReloadSource)=>void){
 let timer:number|undefined,used=false,waiting=false,options:ReloadSource[]=[],selected=0
 const stop=()=>{clearTimeout(timer);timer=undefined}
 const close=()=>{stop();waiting=false;node.hidden=true;node.replaceChildren();options=[]}
 function focus(n:number){
  if(!options.length)return
  selected=(n+options.length)%options.length
  node.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('active',i===selected))
  node.querySelectorAll('button')[selected]?.scrollIntoView?.({block:'nearest'})
 }
 function choose(n:number){const v=options[n];if(v){close();submit(v)}}
 return {
  close,visible:()=>!node.hidden,
  begin(show:()=>void){stop();used=false;timer=window.setTimeout(()=>{used=true;waiting=true;show();node.hidden=false;node.textContent='Загружаем подходящие источники…';request()},310)},
  release(){const tap=timer!==undefined&&!used;stop();return tap},
  receive(rows:ReloadSource[]){
   if(!waiting||node.hidden)return
   options=rows;selected=0;node.replaceChildren()
   const title=document.createElement('header');title.textContent='Источник перезарядки'
   const hint=document.createElement('p');hint.textContent=rows.length?'↑ ↓ выбор · Enter подтвердить · Esc закрыть':'Подходящих доступных предметов нет · Esc закрыть'
   node.append(title,hint)
   rows.forEach((v,i)=>{const b=document.createElement('button');b.type='button';b.textContent=v.label;b.onclick=()=>choose(i);b.onmouseenter=()=>focus(i);node.append(b)})
   focus(0)
  },
  input(code:string){
   if(node.hidden)return false
   if(code==='ArrowUp')focus(selected-1)
   else if(code==='ArrowDown')focus(selected+1)
   else if(code==='Enter'||code==='Space')choose(selected)
   else if(code==='Escape'||code==='KeyR')close()
   return true
  }
 }
}
