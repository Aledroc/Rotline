import {quickIdentity,type QuickAction,type QuickOption,type QuickView,type QuickIcon} from './quick-actions.ts'
import type {InventoryView} from '../inventory/model.ts'
const xmlns='http://www.w3.org/2000/svg'
const svg=<K extends keyof SVGElementTagNameMap>(tag:K)=>document.createElementNS(xmlns,tag)
const node=<K extends keyof HTMLElementTagNameMap>(tag:K,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e}
const icons:Record<QuickIcon,string>={
 wheel:'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18m0 5a4 4 0 1 0 0 8a4 4 0 0 0 0-8m0 0V4m0 16v-4M4 12h4m8 0h4',
 seat:'M7 4h4l2 7 6 2v6H8l-3-5V7 M9 19v2M18 19v2M14 11h5',
 exit:'M5 3h8v18H5zM14 12h8m-4-4 4 4-4 4M10 12h1',
 hood:'M4 17h16l-2-7H6zm2-7 3-4 2 2 7-4 2 3M3 17v3h3v-3m12 0v3h3v-3M6 14h3m6 0h3',
 can:'M4 9 7 5h4V3h6l3 4v14H4zM10 5l1 4h5V7m-7 5 7 6m0-6-7 6',
 pump:'M5 21h12M7 21V4h9v17M9 6h5v6H9zm7 5h2l2 3v4a2 2 0 0 0 2 0v-8l-3-4',
 cargo:'M4 7h16l2 5v8H2v-8zM2 12h20M9 12h6v4H9zm-5-5 3-4h10l3 4',
 water:'M9 3h6v4l3 4v9c0 1-1 2-2 2H8c-1 0-2-1-2-2v-9l3-4zm-3 12h12M9 4h6',
 food:'M3 12h18c0 5-4 9-9 9s-9-4-9-9ZM7 9c-3-3 2-3 0-7m5 7c-3-3 2-3 0-7m5 7c-3-3 2-3 0-7',
 light:'M6 4h7l5 6v4l-5 6H6zm7 0v16m5-10h4m-4-5 3-2m-3 16 3 2',
 glass:'M3 19V9l4-5h12l2 15zM7 15l7-7m-2 7 3-3M4 20h17',
 lock:'M6 10V7a6 6 0 0 1 12 0v3M4 10h16v11H4zM12 14v4'
}
function symbol(icon:QuickIcon){const s=svg('svg'),p=svg('path');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');p.setAttribute('d',icons[icon]);s.append(p);return s}
const polar=(r:number,a:number)=>[240+r*Math.cos(a),240+r*Math.sin(a)]
export function wheelSegment(index:number,count:number){
 const spread=2*Math.PI/count,a=-Math.PI/2+index*spread,start=a-spread/2+.022,end=a+spread/2-.022
 const o=polar(218,start),q=polar(218,end),r=polar(91,end),s=polar(91,start)
 return {d:'M'+o+'A218 218 0 0 1 '+q+'L'+r+'A91 91 0 0 0 '+s+'Z',x:polar(153,a)[0]/4.8,y:polar(153,a)[1]/4.8}
}
/** The menu owns a temporary existing inventory subscription; all activation
 * callbacks are exact validated requests, never click-to-drink by opening V.
 * Only one DOM update per changed displayed state, not per render frame. */
export function vehicleWheel(read:(snapshot:InventoryView|undefined)=>QuickView|undefined,subscribe:(open:boolean)=>void,perform:(action:QuickAction)=>void,toggleCode=()=> 'KeyV',toggleLabel=()=> 'V',hint=(s:string)=>s){
 const overlay=node('div','quick-wheel-overlay');overlay.id='quickWheel';overlay.hidden=true;overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Быстрые действия')
 const shell=node('div','quick-wheel-shell'),rim=node('div','quick-wheel-title'),wheel=node('div','quick-wheel'),disk=svg('svg')
 disk.setAttribute('viewBox','0 0 480 480');disk.setAttribute('aria-hidden','true')
 const center=node('div','quick-wheel-center'),heading=node('strong'),desc=node('span'),explain=node('span','quick-wheel-reason')
 explain.setAttribute('aria-live','polite');center.append(heading,desc,explain)
 const items=node('div','quick-wheel-items')
 const footer=node('div','quick-wheel-footer'),closeButton=node('button','quick-wheel-close','V / Esc · Закрыть');closeButton.type='button'
 footer.append(node('span','','← → · выбрать / Enter'),closeButton)
 wheel.append(disk,items,center);shell.append(rim,wheel,footer);overlay.append(shell);document.body.append(overlay)
 let snapshot:InventoryView|undefined,model:QuickView|undefined,sig='',selected=0,previous:HTMLElement|undefined
 const buttons:HTMLButtonElement[]=[],arcs:SVGPathElement[]=[]
 const shown=()=>!overlay.hidden
 function select(index:number,focus=false){
  if(!model?.options.length)return
  selected=(index+model.options.length)%model.options.length
  const opt=model.options[selected]
  for(let i=0;i<buttons.length;i++){buttons[i].classList.toggle('active',i===selected);buttons[i].tabIndex=i===selected?0:-1;buttons[i].setAttribute('aria-current',String(i===selected));arcs[i].classList.toggle('active',i===selected)}
  heading.textContent=hint(opt.label)
  desc.textContent=hint(opt.detail||model.subtitle)
  explain.textContent=hint(opt.reason??(opt.action?'Нажмите Enter или ЛКМ':'Недоступно'))
  explain.classList.toggle('blocked',!!opt.reason)
  if(focus)buttons[selected]?.focus({preventScroll:true})
 }
 function close(){
  if(!shown())return
  overlay.hidden=true;snapshot=undefined;model=undefined;sig='';subscribe(false)
  if(previous?.isConnected)previous.focus({preventScroll:true})
  previous=undefined
 }
 function update(focus=false){
  if(!shown())return
  const next=read(snapshot);if(!next||!next.options.length){close();return}
  const selectedId=model?.options[selected]?.id,stamp=JSON.stringify([next.title,next.subtitle,next.options.map(o=>[o.label,o.detail,o.icon,quickIdentity(o)])])
  if(stamp===sig)return
  const hadFocus=items.contains(document.activeElement)
  model=next;sig=stamp;rim.textContent=next.title+'   /   '+next.subtitle
  disk.replaceChildren();items.replaceChildren();buttons.length=arcs.length=0
  for(const [i,opt] of next.options.entries()){
   const {d,x,y}=wheelSegment(i,next.options.length),arc=svg('path')
   arc.setAttribute('d',d);arc.classList.add('quick-wheel-arc');arc.classList.toggle('blocked',!!opt.reason||!opt.action)
   arc.addEventListener('pointermove',()=>select(i));arc.addEventListener('click',()=>activate(opt));disk.append(arc);arcs.push(arc)
   const b=node('button','quick-wheel-option');b.type='button';b.dataset.quick=opt.id;b.style.left=x+'%';b.style.top=y+'%'
   b.setAttribute('aria-disabled',String(!!opt.reason||!opt.action));b.setAttribute('aria-label',hint(opt.label+(opt.reason?' · '+opt.reason:'')))
   b.append(symbol(opt.icon),node('span','',hint(opt.label)));b.onpointermove=()=>select(i);b.onfocus=()=>select(i);b.onclick=()=>activate(opt)
   items.append(b);buttons.push(b)
  }
  const found=selectedId?next.options.findIndex(o=>o.id===selectedId):-1
  select(found>=0?found:Math.max(0,next.options.findIndex(o=>!!o.action&&!o.reason)),focus||hadFocus)
 }
 function activate(opt:QuickOption){
  if(!shown())return
  const latest=read(snapshot)?.options.find(o=>o.id===opt.id)
  if(!latest||quickIdentity(latest)!==quickIdentity(opt)){update(true);explain.textContent='Состояние изменилось · выберите снова';explain.classList.add('blocked');return}
  if(opt.reason||!opt.action){explain.textContent=hint(opt.reason??'Действие недоступно');explain.classList.add('blocked');return}
  const action=opt.action
  // Pure local navigation retains the actual private inventory subscription.
  // Only gameplay actions close the wheel and issue their normal request.
  if(action.kind==='road-service-page'){perform(action);update(true);return}
  close();perform(action)
 }
 closeButton.onclick=close
 overlay.addEventListener('pointerdown',e=>{if(e.target===overlay){e.preventDefault();close()}})
 function open(){
  if(shown())return false
  previous=document.activeElement instanceof HTMLElement?document.activeElement:undefined
  snapshot=undefined;model=undefined;sig='';closeButton.textContent=toggleLabel()+' / Esc · Закрыть';overlay.hidden=false
  update(true)
  if(!shown())return false
  subscribe(true)
  return true
 }
 function key(e:KeyboardEvent){
  if(!shown())return false
  if(e.code==='Escape'||e.code===toggleCode()&&!e.ctrlKey&&!e.altKey&&!e.metaKey){if(!e.repeat)close();return true}
  if(e.code==='Home'||e.code==='End'){select(e.code==='Home'?0:(model?.options.length??1)-1,true);return true}
  if(e.code==='Tab'||e.code==='ArrowRight'||e.code==='ArrowDown'||e.code==='ArrowLeft'||e.code==='ArrowUp'){
   select(selected+(['ArrowLeft','ArrowUp'].includes(e.code)||e.code==='Tab'&&e.shiftKey?-1:1),true);return true
  }
  if(!e.repeat&&(e.code==='Enter'||e.code==='Space')){
   if(document.activeElement===closeButton)close()
   else if(model?.options[selected])activate(model.options[selected])
   return true
  }
  // Block gameplay keys and repeats for this modal.
  return true
 }
 return {shown,open,close,key,update,receive:(v:InventoryView)=>{if(shown()){snapshot=v;update()}},owns:(target:EventTarget|null)=>target instanceof Node&&overlay.contains(target)}
}
