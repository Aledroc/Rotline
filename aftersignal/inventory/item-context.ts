import {definition} from './catalog.ts'
import {freshness} from './climate.ts'
import type {InventoryView,Thing,Root} from './model.ts'
/** A local affordance, never an authority override. The existing item
 * command still checks every gameplay prerequisite at the server. */
export type ItemContextToken={id:string,rev:number,parent:string,parentRev:number}
export function itemContextToken(view:InventoryView,id:string):ItemContextToken|undefined{
 const v=view.items.find(x=>x.id===id),from=v&&(view.roots.find(x=>x.id===v.parent)??view.items.find(x=>x.id===v.parent))
 return v&&from?{id:v.id,rev:v.rev,parent:v.parent,parentRev:from.rev}:undefined
}
export function sameItemContext(a:ItemContextToken|undefined,b:ItemContextToken|undefined){
 return !!a&&!!b&&a.id===b.id&&a.rev===b.rev&&a.parent===b.parent&&a.parentRev===b.parentRev
}
export type ContextChoice={id:string,label:string,reason?:string,configure?:boolean,focus?:string,proof?:string}
export const contextChoiceIdentity=(c:ContextChoice)=>JSON.stringify([c.id,c.label,c.reason??'',!!c.configure,c.focus??'',c.proof??''])
/** Only simple single-item operations may run straight from the popup.
 * Explicit count/target/placement/special-resource actions open the full
 * proven inspector instead. The reason text uses only known projection data. */
export function itemUsePolicy(v:Thing,root:Root,view:InventoryView){
 const d=definition(v.definitionId)
 if(!root.owner||!view.personal.includes(root.id)){
  return {configure:!!v.storage?.wall||root.tentYaw!==undefined||root.bedYaw!==undefined,reason:undefined}
 }
 const simple=v.cooked||!!v.ration||['eat','openCan','wear','equip','haul','insulate','light','read'].includes(d.action)||
  !!(v.fluid?.type.startsWith('drink_')&&['drink','fill'].includes(d.action))
 let reason:string|undefined
 if(v.durability<=0)reason='Предмет неисправен'
 else if(view.carry.hands>=2&&root.kind!=='hands'&&!['equip','haul','deliver','cool'].includes(d.action))reason='Освободите руки'
 else if((v.cooked||['eat','openCan','cook','drink'].includes(d.action)||d.action==='fill'&&v.fluid?.type.startsWith('drink_'))&&freshness(v)==='spoiled')reason='Продукт испорчен'
 else if(v.fluid?.type.startsWith('drink_')&&['drink','fill'].includes(d.action)&&v.fluid.quality<80)reason='Техническая вода · нужна очистка'
 else if(!v.cooked&&d.action==='cook'&&!view.craftHeat)reason='Нужен очаг или тёплая кухня'
 else if(d.action==='light'&&d.id!=='utility_05'&&!v.active&&v.charge<=0)reason='Нет заряда'
 return {configure:!simple,reason}
}
const node=<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e}
export function itemContextMenu(host:HTMLElement,activate:(choice:ContextChoice)=>void,onClose:(restore:boolean)=>void){
 const box=node('div','item-context');box.id='itemContext';box.hidden=true;box.setAttribute('role','menu');box.setAttribute('aria-label','Действия с предметом')
 const head=node('div','item-context-head'),list=node('div','item-context-list'),foot=node('div','item-context-foot','↑ ↓ / Enter · Esc')
 box.append(head,list,foot);host.append(box)
 let choices:ContextChoice[]=[],selected=0,previous:HTMLElement|undefined,x=0,y=0
 const shown=()=>!box.hidden
 const buttons:HTMLButtonElement[]=[]
 function clip(){
  if(!shown())return
  const b=box.getBoundingClientRect(),pad=8
  box.style.left=Math.max(pad,Math.min(x,innerWidth-b.width-pad))+'px'
  box.style.top=Math.max(pad,Math.min(y,innerHeight-b.height-pad))+'px'
 }
 function select(index:number,focus=true){
  if(!choices.length)return
  selected=(index+choices.length)%choices.length
  buttons.forEach((b,i)=>{b.tabIndex=i===selected?0:-1;b.setAttribute('aria-current',String(i===selected))})
  if(focus){buttons[selected]?.focus({preventScroll:true});buttons[selected]?.scrollIntoView({block:'nearest'})}
 }
 function draw(rows:ContextChoice[],initial=false){
  const pick=choices[selected]?.id
  choices=rows;list.replaceChildren();buttons.length=0
  for(const [i,row] of rows.entries()){
   const b=node('button','item-context-action');b.type='button';b.dataset.itemAction=row.id;b.setAttribute('role','menuitem')
   b.setAttribute('aria-disabled',String(!!row.reason));b.classList.toggle('blocked',!!row.reason)
   const label=node('span','',row.label);b.append(label)
   if(row.configure)b.append(node('span','item-context-more','›'))
   if(row.reason)b.append(node('small','item-context-reason',row.reason))
   b.onpointermove=()=>select(i,false)
   b.onfocus=()=>select(i,false)
   b.onclick=()=>{if(!row.reason)activate(row)}
   list.append(b);buttons.push(b)
  }
  const found=initial?-1:rows.findIndex(r=>r.id===pick)
  select(found>=0?found:Math.max(0,rows.findIndex(r=>!r.reason)),true);clip()
 }
 function open(anchor:HTMLElement,at:{x:number,y:number},title:HTMLElement,rows:ContextChoice[]){
  if(shown())close(false)
  previous=anchor;x=at.x+3;y=at.y+3;head.replaceChildren(title);box.hidden=false
  draw(rows,true)
 }
 function close(restore=true){
  if(!shown())return
  box.hidden=true;choices=[];buttons.length=0
  if(restore&&previous?.isConnected&&previous.getClientRects().length)previous.focus({preventScroll:true})
  previous=undefined;onClose(restore)
 }
 function key(e:KeyboardEvent){
  if(!shown())return false
  if(e.code==='Escape'){close();return true}
  if(e.code==='Home'||e.code==='End'){select(e.code==='Home'?0:choices.length-1);return true}
  if(e.code==='ArrowDown'||e.code==='ArrowUp'||e.code==='Tab'||e.code==='ArrowLeft'||e.code==='ArrowRight'){
   select(selected+(['ArrowUp','ArrowLeft'].includes(e.code)||e.code==='Tab'&&e.shiftKey?-1:1));return true
  }
  if(!e.repeat&&['Enter','Space'].includes(e.code)){const row=choices[selected];if(row&&!row.reason)activate(row);return true}
  return true
 }
 document.addEventListener('pointerdown',e=>{if(shown()&&e.target instanceof Node&&!box.contains(e.target))close(false)},true)
 window.addEventListener('resize',clip)
 window.addEventListener('blur',()=>close(false))
 document.addEventListener('visibilitychange',()=>{if(document.hidden)close(false)})
 return {shown,open,close,key,draw,owns:(target:EventTarget|null)=>target instanceof Node&&box.contains(target)}
}
