import {solarMaxW,solarCapacityWh} from './solar-panel-state.ts'
import {conditionResource,filterCapacityMl,filterDurationMs,filterReason,filterRemaining,isFilterSupply} from './water-filter-state.ts'
import {cargoUsableVolume,cargoBlockedVolume,mappedPickupCargo} from './cargo-volume.ts'
import {roadKeyLabel} from './road-lock.ts'
import {bedComfort,bedWarmth,isBedBase,isBedAccessory} from './bedding-shape.ts'
import {newId} from '../uuid.ts'
import {clampWindowPosition,layoutKey,parseWindowLayout} from './window-layout.ts'
import {catalog,definition,groups,tickHour,waterTypes} from './catalog.ts'
import {actionName,actionMs} from './verbs.ts'
import {lifeOf,freshness} from './climate.ts'
import {cookedSolid,hotMealReady} from './cooked-heat.ts'
import {compatible} from './ledger.ts'
import {magazineSpec} from './magazine-spec.ts'
import {thermalItem} from '../survival/thermal.ts'
import {recipes,recipeId,recipeStock,recipePreview,targetNames,cartRecipe,cartRepairRecipe,sharedConstructionRecipe,stewBatchId,stewBatchVegetableMl,reheatMealId,type RecipeId} from './recipes.ts'
import {cartId,cartWheel,cartFloor,cartDonor,cartRepairable,cartRestored,cartSpeedFactor} from './cart-service.ts'
import {poweredCartRecipe,workshopWatts} from './workshop-power-state.ts'
import {driedName,driedHours,projectedDryHours} from './preservation.ts'
import {reason} from './reasons.ts'
import {factor} from '../characters/creation.ts'
import {quoteAmount,quoteDeal,basketLimit,type BasketValuation} from './market-price.ts'
import {itemContextMenu,itemContextToken,sameItemContext,itemUsePolicy,contextChoiceIdentity,type ItemContextToken,type ContextChoice} from './item-context.ts'
import type {Request,Receipt,InventoryView,Thing,Root,Operation,Revision,TradeBasketRow} from './model.ts'

const cells=new Map([...catalog.keys()].map((id,i)=>[id,i]))
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T
function node<K extends keyof HTMLElementTagNameMap>(tag:K,text='',classes=''){
 const e=document.createElement(tag)
 e.textContent=text;e.className=classes
 return e
}
function button(text:string,fn:()=>void,classes='full'){
 const e=node('button',text,classes)
 e.type='button';e.onclick=fn
 return e
}
function options(entries:[string,string][],id:string,name:string){
 const e=node('select')
 e.id=id;e.setAttribute('aria-label',name)
 for(const [key,text] of entries){
  const option=node('option',text)
  option.value=key;e.append(option)
 }
 return e
}
const comma=(n:number,precision=1)=>n.toFixed(precision).replace('.',',')
const grams=(n:number)=>n>=1000?comma(n/1000,n%100?2:1)+' кг':Math.round(n)+' г'
const litres=(n:number)=>n>=1000?comma(n/1000)+' л':Math.round(n)+' мл'
const seconds=(ms:number)=>comma(ms/1000,ms%100?2:1)+' с'
const ref=({id,rev}:Revision)=>({id,rev})
function sprite(v:Thing){const icon=spriteId(v.meal==='stew'?'kitchen_06':v.definitionId);if(v.preserved==='dried')icon.classList.add('driedSprite');return icon}
function spriteId(id:string){
 const e=node('i','','sprite'),index=cells.get(id)!
 e.style.backgroundImage='url("/sheets/icon.png")'
 e.style.backgroundPosition=(index%20)/19*100+'% '+Math.floor(index/20)/19*100+'%'
 e.setAttribute('aria-hidden','true')
 return e
}
function name(v:Thing){
 const d=definition(v.definitionId)
 if(v.definitionId==='pocket_02'&&v.keyOwner){const car=roadKeyLabel(v.keyOwner);if(car)return 'Ключ · '+car}
 if(v.ration)return 'Походный набор'
 if(v.meal==='stew')return 'Овощная похлёбка'
 if(v.preserved==='dried')return driedName(v.definitionId)??d.name
 if(v.cooked)return d.name+' · готово'
 if(d.tag==='drink'&&!v.fluid)return 'Пустая бутылка'
 if(d.tag==='drink'&&v.fluid?.type!==d.id)return 'Бутылка · '+definition(v.fluid!.type).name
 return d.name
}
function remaining(v:Thing){
 const life=lifeOf(v)
 return life?Math.max(0,life-(v.fluid?.warm??v.warm)/tickHour):Infinity
}
export function inventoryPanel(send:(packet:object)=>void,toggleCode=()=> 'KeyI',hint=(s:string)=>s,fuelNearby=():{kinds:{petrol?:boolean,diesel?:boolean}}[]=>[],releaseContextInput=()=>{},sectionCodes=():readonly [string,string]=>['KeyQ','KeyX']){
 const el=$('kit'),list=$('kitList'),nearList=$('kitNearbyList'),detail=$('kitDetail'),inspector=$('kitInspector'),loot=$('kitLoot'),feedback=$('kitFeedback'),work=$('kitWork')
 const find=$<HTMLInputElement>('kitSearch'),sort=$<HTMLSelectElement>('kitOrder')
 const buttons=Array.from(el.querySelectorAll<HTMLButtonElement>('[data-rail]'))
 function refreshBindings(){const hotkeys=el.querySelector<HTMLElement>('.hotkeys');if(hotkeys)hotkeys.textContent=hint('Q / X · Раздел　↑ ↓ · Выбор　Enter · Действие')}
 refreshBindings()
 let current:InventoryView|undefined,items=new Map<string,Thing>(),roots=new Map<string,Root>()
 let page=0,focus='',compare='',queue='',pending='',fingerprint='',sequence=0,confirm='',lastHealth=0
 let solarSelection:{panel:string,block:string}|undefined
 let filterSelection:{item:string,target:string}|undefined
 let tradeSelection:{id:string,value:string}|undefined
 const basket=new Map<string,{count:number,buy:boolean,label:string}>()
 const basketButton=$<HTMLButtonElement>('kitBasket')
 let basketMode=false,basketPending=''
 function basketShortcut(){
  const market=current?.roots.some(r=>r.kind==='market')
  basketButton.hidden=!market
  if(!market){basket.clear();basketMode=false;if(confirm.startsWith('basket/'))confirm='';return}
  const directions=new Set([...basket.values()].map(row=>row.buy)),direction=basket.values().next().value?.buy
  basketButton.textContent=(basket.size?(directions.size>1?'Обмен':direction?'Покупка':'Продажа'):'Сделка')+' · '+basket.size+'/'+basketLimit+' поз.'
  basketButton.setAttribute('aria-pressed',String(basketMode))
 }
 basketButton.onclick=()=>{if(!current?.roots.some(r=>r.kind==='market'))return;basketMode=true;confirm='';if(!queue&&!current?.work)message('');inspector.hidden=false;detail.scrollTop=0;basketShortcut();details();detail.querySelector<HTMLButtonElement>('#kitBasketCommit')?.focus({preventScroll:true})}
 let order:string[]=[],scroll=[0,0,0,0],memory=['','','',''],craftTarget='',personalKey='',nearKey='',nearScroll=0
 let dragged:{id:string,rev:number,from:Revision,count:number}|undefined,deferPaint=false
 const dock=$('kitDock'),rails=[el.querySelector<HTMLElement>('.holdings')!,loot],dockButtons=[$('kitDockPersonal'),$('kitDockNearby')],pins=[$('kitPinPersonal'),$('kitPinNearby')]
 let dockActive=false,expanded=[false,false],pinned=[false,false],hovered=[false,false],timers=[0,0]
 const layout=(()=>{try{return parseWindowLayout(localStorage.getItem(layoutKey))}catch{return parseWindowLayout(null)}})()
 const headers=rails.map(r=>r.querySelector<HTMLElement>('header')!)
 let moving:{i:number,id:number,header:HTMLElement,dx:number,dy:number,x:number,y:number,started:boolean}|undefined
 let front=0,layoutStamp=''
 const saveLayout=()=>{try{localStorage.setItem(layoutKey,JSON.stringify(layout))}catch{}}
 function applyLayout(force=false){
  const stamp=JSON.stringify([innerWidth,innerHeight,dockActive,expanded,layout.positions,el.dataset.mode,document.body.classList.contains('large')])
  if(!force&&stamp===layoutStamp)return
  layoutStamp=stamp
  for(const i of [0,1] as const){
   const pos=layout.positions[i],rail=rails[i],tab=dockButtons[i]
   if(!pos){for(const n of [rail,tab]){n.style.removeProperty('left');n.style.removeProperty('top');n.style.removeProperty('right');n.style.removeProperty('bottom')}continue}
   const bounds=rail.getBoundingClientRect(),dockBounds=tab.getBoundingClientRect()
   const width=bounds.width||dockBounds.width||Math.min(innerWidth*.4,505)
   const height=bounds.height||Math.min(315,innerHeight*.44)
   const {x,y}=clampWindowPosition(pos.x*innerWidth,pos.y*innerHeight,width,height,innerWidth,innerHeight)
   for(const n of [rail,tab]){n.style.left=x+'px';n.style.top=y+'px';n.style.right='auto';n.style.bottom='auto'}
  }
 }
 function raise(i:number){front=i;for(let j=0;j<2;j++)rails[j].style.zIndex=String(j===front?3:2)}
 function setPosition(i:0|1,x:number,y:number){
  const r=rails[i].getBoundingClientRect(),p=clampWindowPosition(x,y,r.width,r.height,innerWidth,innerHeight)
  layout.positions[i]={x:p.x/Math.max(1,innerWidth),y:p.y/Math.max(1,innerHeight)};applyLayout(true)
 }
 function endMove(e?:PointerEvent){
  if(!moving||e&&e.pointerId!==moving.id)return
  const {i,header,id,started}=moving;moving=undefined;header.classList.remove('moving')
  if(header.hasPointerCapture(id))header.releasePointerCapture(id)
  if(started)saveLayout()
  if(!pinned[i]){hovered[i]=rails[i].matches(':hover');if(!hovered[i])deferCollapse(i)}
 }
 window.addEventListener('resize',()=>applyLayout(true))
 window.addEventListener('blur',()=>endMove())
 function rememberPin(i:0|1,value:boolean){layout.pins[i]=value;saveLayout()}

 let contextToken:ItemContextToken|undefined,contextStamp=''
 const popup=itemContextMenu(el,activateContext,restore=>{
  const selected=contextToken?.id;contextToken=undefined;contextStamp=''
  if(restore&&selected)(el.querySelector<HTMLElement>('[data-id="'+CSS.escape(selected)+'"],[data-gear="'+CSS.escape(selected)+'"]'))?.focus({preventScroll:true})
  if(shown())for(let i=0;i<2;i++)if(!hovered[i]&&!pinned[i])deferCollapse(i)
 })
 /** Mark the same authored inspector controls, never create a parallel
  * domain action or call a hidden different item's submit closure. */
 function contextControl(b:HTMLButtonElement,id:string,configure=false,focusTarget='',why='',proof='',label=''){
  b.dataset.contextId=id;b.dataset.contextConfigure=String(configure)
  if(focusTarget)b.dataset.contextFocus=focusTarget
  if(why)b.dataset.contextReason=why
  if(proof)b.dataset.contextProof=proof
  if(label)b.dataset.contextLabel=label
  return b
 }
 function contextRows(v:Thing):ContextChoice[]{
  const state=current!,root=rootFor(v),policy=itemUsePolicy(v,root,state),busy=!!queue||!!state.work
  const rows:ContextChoice[]=[]
  for(const b of detail.querySelectorAll<HTMLButtonElement>('button[data-context-id]')){
   if(b.hidden)continue
   const id=b.dataset.contextId!,primary=id==='primary'
   let configure=b.dataset.contextConfigure==='true'||primary&&policy.configure,focusTarget=b.dataset.contextFocus||undefined
   if(primary&&detail.querySelector('#kitOther')){configure=true;focusTarget='#kitOther'}
   const why=(busy&&id!=='compare'?'Дождитесь текущего действия':undefined)??(primary?policy.reason:undefined)??b.dataset.contextReason??(b.disabled?'Условия действия не выполнены':undefined)
   let label=b.dataset.contextLabel||b.textContent!.trim()
   if(primary&&!root.owner&&v.count>1)label+=' · '+v.count+' шт.'
   if(configure&&!label.endsWith('…'))label+='…'
   rows.push({id,label,configure,focus:focusTarget,reason:why,proof:b.dataset.contextProof})
  }
  rows.sort((a,b)=>Number(b.id==='primary')-Number(a.id==='primary'))
  rows.push({id:'details',label:'Подробнее о предмете',configure:true})
  return rows
 }
 function openItemContext(id:string,anchor:HTMLElement,at:{x:number,y:number}){
  if(!shown()||!current||page===3||dragged)return
  const v=items.get(id),token=itemContextToken(current,id)
  if(!v||!token)return
  popup.close(false)
  if(basketMode){basketMode=false;confirm='';basketShortcut()}
  choose(id);inspector.hidden=true
  const header=node('div'),title=node('div')
  title.append(node('strong',name(v)+(v.count>1?' × '+v.count:'')),node('small',labelOf(parent(v))+' · '+grams(weight(v))))
  header.append(sprite(v),title)
  const rows=contextRows(v)
  contextToken=token;contextStamp=JSON.stringify(rows.map(contextChoiceIdentity))
  releaseContextInput();popup.open(anchor,at,header,rows)
 }
 function activateContext(picked:ContextChoice){
  const token=contextToken,v=token&&items.get(token.id)
  if(!current||!v||!sameItemContext(token,itemContextToken(current,v.id))||focus!==v.id){
   popup.close(false);message('Предмет или отделение изменились · откройте меню снова',true);return
  }
  // Recreate the inspector from the current server projection. Any changed
  // button identity/target/revision/availability is rejected before clicking.
  details()
  const latest=contextRows(v).find(x=>x.id===picked.id)
  if(!latest||contextChoiceIdentity(latest)!==contextChoiceIdentity(picked)||latest.reason){
   popup.close(false);message('Действие изменилось · откройте меню снова',true);return
  }
  const control=detail.querySelector<HTMLButtonElement>('button[data-context-id="'+CSS.escape(picked.id)+'"]')
  popup.close(false)
  if(latest.configure){
   choose(v.id,true)
   const target=(latest.focus&&detail.querySelector<HTMLElement>(latest.focus))||detail.querySelector<HTMLElement>('button[data-context-id="'+CSS.escape(picked.id)+'"]:enabled')||detail.querySelector<HTMLElement>('button:enabled')
   target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'})
   return
  }
  if(control&&!control.disabled)control.click()
 }
 function refreshContext(){
  if(!popup.shown()||!contextToken||!current)return
  const v=items.get(contextToken.id)
  if(!v||!sameItemContext(contextToken,itemContextToken(current,v.id))||v.id!==focus){
   popup.close(false);message('Предмет или отделение изменились · откройте меню снова',true);return
  }
  const rows=contextRows(v),stamp=JSON.stringify(rows.map(contextChoiceIdentity))
  if(stamp!==contextStamp){contextStamp=stamp;popup.draw(rows)}
 }
 function syncRails(){
  for(let i=0;i<2;i++){rails[i].classList.toggle('folded',!expanded[i]);dockButtons[i].hidden=!dockActive||expanded[i];pins[i].setAttribute('aria-pressed',String(pinned[i]));pins[i].title=pinned[i]?'Открепить окно':'Закрепить окно'}
  dock.hidden=!dockActive
  document.body.classList.toggle('inventoryDock',dockActive)
  applyLayout()
 }
 function deferCollapse(i:number){
  if(timers[i])window.clearTimeout(timers[i])
  timers[i]=window.setTimeout(()=>{
   if(pinned[i]||hovered[i]||moving?.i===i||dragged||queue||current?.work||popup.shown()||!inspector.hidden)return
   expanded[i]=false;syncRails();if(!expanded.some(Boolean))close(false)
  },180)
 }
 function dockState(active:boolean,hp:number,mass?:number,comfort?:number){
  const wasActive=dockActive;dockActive=active
  if(!shown())lastHealth=hp
  if(active&&!wasActive&&!shown()&&layout.pins.some(Boolean)){startSession(hp,0);pinned=[...layout.pins];expanded=[...layout.pins]}
  if(mass!==undefined&&comfort!==undefined)$('kitDockLoad').textContent=grams(mass)+' / '+grams(comfort)
  if(!active&&shown())close(false)
  syncRails()
 }
 function hover(i:number){
  if(!dockActive)return
  if(timers[i])window.clearTimeout(timers[i])
  hovered[i]=true
  if(!shown())startSession(lastHealth,0)
  expanded[i]=true;syncRails()
 }
 for(const i of [0,1] as const){
  const header=headers[i]
  header.title='Перетащите заголовок • двойной щелчок — вернуть на место'
  header.addEventListener('pointerdown',e=>{
   if(e.button!==0||moving||(e.target as HTMLElement).closest('button,input,select'))return
   e.preventDefault();e.stopPropagation();releaseContextInput();raise(i)
   const r=rails[i].getBoundingClientRect();moving={i,id:e.pointerId,header,dx:e.clientX-r.left,dy:e.clientY-r.top,x:e.clientX,y:e.clientY,started:false};header.setPointerCapture(e.pointerId)
  })
  header.addEventListener('pointermove',e=>{
   if(!moving||moving.id!==e.pointerId)return
   if(!moving.started&&Math.hypot(e.clientX-moving.x,e.clientY-moving.y)<4)return
   moving.started=true;header.classList.add('moving');setPosition(i,e.clientX-moving.dx,e.clientY-moving.dy)
  })
  header.addEventListener('pointerup',endMove);header.addEventListener('pointercancel',endMove);header.addEventListener('lostpointercapture',endMove)
  header.addEventListener('dblclick',e=>{if((e.target as HTMLElement).closest('button'))return;layout.positions[i]=null;applyLayout(true);saveLayout()})
  rails[i].addEventListener('pointerdown',()=>raise(i),true)
  dockButtons[i].onpointerenter=()=>hover(i)
  dockButtons[i].onclick=()=>{hover(i);pinned[i]=true;rememberPin(i,true);syncRails()}
  dockButtons[i].onpointerleave=()=>{hovered[i]=false;deferCollapse(i)}
  rails[i].onpointerenter=()=>{hovered[i]=true;if(timers[i])window.clearTimeout(timers[i])}
  rails[i].onpointerleave=()=>{hovered[i]=false;deferCollapse(i)}
  pins[i].onclick=()=>{pinned[i]=!pinned[i];rememberPin(i,pinned[i]);syncRails();if(!pinned[i]&&!hovered[i])deferCollapse(i)}
 }

 const weight=(v:Thing)=>current!.sizes[v.id].massG
 const shown=()=>!el.hidden
 // Pinned windows are passive while the pointer is over the actual world.
 // Only an active control/drag/inspector/transaction captures field actions.
 const textEntry=()=>document.activeElement instanceof HTMLElement&&el.contains(document.activeElement)&&['INPUT','SELECT','TEXTAREA'].includes(document.activeElement.tagName)
 const interactionActive=()=>shown()&&(!!moving||!!dragged||popup.shown()||!inspector.hidden||!!queue||!!current?.work||textEntry())
 const fieldBlocked=()=>shown()&&(hovered.some(Boolean)||interactionActive())

 function message(text:string,error=false){
  feedback.textContent=hint(text);feedback.classList.toggle('error',error)
 }
 function submit(type:Operation,from:Revision,fields:Partial<Request>={},external=false){
  if(queue||!external&&current?.work){message('Идёт действие · Esc прервать',true);return}
  queue=newId();pending=fields.itemId??''
  send({v:1,type,commandId:queue,inputSeq:++sequence,from:ref(from),...fields})
  if(pending)el.querySelector('[data-id="'+pending+'"]')?.classList.add('pending')
  message('Ожидаем подтверждения')
  confirm=''
  return queue
 }
 function close(interrupt=false){
  popup.close(false)
  if(moving)endMove()
  if(interrupt&&(current?.work||queue))send({key:'Escape',x:0,y:0})
  if(!shown())return
  scroll[page]=list.scrollTop;memory[page]=focus
  el.hidden=true;inspector.hidden=true;dragged=undefined;expanded=[false,false];pinned=[false,false];hovered=[false,false];document.body.classList.remove('stockOpen')
  syncRails();send({type:'Inventory',open:false})
 }
 function startSession(hp:number,tab=page){
  current=undefined;fingerprint='';confirm='';tradeSelection=undefined;basket.clear();basketMode=false;basketPending='';basketShortcut();pending='';queue='';lastHealth=hp;page=tab;focus=memory[tab]
  el.hidden=false;document.body.classList.add('stockOpen')
  list.replaceChildren(node('div','Читаем отделения…','hint'));nearList.replaceChildren();detail.replaceChildren();inspector.hidden=tab!==3;loot.hidden=tab===3;message('')
  work.hidden=true
  send({type:'Inventory',open:true})
 }
 function open(hp:number,tab=page){
  if(shown()){close(true);return}
  dockActive=true;startSession(hp,tab);expanded=[true,true];pinned=[true,true];syncRails()
 }
 function change(tab:number){
  popup.close(false)
  scroll[page]=list.scrollTop;memory[page]=focus
  page=(tab+buttons.length)%buttons.length;focus=memory[page];find.value='';confirm='';tradeSelection=undefined;basketMode=false;basketShortcut();inspector.hidden=page!==3;loot.hidden=page===3
  if(page===3)expanded=[true,true]
  else if(page===1||page===2)expanded[1]=true
  syncRails()
  if(!queue&&!current?.work)message('')
  paint();list.scrollTop=scroll[page]
 }
 function choose(id:string,show=false){
  if(show){inspector.hidden=false;if(basketMode){basketMode=false;confirm='';detail.scrollTop=0;basketShortcut()}}
  const next=focus!==id
  focus=id
  for(const row of el.querySelectorAll<HTMLElement>('[data-id]')){
   const active=row.dataset.id===id
   row.classList.toggle('selected',active)
   row.setAttribute('aria-pressed',String(active))
  }
  if(next){detail.scrollTop=0;confirm='';tradeSelection=undefined}
  details()
 }
 function contacts(body:HTMLElement,filter?:(b:InventoryView['contacts'][number])=>boolean){
  const target=node('div')
  for(const b of current!.contacts.filter(b=>!filter||filter(b))){
   const label=b.label+(b.ms?' · '+seconds(b.ms):'')
   if(b.reason){target.append(node('div',label+' · '+hint(b.reason),'hint'));continue}
   const sure='dismantle/'+b.id
   const control=button(b.break?(confirm===sure?'Подтвердить разбор · содержимое на пол':label):'Осмотреть · '+label,()=>{
    if(b.break&&confirm!==sure){confirm=sure;paint();return}
    submit(b.break?'Dismantle':'Search',b,{option:b.break?'spill':String(b.section??0)})
   },'full '+(b.break?'danger':'secondary'))
   control.dataset.search=b.id;target.append(control)
  }
  if(target.childElementCount)body.append(node('div','В пределах 1,4 м','sectionHead'),target)
 }
 function rootFor(v:Thing):Root{
  let id=v.parent
  while(items.has(id))id=items.get(id)!.parent
  return roots.get(id)!
 }
 function labelOf(b:Root|Thing){return 'label' in b?b.label:name(b)}
 function parent(v:Thing){return (roots.get(v.parent)??items.get(v.parent))!}
 function renderLine(v:Thing,body:HTMLElement,showSource=false){
  order.push(v.id)
  const line=button('',()=>choose(v.id,true),'line')
  draggable(line,v)
  line.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();openItemContext(v.id,line,{x:e.clientX,y:e.clientY})}
  if(definition(v.definitionId).capacityMl&&!v.sealed)dropTarget(line,v.id)
  line.dataset.id=v.id
  const label=node('div',(current!.pinned.includes(v.id)?'★ ':'')+name(v)+(v.count>1?' × '+v.count:''),'label')
  const description:string[]=[]
  if(rootFor(v).tentYaw!==undefined)description.push('Развёрнута')
  if(rootFor(v).bedYaw!==undefined)description.push('На постели')
  const root=rootFor(v)
  if(v.parent===root.id&&root.kind==='body')description.push('Надето')
  else if(v.parent===root.id&&root.kind==='hands')description.push('В руке')
  else if(v.parent===root.id&&root.kind==='sling')description.push('На ремне')
  if(showSource)description.push(labelOf(parent(v)))
  if(v.ration)description.push(v.ration+' из 2 порций')
  if(v.preserved==='dried')description.push('Сухой запас · '+comma(remaining(v))+' ч')
  if(v.fluid)description.push(litres(v.fluid.ml))
  if(magazineSpec(v.definitionId))description.push('Патроны '+(v.magRounds??0)+'/'+magazineSpec(v.definitionId).capacity)
  if(definition(v.definitionId).capacityMl)description.push(v.sealed?'Закрыто':v.contents.length?'Внутри · '+v.contents.length:'Пусто')
  const state=freshness(v)
  if(state==='warning'||state==='spoiled')description.push(state==='spoiled'?'Испорчено':'Запах')
  if(v.durability<90)description.push('Ресурс '+Math.round(v.durability)+'%')
  const quote=current!.quotes?.[v.id]
  if(quote?.buy)description.push(quote.value+' очк./шт.')
  if(description.length)label.append(node('small',description.join(' · ')))
  line.append(sprite(v),label,node('div',grams(weight(v)),'amount'))
  if(v.id===pending)line.classList.add('pending')
  body.append(line)
 }
 function tree(v:Thing,body:HTMLElement){
  renderLine(v,body)
  if(!v.contents.length)return
  const nest=node('div','','indent')
  for(const k of v.contents)tree(items.get(k)!,nest)
  body.append(nest)
 }
 function draggable(node:HTMLElement,v:Thing){
  node.draggable=true
  node.ondragstart=e=>{popup.close(false);if(queue||current?.work){e.preventDefault();return}
   const item=items.get(v.id);if(!item){e.preventDefault();return}
   const from=parent(item);dragged={id:item.id,rev:item.rev,from:ref(from),count:item.count};expanded=[true,true];syncRails()
   e.dataTransfer?.setData('application/x-rotline-item',item.id);e.dataTransfer?.setData('text/plain',name(item));if(e.dataTransfer)e.dataTransfer.effectAllowed='move';node.classList.add('dragging')
  }
  node.ondragend=()=>{dragged=undefined;node.classList.remove('dragging');if(deferPaint){deferPaint=false;paint()}for(let i=0;i<2;i++)if(!hovered[i]&&!pinned[i])deferCollapse(i)}
 }
 type Choice={id:string;label:string;icon:string;container?:Root|Thing;contact?:InventoryView['contacts'][number]}
 function isRoot(b:Root|Thing):b is Root{return 'kind' in b}
 function contentsOf(b:Root|Thing){return b.contents.map(id=>items.get(id)).filter((v):v is Thing=>!!v)}
 function eligibleTarget(b:Root|Thing){
  if(isRoot(b))return !['market','overflow'].includes(b.kind)&&!b.rain&&!b.solar&&b.tentYaw===undefined&&b.bedYaw===undefined&&b.object!=='built-storage'&&b.object!=='base-board'
  const d=definition(b.definitionId);return !!d.capacityMl&&!b.sealed&&(!d.accepts||d.id==='clinic_05')
 }
 function dropTarget(el:HTMLElement,id:string){
  el.dataset.drop=id
  const valid=()=>{
   if(!dragged||queue||current?.work)return false
   const v=items.get(dragged.id);if(!v||v.storage?.wall)return false
   if(id==='@ground')return current!.personal.includes(rootFor(v).id)
   const b=roots.get(id)??items.get(id)
   if(!b||!eligibleTarget(b)||b.id===v.id||b.id===v.parent)return false
   // Avoid intentionally impossible self nesting; authority still checks
   // depth, measured capacity, sealed boxes, owner and exact revisions.
   let cursor:Root|Thing|undefined=b
   while(cursor&&!isRoot(cursor)){if(cursor.id===v.id)return false;cursor=roots.get(cursor.parent)??items.get(cursor.parent)}
   return true
  }
  el.ondragover=e=>{if(!valid())return;e.preventDefault();e.stopPropagation();el.classList.add('dropReady');if(e.dataTransfer)e.dataTransfer.dropEffect='move'}
  el.ondragleave=()=>el.classList.remove('dropReady')
  el.ondrop=e=>{
   if(!valid()||!dragged)return
   e.preventDefault();e.stopPropagation();el.classList.remove('dropReady')
   const token=dragged;dragged=undefined
   const v=items.get(token.id),from=v&&parent(v)
   if(!v||!from||v.rev!==token.rev||from.id!==token.from.id||from.rev!==token.from.rev){message('Содержимое изменилось · повторите перенос',true);return}
   if(id==='@ground')submit('Drop',from,{itemId:v.id,itemRev:v.rev,count:token.count})
   else {const b=roots.get(id)??items.get(id)!;submit('MoveItem',from,{itemId:v.id,itemRev:v.rev,count:token.count,to:ref(b)})}
   if(deferPaint){deferPaint=false;paint()}
  }
 }
 const glyph=(kind:string)=>{
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','containerGlyph');svg.setAttribute('aria-hidden','true')
  const paths:Record<string,string>={pocket:'M5 4h14v16H5z M5 8h14 M8 4v4 M16 4v4',belt:'M3 8h18v8H3z M10 8v8 M14 8v8',body:'M8 5l-6 4 3 6 3-2v8h8v-8l3 2 3-6-6-4-2 3h-4z',hands:'M6 13V7q0-2 2-2v7V4q2-2 3 0v8V5q2-2 3 0v8V8q2-2 3 0v7l2-2q2 0 1 3l-5 6H9l-5-5z',sling:'M3 18L18 3l3 3L6 21z M10 11l3 3',ground:'M3 17h18 M6 21h12 M12 3v10 M8 9l4 4 4-4',furniture:'M4 3h16v18H4z M4 10h16 M4 15h16 M10 6h4 M10 12h4 M10 18h4',remains:'M7 4h10l3 3v10l-3 3H7l-3-3V7z M9 9h1 M14 9h1 M10 14h4',vehicle:'M3 16V9l4-5h10l4 5v7z M3 11h18 M6 16v3 M18 16v3 M6 12h3 M15 12h3',fridge:'M6 2h12v20H6z M6 10h12 M9 6v2 M9 13v3',site:'M3 5h18v14H3z M3 9h18 M10 12h4',market:'M4 8l4-4 4 4 4-4 4 4v12H4z M6 12h12 M9 16h6',all:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',search:'M10 3a7 7 0 1 0 0 14 7 7 0 1 0 0-14 M15 15l6 6'}
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[kind]??paths.site);path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.6');path.setAttribute('stroke-linejoin','round');path.setAttribute('stroke-linecap','round');svg.append(path);return svg
 }
 function iconOf(b:Root|Thing){return isRoot(b)?glyph(b.kind):sprite(b)}
 function choiceTab(c:Choice,active:string,fn:()=>void){
  const b=button('',fn,'containerTab')
  b.dataset.container=c.id;b.setAttribute('aria-label',c.label);b.title=c.label;b.setAttribute('aria-pressed',String(active===c.id))
  const caption=c.label.includes(' · ')?c.label.split(' · ').at(-1)!:c.label.replace('Ремень для оружия','Ремень').replace('Экипировка','Надето');b.append(c.container?iconOf(c.container):glyph(c.contact?'search':'all'),node('small',caption))
  if(c.container&&eligibleTarget(c.container))dropTarget(b,c.container.id)
  if(c.container&&!isRoot(c.container)){const v=c.container;draggable(b,v);b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();openItemContext(v.id,b,{x:e.clientX,y:e.clientY})}}
  return b
 }
 function containerHead(b:Root|Thing,body:HTMLElement){
  const title=isRoot(b)?b.label:name(b)
  const head=node('div',title,'sectionHead')
  const damaged=isRoot(b)&&!!b.cargoBlocked,cap=isRoot(b)?cargoUsableVolume(b):definition(b.definitionId).capacityMl
  const used=isRoot(b)?current!.sizes[b.id]?.volumeMl??0:b.contents.reduce((n,id)=>n+(current!.sizes[id]?.volumeMl??0),0)
  if(cap>0&&(cap<=600000||damaged||isRoot(b)&&b.legacyCargo))head.append(node('div',litres(used)+' / '+litres(cap)))
  if(eligibleTarget(b))dropTarget(head,b.id)
  body.append(head)
  if(isRoot(b)&&mappedPickupCargo(b)){
   body.append(node('div','Открытый кузов · одежда и снаряжение намокают под дождём','hint'))
   const grams=current!.sizes[b.id]?.massG??0
   if(!b.legacyCargo&&grams>b.maxLoadG){const extra=grams-b.maxLoadG;body.append(node('div','Мокрый груз тяжелее нормы · +'+(extra<1000?extra+' г':(extra/1000).toFixed(2)+' кг')+' сверх '+b.maxLoadG/1000+' кг · освободите место перед загрузкой','cargo-block-warning'))}
  }
  if(damaged&&isRoot(b))body.append(node('div','Смят грузовой отсек · заблокировано '+litres(cargoBlockedVolume(b))+(used>cap?' · переполнено на '+litres(used-cap)+'. Вещи можно выгрузить.':' · можно выгружать и ремонтировать.'),'cargo-block-warning'))
  if(isRoot(b)&&b.legacyCargo){const grams=current!.sizes[b.id]?.massG??0;body.append(node('div','Старый груз сохранён · '+(grams/1000).toFixed(1)+' / '+b.maxLoadG/1000+' кг · освободите место перед загрузкой','cargo-block-warning'))}
  if(!b.contents.length)body.append(node('div','Пусто','hint'))
  if(isRoot(b)){const actual=b.object==='built-storage'?items.get(b.contents[0])??b:b
   if(!b.owner&&b.kind!=='market'&&!b.rain&&!b.solar&&b.object!=='base-board'&&b.tentYaw===undefined&&b.bedYaw===undefined&&actual.contents.length){
    const take=button('Взять всё · '+actual.contents.length,()=>submit('TakeAll',actual),'full secondary');take.dataset.take=actual.id;body.append(take)
   }
  }
 }
 function renderContents(b:Root|Thing,body:HTMLElement,query:string){
  containerHead(b,body)
  const rows=contentsOf(b)
  if(sort.value!=='section'||query){
   const hits:Thing[]=[];const walk=(v:Thing)=>{if(!query||(name(v)+' '+definition(v.definitionId).name+' '+(groups.get(definition(v.definitionId).tag)?.source??'')).toLocaleLowerCase('ru').includes(query))hits.push(v);for(const child of contentsOf(v))walk(child)}
   for(const v of rows)walk(v)
   hits.sort((a,b)=>sort.value==='mass'?weight(b)-weight(a):sort.value==='life'?remaining(a)-remaining(b):name(a).localeCompare(name(b),'ru'))
   for(const v of hits)renderLine(v,body,true)
  }else for(const v of rows)tree(v,body)
 }
 function paint(){
  basketShortcut()
  if(!current||!shown())return
  const y=list.scrollTop,previous=focus;nearScroll=nearList.scrollTop
  el.dataset.mode=page===3?'craft':'carry';loot.hidden=page===3;$('kitEquipped').hidden=$('kitPersonalTabs').hidden=page===3
  if(page===3)inspector.hidden=false
  list.replaceChildren();list.dataset.page=String(page);order=[]
  buttons.forEach((v,i)=>v.setAttribute('aria-pressed',String(page===i)))
  const {carry:c}=current
  const title=$('kitWeight')
  title.classList.toggle('heavy',c.massG>c.comfortG)
  title.replaceChildren(node('div',grams(c.massG)+' / '+grams(c.comfortG)),node('div',c.cart?'Тележка':'Руки '+c.hands+'/2'))
  $<HTMLMeterElement>('kitMeter').value=c.massG/c.comfortG
  const query=find.value.trim().toLocaleLowerCase('ru')
  const matches=(s:string)=>s.toLocaleLowerCase('ru').includes(query)
  if(page===3){
   const stock=recipeStock(current.roots,current.items,current.personal)
   for(const id of Object.keys(recipes) as RecipeId[]){
    const r=recipes[id]
    if(query&&!matches(r.name+' '+r.purpose+' '+definition(r.result).name+' '+(id==='dryProduce'?r.description:'')+' '+r.material.map(n=>n.label??definition(n.id).name).join(' ')))continue
    const preview=recipePreview(stock,id,c.hands,craftTarget,current.craftHeat,current.craftCooking??0,current.craftPower)
    const row=button('',()=>choose(id,true),'line recipe-card');row.dataset.id=id;row.dataset.ready=String(!!preview.plan);order.push(id)
    const label=node('div',r.name,'label');label.append(node('small',r.purpose))
    const status=preview.plan?'Готово к работе':id===stewBatchId||id===reheatMealId||id===poweredCartRecipe?reason(preview.code):cartRecipe(id)?!preview.target?(preview.targets.length?'Выбрать тележку':'Нет тележки рядом'):preview.code==='NEED_HANDS'?'Освободить руки':!preview.tool?'Нужен ключ':'Нужны детали':id==='dryProduce'?(!preview.target?(preview.targets.length?'Выбрать порцию':'Нет свежей порции'):!preview.tool?'Нужна сковорода':!current.craftHeat?'Нужно тепло':'Освободить руку'):r.target&&preview.targets.length?'Выбрать цель':r.heat&&!current.craftHeat?'Нужно тепло':'Нужны материалы'
    const icon=spriteId(id==='stew'||id===stewBatchId||id===reheatMealId?'kitchen_06':r.result);if(id==='dryProduce')icon.classList.add('driedSprite');row.append(icon,label,node('small',status))
    list.append(row)
   }
   if(!order.length)list.append(node('div','Рецепты не найдены','hint'))
   choose(order.includes(previous)?previous:order[0]??'');list.scrollTop=y;return
  }
  const personal=current.roots.filter(r=>current!.personal.includes(r.id))
  const equipped=personal.filter(r=>['body','hands','sling'].includes(r.kind)).flatMap(r=>contentsOf(r))
  const gear=$('kitEquipped');gear.replaceChildren(node('small','На персонаже'))
  for(const v of equipped){
   const b=button('',()=>choose(v.id,true),'equipMini');b.title=name(v)+' · '+labelOf(parent(v));b.setAttribute('aria-label',b.title);b.dataset.gear=v.id;b.append(sprite(v),node('small',name(v)));draggable(b,v);b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();openItemContext(v.id,b,{x:e.clientX,y:e.clientY})}
   if(definition(v.definitionId).capacityMl)dropTarget(b,v.id)
   gear.append(b)
  }
  if(!equipped.length)gear.append(node('small','Ничего не надето'))
  const own:Choice[]=[{id:'',label:'Все вещи',icon:'▣'},...personal.map(r=>({id:r.id,label:r.label,icon:'▣',container:r}))]
  for(const v of current.items.filter(v=>current!.personal.includes(rootFor(v).id)&&definition(v.definitionId).capacityMl&&!v.sealed))own.push({id:v.id,label:name(v),icon:'▣',container:v})
  if(!own.some(c=>c.id===personalKey))personalKey=''
  const ownTabs=$('kitPersonalTabs');ownTabs.replaceChildren(...own.map(c=>choiceTab(c,personalKey,()=>{personalKey=c.id;paint()})))
  if(personalKey){const b=roots.get(personalKey)??items.get(personalKey);if(b)renderContents(b,list,query)}
  else for(const r of personal){if(r.contents.length||!['body','hands','sling'].includes(r.kind))renderContents(r,list,query)}
  const nearRoots=current.roots.filter(r=>!current!.personal.includes(r.id)&&(page!==2||r.kind==='vehicle'))
  const nearContacts=current.contacts.filter(c=>page!==2||c.vehicle||c.id.startsWith('van/'))
  const contactKey=(c:InventoryView['contacts'][number])=>'contact/'+c.id+'/'+(c.break?'break':c.section??0)
  const near:Choice[]=[{id:'',label:'Всё рядом',icon:'▤'},...nearRoots.map(r=>({id:r.id,label:r.label,icon:'▣',container:r})),
   ...nearContacts.filter(c=>!c.break).map(c=>({id:contactKey(c),label:c.label,icon:'▧',contact:c}))]
  for(const v of current.items.filter(v=>nearRoots.some(r=>r.id===rootFor(v).id)&&definition(v.definitionId).capacityMl&&!v.sealed))near.push({id:v.id,label:name(v),icon:'▣',container:v})
  if(!near.some(c=>c.id===nearKey))nearKey=''
  const nearTabs=$('kitNearbyTabs');nearTabs.replaceChildren(...near.map(c=>choiceTab(c,nearKey,()=>{nearKey=c.id;paint()})))
  const ground=button('',()=>{nearKey='';paint()},'containerTab groundTab');ground.append(glyph('ground'),node('small','На землю'));ground.title='Перетащите вещь сюда, чтобы положить на землю';dropTarget(ground,'@ground');nearTabs.append(ground)
  nearList.replaceChildren()
  if(nearKey){
   const c=near.find(x=>x.id===nearKey)
   if(c?.container)renderContents(c.container,nearList,query)
   else if(c?.contact)contacts(nearList,b=>contactKey(b)===nearKey)
  }else{
   for(const r of nearRoots)renderContents(r,nearList,query)
   if(!query)contacts(nearList,b=>nearContacts.includes(b))
  }
  if(!nearList.childElementCount)nearList.append(node('div',page===2?'Подойдите к грузовому отсеку.':'Рядом нет доступных контейнеров.','hint'))
  if(!list.childElementCount)list.append(node('div','Нет вещей','hint'))
  const selected=nearKey&&(roots.get(nearKey)??items.get(nearKey))
  $('kitNearbyWeight').textContent=selected?grams(current.sizes[selected.id]?.massG??0):nearRoots.length+' конт. · '+nearContacts.filter(c=>!c.break).length+' осмотр.'
  const selectOwn=personalKey&&(roots.get(personalKey)??items.get(personalKey))
  list.ondragover=list.ondrop=null;nearList.ondragover=nearList.ondrop=null
  if(selectOwn&&eligibleTarget(selectOwn))dropTarget(list,selectOwn.id)
  if(selected&&eligibleTarget(selected))dropTarget(nearList,selected.id)
  choose(order.includes(previous)?previous:order[0]??'')
  list.scrollTop=y;nearList.scrollTop=nearScroll
 }
 function recipeDetails(){
  if(!recipeId(focus)){detail.append(node('h3','Ремесло'),node('div','Выберите, что нужно сделать.','hint'));return}
  const r=recipes[focus],stock=recipeStock(current!.roots,current!.items,current!.personal),preview=recipePreview(stock,focus,current!.carry.hands,craftTarget,current!.craftHeat,current!.craftCooking??0,current!.craftPower)
  detail.append(node('h3',r.name),node('p',r.description,'hint'))
  if(preview.id===poweredCartRecipe){
   const power=current!.craftPower,energy=node('div','Верстак · '+workshopWatts+' Вт','row')
   energy.append(node('strong',power?.charge!==undefined?comma(power.charge)+' / '+comma(power.wh)+' Вт·ч':'Нет доступного блока',power?.reason||!power?'trouble':''));detail.append(energy)
   detail.append(node('p',power?'Работа '+seconds(power.ms)+' · оценка '+comma(power.wh)+' Вт·ч. Заряд расходуется во время работы, даже при отмене.':'Поставьте свободный резервный блок на пол у доступного верстака.','hint'))
  }
  detail.append(node('div',preview.id==='cartDonor'?'Запчасть из донора':preview.id==='dryProduce'||preview.id===reheatMealId?'Одна порция из личных вещей':sharedConstructionRecipe(preview.id)?(preview.id==='rainTank'||preview.id==='rainFrame'?'Материалы · крупные детали допустимо с пола':'Материалы · доски допустимо с пола'):'Материалы · из личных вещей','sectionHead'))
  for(const need of preview.requirements){
   const line=node('div',need.label??definition(need.id).name,'row');line.append(node('strong',(need.personal+need.ground)+'/'+need.count+(need.ground?' · на полу '+need.ground:need.nearby?' · рядом '+need.nearby:''),need.personal+need.ground<need.count?'trouble':''));detail.append(line)
  }
  const tool=node('div',definition(r.tool).name+(preview.id===reheatMealId?' · пустая · износ 0,25%':' · инструмент сохраняется'),'row');tool.append(node('strong',preview.tool?'Есть':preview.nearTool?'Рядом':'Нет',preview.tool?'':'trouble'));detail.append(tool)
  if(r.waterMl){const water=node('div','Чистая вода','row');water.append(node('strong',preview.water.personal+'/'+r.waterMl+' мл'+(preview.water.nearby?' · рядом '+preview.water.nearby+' мл':''),preview.water.personal<r.waterMl?'trouble':''));detail.append(water)}
  if(r.heat){const heat=node('div','Очаг / тёплая база','row');heat.append(node('strong',current!.craftHeat?'Есть':'Нет',current!.craftHeat?'':'trouble'));detail.append(heat)}
  if(r.target){
   const picker=options([['','Выберите '+targetNames[r.target]],...preview.targets.map(v=>[v.id,name(v)+' · '+(v.fluid?v.fluid.ml+' мл · качество '+Math.round(v.fluid.quality)+'%':Math.round(v.durability)+'%')+(cartRecipe(preview.id)?' · '+(v.contents.length?'с грузом':'пустая'):preview.id==='dryProduce'||preview.id===reheatMealId?' · '+v.count+' шт. · '+comma(remaining(v))+' ч':'')] as [string,string])],'kitCraftTarget','Предмет для рецепта')
   picker.value=craftTarget;picker.onchange=()=>{craftTarget=picker.value;paint()};detail.append(picker)
  }
  if(preview.id===reheatMealId&&preview.target)detail.append(node('p','Одна из '+preview.target.count+' порций: '+Math.round(preview.target.tempC)+' → 65°C. Срок и сытость не изменятся.','hint'))
  if(preview.id==='dryProduce'&&preview.target){const v=preview.target;detail.append(node('p','Остаток срока при обычной температуре: '+comma(remaining(v))+' → '+comma(projectedDryHours(v))+' ч. Доля старения сохранится; из стопки высушится только 1 порция.','hint'))}
  if(cartRepairRecipe(preview.id)&&preview.target&&preview.plan){const part=preview.plan.materials.find(v=>v.definitionId===cartWheel),wheel=part&&items.get(part.id);if(wheel)detail.append(node('p','Прочность: '+Math.round(preview.target.durability)+' → '+Math.round(cartRestored(preview.target,wheel))+'% · ход '+Math.round(cartSpeedFactor(preview.target.durability)*100)+' → '+Math.round(cartSpeedFactor(cartRestored(preview.target,wheel))*100)+'% · груз остаётся.','hint'))}
  if(preview.id===stewBatchId){
   const skill=current!.craftCooking??0,ms=Math.ceil(r.ms*factor(skill)/50)*50,ordinary=Math.ceil(recipes.stew.ms*factor(skill)/50)*100
   const cook=node('div','Кулинария · уровень '+skill+' / 7','row');cook.append(node('strong',skill>=7?'Доступно':'Закрыто',skill>=7?'':'trouble'));detail.append(cook)
   if(preview.batchVolume!==undefined){
    const space=node('div','Объём овощей','row');space.append(node('strong',preview.batchVolume+'/'+stewBatchVegetableMl+' мл',preview.batchVolume<=stewBatchVegetableMl?'':'trouble'));detail.append(space)
   }
   detail.append(node('div','Время у тепла: '+seconds(ms)+' вместо '+seconds(ordinary)+' (2 варки). Нужен непрерывный нагрев.','hint'))
  }else if(preview.id===reheatMealId){const ms=Math.ceil(r.ms*factor(current!.craftCooking??0)/50)*50;detail.append(node('div','Время у тепла: '+seconds(ms)+' · нужен непрерывный нагрев.','hint'))}
  else detail.append(node('div','Ориентир '+seconds(r.ms)+' · шум '+r.noise+' м · материалы списываются в конце.','hint'))
  if(preview.code)detail.append(node('p',reason(preview.code),'hint trouble'))
  detail.append(node('p',sharedConstructionRecipe(preview.id)?(r.placement?'Положение проверяет сервер. ':'')+(preview.id==='rainTank'||preview.id==='rainFrame'?'Крупные детали можно оставить рядом на полу. Для каркаса нужен пустой бак на земле. ':'Длинные доски можно оставить рядом на полу. ')+'Esc отменяет работу до расхода.':cartRecipe(preview.id)?(preview.id===poweredCartRecipe?'Тележка рядом на земле, ключ и детали у вас, обе руки свободны. Esc отменяет; детали сохраняются, потраченный заряд нет.':'Тележка должна стоять рядом на земле. Ключ и детали у вас, обе руки свободны. Esc отменяет до расхода.'):'Вещи рядом сначала перенесите к себе. Esc отменяет работу до расхода.','hint'))
  const act=button(r.name,()=>{
   const v=preview.target??preview.tool;if(!preview.plan||!v)return
   const power=preview.id===poweredCartRecipe?current!.craftPower:undefined
   if(preview.id===poweredCartRecipe&&(!power?.source||!power.root||power.reason))return
   submit('Craft',parent(v),{option:preview.id,itemId:v.id,itemRev:v.rev,...(power?.source&&power.root?{other:power.source,to:power.root}:{})})
  });act.id='kitUse';act.disabled=!preview.plan||!!current?.work||!!queue;detail.append(act)
 }
 function basketPreview(){
  const state=current!,counter=state.roots.find(r=>r.kind==='market'),rows:TradeBasketRow[]=[],values:BasketValuation[]=[],entries:{id:string,count:number,label:string,buy:boolean,v?:Thing,why:string}[]=[]
  for(const [id,line] of basket){
   const v=items.get(id),basis=state.quotes?.[id],from=v&&(roots.get(v.parent)??items.get(v.parent))
   const why=!v||!basis||!from?'Предмет больше недоступен':basis.blocked?reason(basis.blocked):basis.buy!==line.buy?'Направление обмена изменилось':line.count>v.count?'Доступно только '+v.count+' шт.':''
   entries.push({id,count:line.count,label:line.label,buy:line.buy,v,why})
   if(v&&basis&&from&&!why){rows.push({from:ref(from),itemId:v.id,itemRev:v.rev,count:line.count});values.push({definitionId:v.definitionId,basis,count:line.count})}
  }
  const total=rows.length===basket.size?quoteDeal(values):undefined,cash=total?.buy?state.money:state.trader??0
  const why=!counter?'Подойдите к каравану':!basket.size?'Выберите предметы и количество':entries.some(v=>v.why)?'Уберите изменившиеся строки':!total?'Не удалось рассчитать сделку':!total.mixed&&total.value<=0?'Цена всей сделки равна нулю':cash<total.value?total.buy?'Не хватает ваших очков':'У каравана не хватает очков':''
  const token='basket/'+JSON.stringify([counter?.id,counter?.rev,rows,total,state.money,state.trader])
  return {state,counter,rows,entries,total,why,token}
 }
 function basketDetails(){
  const q=basketPreview(),isConfirmed=confirm===q.token
  if(confirm.startsWith('basket/')&&!isConfirmed)confirm=''
  const heading=q.total?q.total.mixed?'Взаимный обмен':q.total.buy?'Корзина покупок':'Корзина продаж':'Сделка у каравана'
  detail.append(node('h3',heading),node('p','Одна сделка · до '+basketLimit+' позиций. Предметы и очки переходят только вместе после подтверждения.','hint'))
  for(const row of q.entries){
   const v=node('div','','basketLine'),label=node('div',(q.total?.mixed?(row.buy?'Получаю · ':'Отдаю · '):'')+row.label+' × '+row.count,'basketLabel');if(row.why)label.append(node('small',row.why,'trouble'))
   const remove=button('×',()=>{basket.delete(row.id);confirm='';basketShortcut();details()},'');remove.id='kitBasketRemove-'+row.id;remove.setAttribute('aria-label','Убрать '+row.label);remove.disabled=!!queue||!!q.state.work
   if(row.v)v.append(sprite(row.v));v.append(label,remove);detail.append(v)
  }
  if(!basket.size)detail.append(node('div','Щёлкните вещь в инвентаре или у каравана и нажмите «В сделку».','hint'))
  const total=node('div','','basketTotal');total.id='kitBasketTotal';total.setAttribute('aria-live','polite')
  const verdict=q.total?.mixed?(q.total.net>0?'Доплата: '+q.total.value+' очк.':q.total.net<0?'Получите: '+q.total.value+' очк.':'Без доплаты'):q.total?'Всего: '+q.total.value+' очк.':''
  total.textContent=q.total?(isConfirmed?'Подтвердите ещё раз · ':'')+(isConfirmed&&!q.total.mixed?q.total.value+' очк.':verdict)+' · Ваш баланс '+q.state.money+(q.why?'':' → '+(q.state.money-q.total.net))+' · у каравана '+(q.state.trader??0)+(q.why?'':' → '+((q.state.trader??0)+q.total.net)):'Сумма пока не рассчитана'
  total.classList.toggle('trouble',!!q.why);detail.append(total)
  if(q.why)detail.append(node('div',q.why,'hint trouble'))
  const commit=button((isConfirmed?'Подтвердить · ':'')+(q.total?.mixed?'Обменять':q.total?.buy?'Купить':q.total?'Продать':'Обмен')+' · позиций: '+basket.size+(q.total?' · '+(q.total.mixed?verdict:q.total.value+' очк.'):'') ,()=>{
   const latest=basketPreview()
   if(latest.token!==q.token){confirm='';details();return}
   if(latest.why||!latest.total||!latest.counter||queue||current?.work)return
   if(confirm!==latest.token){confirm=latest.token;details();detail.querySelector<HTMLButtonElement>('#kitBasketCommit')?.focus({preventScroll:true});return}
   const sent=submit('TradeBasket',latest.counter,{basket:latest.rows,option:latest.total.option})
   if(sent){basketPending=sent;details()}
  },'full '+(q.total?.buy?'primary':'secondary'));commit.id='kitBasketCommit';commit.disabled=!!q.why||!!queue||!!q.state.work;detail.append(commit)
  const clear=button('Очистить сделку',()=>{basket.clear();confirm='';basketShortcut();details()},'full secondary');clear.id='kitBasketClear';clear.disabled=!basket.size||!!queue||!!q.state.work;detail.append(clear)
 }
 function details(){
  if(basketMode&&page!==3){const y=detail.scrollTop;detail.replaceChildren();basketDetails();detail.scrollTop=y;return}
  if(page===3){const y=detail.scrollTop;detail.replaceChildren();recipeDetails();detail.scrollTop=y;return}
  const state=current!,v=items.get(focus),y=detail.scrollTop
  detail.replaceChildren()
  if(!v){
   detail.append(node('h3',page===1?'Обыск':'Снаряжение'),node('div',
    page===1?'Осмотрите секцию, чтобы увидеть вещи. Двигайтесь, чтобы прервать обыск. Уже осмотренные секции сохраняются.':
    'Выберите вещь слева. Звезда ставит предмет первым в очереди переноса.','hint'))
   return
  }
  const d=definition(v.definitionId),from=parent(v),root=rootFor(v)
  const self=!!root.owner,trade=state.quotes?.[v.id]
  const filterWork=self&&isFilterSupply(d.id)
  const act=(type:Operation,fields:Partial<Request>={})=>submit(type,from,{itemId:v.id,itemRev:v.rev,...fields})
  const title=node('div','','subject')
  const desc=node('div');desc.append(node('h3',name(v)),node('small',labelOf(from)))
  title.append(sprite(v),desc);detail.append(title)
  const stats=node('div','','stats')
  const attr=(k:string,z:string,warning=false)=>{
   const row=node('div',k,'row')
   const num=node('strong',z)
   if(warning)num.style.color='#ffb08c'
   row.append(num);stats.append(row)
  }
  if(v.count>1)attr('Количество',String(v.count))
  if(d.id==='camp_08'&&!filterWork){attr('Ресурс картриджа',litres(filterRemaining(v))+' / '+litres(filterCapacityMl),!filterRemaining(v));attr('Скорость','4 л / игровой час')}
  if(d.id==='camp_09'&&!filterWork)attr('Ресурс сменного',litres(conditionResource(v.durability))+' / '+litres(filterCapacityMl))

  if(magazineSpec(v.definitionId))attr(magazineSpec(v.definitionId).clip?'Патроны в обойме':'Патроны в магазине',String(v.magRounds??0)+' / '+magazineSpec(v.definitionId).capacity)
  attr('Вес и объём',grams(weight(v))+' · '+litres(state.sizes[v.id].volumeMl))
  attr('Длина и хват',comma(d.lengthMm/10)+' см · '+(d.hands===2?'две руки':'одна рука'))
  if(d.capacityMl){
   const occupied=v.contents.reduce((sum,id)=>sum+(state.sizes[id]?.volumeMl??0),0)
   attr('Вместимость',litres(occupied)+' / '+litres(d.capacityMl)+(v.sealed?' · закрыто':''))
   if(v.storage?.wall)attr('Нагрузка полки',grams(Math.max(0,weight(v)-d.massG))+' / 25 кг')
  }
  if(d.id===cartId){attr('Нагрузка тележки',grams(Math.max(0,weight(v)-d.massG))+' / 70 кг');attr('Ход с тележкой',Math.round(cartSpeedFactor(v.durability)*100)+'% от исправной',v.durability<75)}
  if(v.ration)attr('Порции',v.ration+' / 2 · +24 сытости каждая')
  const bedBase=root.bedYaw!==undefined?state.items.find(x=>x.parent===root.id&&isBedBase(x.definitionId)):undefined
  const bedding=bedBase&&isBedBase(bedBase.definitionId)?{kind:bedBase.definitionId,yaw:root.bedYaw!,blanket:root.contents.some(id=>items.get(id)?.definitionId==='camp_14'),pillow:root.contents.some(id=>items.get(id)?.definitionId==='home_02')}:undefined
  if(d.id==='home_11'&&v.storage?.kind==='board'||d.id==='camp_16'&&v.bound==='mounted-camp-stakes'){
   const camp=d.id==='camp_16'
   const claim=state.baseClaims?.boards[v.id],own=claim?.own===true,label=claim?.role==='main'?'Главная база':'Пост'
   detail.append(node('p',label+' · '+(camp?(own?'Ваши колышки':'Колышки другого владельца')+'. Граница не является стеной и не запирает вещи.':(own?'Ваша доска':'Доска другого владельца')+'. Право регистрации не закрывает двери и не делает стены неуязвимыми.'),'hint'))
   if(camp&&claim?.camp)detail.append(node('p',(claim.camp.tent&&claim.camp.crate?'Палатка и ящик на месте':'Лагерь неполный')+' · '+(!claim.camp.tent?'нет палатки ':'')+(!claim.camp.crate?'нет ящика':''),'hint'))
   const blocked=own?'':camp?'Только владелец колышков':'Только владелец доски',inspect=button(camp?'Проверить палатку, ящик и проход':'Проверить спальные места, выход и запас воды',()=>act('UseItem',{option:'base-inspect'}),'full primary');inspect.id='kitUse';inspect.disabled=!own;detail.append(contextControl(inspect,'primary',true,'',blocked))
   const release=button(camp?'Снять колышки лагеря · 2,5 с':'Снять доску убежища · 2,5 с',()=>act('UseItem',{option:'base-release'}),'full secondary');release.dataset.baseClaim='release';const releaseReason=blocked||claim?.releaseBlocked||(!state.items.some(t=>t.definitionId==='tools_01'&&t.durability>0&&rootFor(t).owner)||state.carry.hands>=2?'Нужны молоток и свободная рука':'');release.disabled=!!releaseReason;detail.append(contextControl(release,'base-release',true,'',releaseReason));if(releaseReason)detail.append(node('p',releaseReason,'hint'))
   for(const text of state.alerts.slice(-2))detail.append(node('div',hint(text),'hint'));detail.scrollTop=y;return
  }
  if(self&&['home_11','camp_16'].includes(d.id)){
   const claims=state.baseClaims,hammer=state.items.some(t=>t.definitionId==='tools_01'&&t.durability>0&&rootFor(t).owner),common=!hammer?'Нужен обычный молоток':state.carry.hands>=2?'Освободите руку':''
   detail.append(node('p',d.id==='camp_16'?'Лагерь: поставленный ящик 65 л и развёрнутая палатка рядом. Подойдите к углу открытого места вдали от дорог, зданий, воды и общих мест.':'Постоянное убежище: доступная закрываемая спальня с настоящей постелью, проход наружу и свободная стена. Общее место появления и сюжетные здания нельзя присваивать.','hint'))
   const mainReason=common||(claims?.main?'Главная база уже назначена':''),main=button('Назначить главную базу · 4 с',()=>act('UseItem',{option:'base-main'}),'full secondary');main.dataset.baseClaim='main';main.disabled=!!mainReason;detail.append(contextControl(main,'base-main',true,'',mainReason))
   const postReason=common||(!claims?.ownMain?'Сначала назначьте свою главную базу':(claims.posts>=2?'Оба поста уже назначены':'')),post=button('Назначить пост · 4 с',()=>act('UseItem',{option:'base-post'}),'full secondary');post.dataset.baseClaim='post';post.disabled=!!postReason;detail.append(contextControl(post,'base-post',true,'',postReason));if(mainReason||postReason)detail.append(node('p',[mainReason,postReason].filter(Boolean).join(' · '),'hint'))
  }
  if(bedding){attr('Восстановление сна',Math.round(bedComfort(bedding)*100)+'% от обычной кровати');attr('Тепло при сне',comma(bedWarmth(bedding)));attr('Принадлежности',(bedding.blanket?'Плед':'Без пледа')+' · '+(bedding.pillow?'Подушка':'Без подушки'))}
  if(root.tentYaw!==undefined&&d.id==='camp_01')attr('Укрытие','Развёрнуто · общая защита от дождя')
  if(d.liquidMl&&!v.ration)attr('Тара',litres(v.fluid?.ml??0)+' / '+litres(d.liquidMl))
  if(root.rain&&d.id==='camp_07'){attr('Дождесбор',litres(v.fluid?.ml??0)+' / 10 л');attr('Источник','Открытое ведро на улице')}
  if(d.id==='camp_15'){attr('Каркас',v.rainFrame?(root.rain?'Развёрнут · 2 м²':'Сложен · тот же бак'):'Нужно собрать 2 м²');if(v.rainFrame){attr('Засор решётки',Math.round(v.rainFrame.dirt)+'%',v.rainFrame.dirt>40);attr('Перелив всего',litres(v.rainFrame.overflowMl));attr('Дождесбор',litres(v.fluid?.ml??0)+' / 80 л')}}
  if(cookedSolid(v))attr('Температура',hotMealReady(v)?'Горячее · общий ужин':'Остыло · без бонуса морали')
  if(v.fluid)attr('Качество',Math.round(v.fluid.quality)+'% · '+Math.round(v.fluid.tempC)+' °C',v.fluid.quality<80)
  attr('Прочность',Math.floor(v.durability)+' / '+(v.maxDurability??100)+'%',v.durability<35)
  if(d.charge||v.charge)attr(d.detail?.charges?'Дозы':'Заряд',Math.floor(v.charge)+(d.detail?.charges?'':d.id==='power_05'?' Вт·ч':'%'))
  const protection=thermalItem(d.id)
  if(protection){attr('Тепло',String(protection.warmth));if(protection.rain)attr('Защита от дождя',Math.round(protection.rain*100)+'%');if(protection.wind)attr('Защита от ветра',Math.round(protection.wind*100)+'%')}
  if(v.dirt||v.wet)attr('Грязь и влага',Math.round(v.dirt*10)/10+'% · '+Math.round(v.wet*10)/10+'%')
  if(v.preserved==='dried')attr('Обработка','Сухой запас · до '+driedHours+' ч без охлаждения')
  if(lifeOf(v))attr('Срок',freshness(v)==='spoiled'?'Испорчено':(freshness(v)==='warning'?'Запах · ':'')+comma(remaining(v))+' ч',freshness(v)!=='fresh')
  if(v.keyOwner)attr('Замок',v.keyOwner==='van'?'Фургон':roadKeyLabel(v.keyOwner)??(v.keyOwner.endsWith('/flat')?'Квартира':'Дежурная смена'))
  const reference=items.get(compare)
  if(reference&&reference.id!==v.id){
   attr('Сравнить с',name(reference))
   const delta=weight(v)-weight(reference)
   attr('Разница веса',(delta>0?'+':'')+grams(delta))
   attr('Разница объёма',(d.volumeMl*v.count-definition(reference.definitionId).volumeMl*reference.count)+' мл')
  }
  if(d.id==='power_16'&&root.solar){
   const panel=root.solar,connected=panel.wh!==undefined,free=state.carry.hands<1,heading=node('div','Дневная мощность '+Math.round(panel.watts)+' / '+solarMaxW+' Вт','sectionHead');heading.dataset.solarWatts=String(Math.round(panel.watts));detail.append(heading);
   const charge=node('div',connected?'Накопитель '+Math.floor(panel.wh!)+' / '+solarCapacityWh+' Вт·ч':'Накопитель не подключён','hint');charge.dataset.solarWh=connected?String(Math.floor(panel.wh!)):'none';detail.append(charge);
   const donors=state.items.filter(t=>t.definitionId==='power_05'&&!!rootFor(t).owner&&t.durability>0&&!t.bound&&!t.active&&t.charge<=solarCapacityWh);
   if(connected){const detach=button('Отсоединить блок · 1,8 с',()=>act('UseItem',{option:'solar-detach'}),'full primary');detach.dataset.solarAction='detach';detach.disabled=!free;detail.append(contextControl(detach,'solar-detach',true,'',detach.disabled?'Освободите обе руки':''))}
   else{const donor=options(donors.length?donors.map(t=>[t.id,name(t)+' · '+Math.floor(t.charge)+' Вт·ч'] as [string,string]):[['','Нет совместимого блока']],'solarBlock','Резервный блок');const chosen=solarSelection?.panel===v.id&&donors.find(t=>t.id===solarSelection!.block)||donors.find(t=>rootFor(t).kind==='hands')||donors[0];donor.value=chosen?.id??'';donor.disabled=!donors.length;detail.append(donor);const connect=button('Подключить блок · 2 с',()=>{const t=items.get(donor.value);if(t)act('UseItem',{option:'solar-attach',other:ref(t)})},'full primary');connect.dataset.solarAction='attach';const note=node('div','','hint');const update=()=>{solarSelection={panel:v.id,block:donor.value};const t=items.get(donor.value),blocked=!t?'Нужен ваш резервный блок':!free&&rootFor(t).kind!=='hands'?'Освободите обе руки':'';connect.disabled=!!blocked;connect.title=blocked;note.textContent=blocked};donor.onchange=update;update();detail.append(contextControl(connect,'solar-attach',true,'#solarBlock',connect.title),note)}
   const clean=button('Очистить стекло · 2,5 с',()=>act('UseItem',{option:'solar-clean'}),'full secondary');clean.dataset.solarAction='clean';clean.disabled=state.carry.hands>=2||v.dirt+panel.snow<=.01;detail.append(contextControl(clean,'solar-clean',true,'',clean.disabled?'Чистое стекло или руки заняты':''));
   const fold=button('Сложить модуль · 3 с',()=>act('UseItem',{option:'solar-fold'}),'full secondary');fold.dataset.solarAction='fold';fold.disabled=connected||!free;detail.append(contextControl(fold,'solar-fold',true,'',connected?'Сначала отсоедините блок':'Освободите обе руки'));
   attr('Тень',Math.round(panel.shade*100)+'%');attr('Погода',Math.round(panel.cloud*100)+'% · осадки');attr('Снег на стекле',Math.round(panel.snow)+'%');attr('Потери при заряде','10%');detail.append(stats,node('p','Модуль заряжает только подключённый физический блок. Ночью выработка нулевая. Чтобы переставить, отсоедините блок и сложите модуль.','hint'));for(const t of state.alerts.slice(-2))detail.append(node('div',hint(t),'hint'));detail.scrollTop=y;return
  }
  if(self&&d.id==='power_16'&&state.solarDeploy){const deploy=button('Развернуть модуль · 4 с',()=>act('UseItem',{option:'solar-deploy'}),'full primary');deploy.id='kitUse';deploy.dataset.solarAction='deploy';deploy.disabled=v.durability<=0||state.carry.hands>=1&&root.kind!=='hands';detail.append(contextControl(deploy,'solar-deploy',true,'',deploy.disabled?'Нужны целый модуль и обе руки':''),node('p','Нужна открытая площадка снаружи вдали от дверей и проезда. После установки подключите отдельный резервный блок.','hint'),stats);detail.append(button('На землю',()=>act('Drop',{count:1}),'full secondary'));detail.scrollTop=y;return}
  if(!filterWork){detail.append(stats);for(const tip of state.sizes[v.id].info??[])detail.append(node('div',hint(tip),'hint'))}
  const exchange=(label:string)=>{
   if(!trade)return
   const entry=state.roots.find(b=>b.kind==='market');if(!entry)return
   // Capture the narrowed immutable row and quote for nested callbacks.
   const rowItem=v,basis=trade,marketEntry=entry
   const selection=tradeSelection?.id===rowItem.id?tradeSelection:tradeSelection={id:rowItem.id,value:'1'}
   if(rowItem.count===1&&selection.value!=='1'){selection.value='1';confirm=''}
   const section=node('section','','tradeOffer'),caption=node('label','Количество для обмена');caption.htmlFor='kitTradeCount'
   const count=node('input');count.id='kitTradeCount';count.type='number';count.min='1';count.max=String(rowItem.count);count.step='1';count.value=selection.value
   count.setAttribute('aria-label','Количество для обмена');count.disabled=rowItem.count===1||!!basis.blocked
   const summary=node('div','','hint');summary.id='kitTradeTotal';summary.setAttribute('aria-live','polite')
   const row=node('div','','bind'),all=button('Все '+rowItem.count,()=>{count.value=String(rowItem.count);select()},'');all.id='kitTradeAll';all.disabled=rowItem.count===1||!!basis.blocked
   row.append(count,all)
   const offer=button('',()=>{
    const choice=preview();if(choice.why||queue||current?.work)return
    if(confirm!==choice.token){confirm=choice.token;paintOffer();return}
    // The existing revisioned command is still authoritative. A stale offer
    // is never silently confirmed at a newly recomputed price or amount.
    act('Trade',{count:choice.amount,to:ref(marketEntry),option:String(choice.total)})
    tradeSelection=undefined;offer.disabled=true;offer.textContent='Обмен…'
   },'full '+(basis.buy?'primary':'secondary'));offer.id='kitTrade'
   const add=button('',()=>{const q=preview();if(!q.valid||basis.blocked||queue||current?.work||basket.size>=basketLimit&&!basket.has(rowItem.id))return
    basket.set(rowItem.id,{count:q.amount,buy:basis.buy,label:name(rowItem)});confirm='';basketShortcut();paintOffer()
   },'full secondary');add.id='kitBasketAdd'
   const basketHint=node('small','','hint');basketHint.hidden=true
   function preview(){
    const amount=Number(selection.value),valid=Number.isSafeInteger(amount)&&amount>=1&&amount<=rowItem.count,total=valid?quoteAmount(basis,amount):0
    const cash=basis.buy?state.money:state.trader??0
    const why=basis.blocked?reason(basis.blocked):!valid?'Укажите от 1 до '+rowItem.count+' шт.':total<=0?'Цена партии равна нулю':cash<total?basis.buy?'Не хватает ваших очков':'У каравана не хватает очков':''
    const token='trade/'+JSON.stringify([rowItem.id,rowItem.rev,from.rev,marketEntry.id,marketEntry.rev,amount,total,basis.buy,state.money,state.trader])
    return {amount,valid,total,why,token}
   }
   function paintOffer(){
    const q=preview(),confirmed=confirm===q.token
    if(confirm.startsWith('trade/')&&!confirmed)confirm=''
    const title=label+' · '+(q.valid?q.amount+' шт. · '+q.total+' очк.':'выберите количество')
    offer.textContent=confirmed?'Подтвердить · '+title:title
    offer.disabled=!!q.why||!!queue||!!state.work
    summary.textContent=(q.valid?(confirmed?'Подтвердите ещё раз · ':'Всего: ')+q.total+' очк. · Ваш баланс '+state.money+(q.why?'':' → '+(state.money+(basis.buy?-q.total:q.total)))+' · у каравана '+(state.trader??0)+(q.why?'':' → '+((state.trader??0)+(basis.buy?q.total:-q.total))):'Доступно: '+rowItem.count+' шт.')+(q.why?' · '+q.why:'')
    summary.classList.toggle('trouble',!!q.why)
    contextControl(offer,'trade',true,count.disabled?'#kitTrade':'#kitTradeCount',q.why,q.token,label)
    if(!q.why)delete offer.dataset.contextReason
    const full=basket.size>=basketLimit&&!basket.has(rowItem.id)
    add.textContent=(basket.has(rowItem.id)?'Изменить строку':'В сделку')+(q.valid?' · '+q.amount+' шт.':'')
    add.disabled=!q.valid||!!basis.blocked||full||!!queue||!!state.work
    add.title=full?'До '+basketLimit+' позиций':''
    basketHint.textContent=add.title;basketHint.hidden=!add.title
   }
   function select(){selection.value=count.value;confirm='';paintOffer()}
   count.oninput=select;count.onchange=select
   section.append(caption,row,summary,offer,add,basketHint)
   if(basis.buy&&(basis.holdUntil!==undefined||basis.reserveUntil!==undefined||basis.reserveReason)){
    const held=basis.holdUntil!==undefined,why=basis.reserveReason?reason(basis.reserveReason):''
    const hold=button(held?'Снять бронь лота':'Бронь лота · '+rowItem.count+' шт.',()=>{act('MarketHold',{option:held?'cancel':'reserve'})},'full secondary');hold.id='kitMarketHold';hold.disabled=!!why||!!queue||!!state.work
    section.append(hold,node('small',why||(held?'Ваша бронь до следующего рейса':'До следующего рейса · без списания очков')+'. Цена при покупке текущая.','hint'))
   }
   detail.append(section);paintOffer()
  }
  if(trade?.buy){exchange('Купить');detail.scrollTop=y;return}
  const submitUse=()=>{
   const other=items.get($<HTMLSelectElement>('kitOther')?.value)
   act('UseItem',other?{other:ref(other)}:{})
  }
  if(bedding){
   const base=isBedBase(d.id),primary=button(base?'Собрать постель · 2,4 с':'Снять с постели',()=>act('UseItem',{option:base?'bed-fold':'bed-detach'}),'full primary');primary.id='kitUse';primary.disabled=state.carry.hands>(base?0:1);detail.append(contextControl(primary,'primary',true,'',primary.disabled?'Освободите руки':''))
   if(base){const sleep=button('Спать в постели · до 4 ч',()=>act('UseItem',{option:'bed-sleep'}),'full secondary');sleep.dataset.bedSleep='true';detail.append(contextControl(sleep,'sleep',true))}
   detail.append(node('p','Постель не защищает от дождя. Войдите в центр и спите при безопасных условиях. Для сборки или снятия принадлежностей освободите место.','hint'))
   for(const text of state.alerts.slice(-2))detail.append(node('div',hint(text),'hint'));detail.scrollTop=y;return
  }
  if(root.tentYaw!==undefined&&d.id==='camp_01'){
   const fold=button('Сложить палатку · 2,8 с',()=>act('UseItem',{option:'tent-fold'}),'full primary');fold.id='kitUse';fold.disabled=state.carry.hands>0;detail.append(contextControl(fold,'primary',true,'',fold.disabled?'Освободите руки':''))
   const sleep=button('Спать под тентом · до 4 ч',()=>act('UseItem',{option:'tent-sleep'}),'full secondary');sleep.dataset.tentSleep='true';detail.append(contextControl(sleep,'sleep',true),node('p','Войдите под тент, чтобы защититься от дождя и спать. Перед складыванием все должны выйти. Ткань не защищает от угроз.','hint'))
   for(const text of state.alerts.slice(-2))detail.append(node('div',hint(text),'hint'));detail.scrollTop=y;return
  }
  const beds=self&&isBedAccessory(d.id)?state.items.filter(b=>isBedBase(b.definitionId)&&rootFor(b).bedYaw!==undefined&&!rootFor(b).contents.some(id=>items.get(id)?.definitionId===d.id)):[]
  const addToBed=(target:Thing)=>button('Добавить к '+name(target),()=>act('UseItem',{option:'bed-add',other:ref(target)}),'full primary')
  const primary=self&&isBedAccessory(d.id)?beds.length?addToBed(beds[0]):button('Нужна свободная разложенная постель',()=>{},'full primary'):v.storage?.wall?button('Снять пустую полку · 2,5 с',()=>act('UseItem',{option:'unmount-storage'}),'full primary'):self?button(actionName(v)+' · '+seconds(state.sizes[v.id].useMs??actionMs(v)),submitUse,'full primary'):
   button(root.rain?(d.id==='camp_15'?'Сложить и забрать тот же бак':'Поднять ведро'):v.storage?.kind==='crate'?'Поднять ящик целиком':'Забрать',()=>act('Retrieve',{count:amount()}),'full primary')
  if(self&&isBedAccessory(d.id)){primary.disabled=!beds.length;for(const target of beds.slice(1))detail.append(contextControl(addToBed(target),'bed/'+target.id,true,'','',String(target.rev)));detail.append(node('p','Одна физическая принадлежность каждого вида на постель.','hint'))}
  if(self&&isBedBase(d.id))detail.append(node('p','Разложите на свободном полу или под палаткой. Сон использует настоящую постель, без мгновенного бонуса.','hint'))
  if(self&&(d.action==='barter'||d.id===cartWheel||['camp_15','camp_16'].includes(d.id)))primary.hidden=true
  if(d.id===cartId){
   const jump=(recipe:RecipeId)=>{craftTarget=v.id;change(3);choose(recipe,true)}
   if(cartFloor(v,root)){
    if(cartRepairable(v))detail.append(button('Ремонт тележки · ремесло',()=>jump('cartRepair'),'full secondary'))
    if(cartDonor(v))detail.append(button('Снять колесо · ремесло',()=>jump('cartDonor'),'full secondary'))
   }else detail.append(node('p','Для ремонта или разбора оставьте тележку на земле.','hint'))
  }
  if(d.id===cartWheel)detail.append(node('p','Запчасть для ремонта складной тележки. Состояние колеса ограничивает результат.','hint'))
  if(self&&d.id==='camp_01')detail.append(node('p','Разворачивается на свободной площадке снаружи. Общая крыша для отдыха и сна, не одноразовое пополнение сил.','hint'))
  if(d.id==='camp_15'){
   if(!v.rainFrame&&!self&&root.kind==='ground'&&!v.fluid){detail.append(button('Собрать дождесборник · ремесло',()=>{craftTarget=v.id;change(3);choose('rainFrame',true)},'full secondary'))}
   if(!v.rainFrame&&self)detail.append(node('p','Положите пустой бак на землю, затем соберите каркас 2 м².','hint'))
   if(v.rainFrame&&!root.rain){const deploy=button('Развернуть сборник · 4 с',()=>act('UseItem',{option:'collect-large-rain'}),'full secondary');deploy.dataset.largeRain='deploy';detail.append(contextControl(deploy,'large-rain-deploy',true),node('p','Нужна свободная площадка 2 м² снаружи, вдали от дверей и дорог.','hint'))}
   if(v.rainFrame&&root.rain){const clean=button('Очистить решётку · 2,5 с',()=>act('UseItem',{option:'rain-clean'}),'full secondary');clean.dataset.largeRain='clean';clean.disabled=v.rainFrame.dirt<=0||state.carry.hands>=2;detail.append(contextControl(clean,'large-rain-clean',true,'',clean.disabled?'Решётка чистая или руки заняты':''),node('p','Дождь пополняет до 80 л технической воды; на 1 мм чистая решётка собирает 1,6 л. Очистка решётки не делает воду питьевой; сначала перелейте воду в переносную тару для обработки.','hint'))
    const vessels=state.items.filter(x=>x.id!==v.id&&!!rootFor(x).owner&&definition(x.definitionId).liquidMl>0&&definition(x.definitionId).id!=='garage_07'&&(!x.fluid||x.fluid.type===v.fluid?.type)&&(x.fluid?.ml??0)<definition(x.definitionId).liquidMl)
    for(const to of vessels.slice(0,4)){const ml=Math.min(5000,v.fluid?.ml??0,definition(to.definitionId).liquidMl-(to.fluid?.ml??0));if(!ml)continue;const pour=button('Налить в '+name(to)+' · '+ml+' мл',()=>act('Pour',{count:ml,other:ref(to)}),'full secondary');pour.dataset.rainPour=to.id;detail.append(contextControl(pour,'large-rain-pour/'+to.id,false,'','',to.id+'@'+to.rev))}
    detail.append(node('p','Полный бак тяжёлый: перелейте воду, прежде чем переносить.','hint'))
   }
  }
  if(self&&d.id==='camp_07'){
   const collect=button('Поставить открытое ведро под дождь',()=>act('UseItem',{option:'collect-rain'}),'full secondary')
   collect.disabled=!!v.fluid&&v.fluid.type!=='drink_01';detail.append(contextControl(collect,'collect-rain',true,'',collect.disabled?'Сначала освободите ведро от другого содержимого':''),node('p',collect.disabled?'Сначала освободите ведро от другого содержимого.':'На свободном месте снаружи дождь постепенно наполнит это же ведро. Вода техническая.','hint'))
  }
  if(root.rain&&d.id==='camp_07'){
   detail.append(node('p',v.fluid?.ml?'Техническую воду можно перелить в свою тару и очистить в игре.':'Пусто · наполняется только во время дождя снаружи.','hint'))
   const to=state.items.find(x=>{const def=definition(x.definitionId);return x.id!==v.id&&!!rootFor(x).owner&&def.liquidMl>0&&def.id!=='garage_07'&&(!x.fluid||x.fluid.type===v.fluid?.type)&&(x.fluid?.ml??0)<def.liquidMl})
   if(to&&v.fluid?.ml){const ml=Math.min(500,v.fluid.ml,definition(to.definitionId).liquidMl-(to.fluid?.ml??0));const pour=button('Налить в '+name(to)+' · '+ml+' мл',()=>act('Pour',{count:ml,other:ref(to)}),'full secondary');pour.dataset.rainPour=to.id;detail.append(contextControl(pour,'rain-pour',false,'','',to.id+'@'+to.rev))}
  }
  if(v.storage?.wall){
   const hasTool=state.items.some(t=>t.definitionId==='tools_02'&&t.durability>0&&rootFor(t).owner)
   const blocked=v.contents.length?'Сначала разгрузите полку.':state.carry.hands||!hasTool?'Освободите руки и возьмите отвёртку.':''
   primary.disabled=!!blocked;if(blocked)detail.append(node('p',blocked,'hint'))
  }
  primary.id='kitUse'
  if(filterWork){
   const replace=d.id==='camp_09'
   const targets=state.items.filter(t=>t.id!==v.id&&rootFor(t).kind!=='market'&&(replace?t.definitionId==='camp_08'&&!!rootFor(t).owner:!!t.fluid&&waterTypes.includes(t.fluid.type)&&t.fluid.quality<80))
   const why=(t:Thing|undefined)=>state.carry.hands>=2&&root.kind!=='hands'?'Освободите руки':filterReason(v,t,!!(t&&rootFor(t).rain))
   const preferred=filterSelection?.item===v.id&&targets.find(t=>t.id===filterSelection!.target)||targets.find(t=>!why(t))||targets[0]
   const label=node('label',replace?'Ваш фильтр':'Ёмкость с порцией');label.htmlFor='kitOther'
   const select=options(targets.length?targets.map(t=>[t.id,name(t)+' · '+litres(replace?filterRemaining(t):t.fluid!.ml)] as [string,string]):[['',replace?'Нет вашего фильтра':'Нет технической воды']],'kitOther',label.textContent!)
   select.disabled=!targets.length;select.value=preferred?preferred.id:''
   const note=node('div','','hint');note.id='kitFilterHint';note.setAttribute('aria-live','polite')
   const update=()=>{
    filterSelection={item:v.id,target:select.value}
    const target=items.get(select.value),reason=why(target)
    primary.textContent=reason?actionName(v):actionName(v)+' · '+seconds(filterDurationMs(v,target!))
    primary.disabled=!!reason||!!state.work||!!queue
    note.textContent=reason|| (replace?'Расходуется один реальный картридж · новый ресурс '+litres(conditionResource(v.durability)):'Порция '+litres(target!.fluid!.ml)+' · остаток после очистки '+litres(filterRemaining(v)-target!.fluid!.ml)+' · не двигайтесь во время фильтрации')
    note.classList.toggle('trouble',!!reason)
    contextControl(primary,'primary',true,'#kitOther',reason)
    if(!reason)delete primary.dataset.contextReason
   }
   // The work controls, not generic item statistics, belong above the
   // fold in the native scrollable action panel (including 800×600).
   const summary=node('div',(replace?'Ресурс сменного ':'Ресурс картриджа ')+litres(replace?conditionResource(v.durability):filterRemaining(v))+' / '+litres(filterCapacityMl)+(replace?'':' · 4 л / игровой час'),'hint')
   summary.id='kitFilterResource'
   select.onchange=update;detail.append(summary,label,select,primary,note);update()
   if(!replace)detail.append(node('p','Вручную — порция до 1 л. Большой бак и ведро не очищаются целиком: перелейте воду.','hint'))
   detail.append(stats);for(const tip of state.sizes[v.id].info??[])detail.append(node('div',hint(tip),'hint'))
  }else detail.append(contextControl(primary,'primary',!!v.storage?.wall||self&&isBedAccessory(d.id),'',primary.disabled?(v.storage?.wall?'Сначала разгрузите полку, освободите руки и возьмите отвёртку':'Нужна свободная разложенная постель'):''))
  const count=node('input')
  count.id='kitCount';count.type='number';count.min='1';count.max=String(v.count);count.value=String(v.count)
  count.setAttribute('aria-label','Количество для переноса')
  const amount=()=>Number(count.value)
  const bind=(...parts:HTMLElement[])=>{const row=node('div','','bind');row.append(...parts);detail.append(row)}
  const label=(title:string,id:string)=>{const e=node('label',title);e.htmlFor=id;detail.append(e)}
  if(v.count>1){
   label('Часть стопки','kitCount');count.value=String(v.count)
   const split=button('Разделить',()=>act('Split',{count:amount()===v.count?Math.ceil(v.count/2):amount()}),'')
   split.id='kitSplit';split.title='Укажите количество или разделите пополам'
   bind(count,contextControl(split,'split',true,'#kitCount'))
  }
  const same=state.items.find(x=>x.id!==v.id&&x.parent===v.parent&&compatible(x,v)&&x.count+v.count<=d.stack)
  if(same)detail.append(contextControl(button('Объединить стопки',()=>act('Combine',{other:ref(same)})),'combine',false,'','',same.id+'@'+same.rev))
  // Useful actions are close to the details, not lost among every possible
  // pocket. The same revisioned MoveItem command still validates server-side.
  const storage=state.items.filter(t=>t.id!==v.id&&t.id!==v.parent&&!v.storage?.wall&&t.storage&&!t.sealed&&t.parent===rootFor(t).id&&!rootFor(t).owner&&rootFor(t).object==='built-storage')
  if(storage.length){
   detail.append(node('div','Положить в ближайшее хранилище','sectionHead'))
   for(const t of storage){
    const td=definition(t.definitionId),occupied=t.contents.reduce((n,id)=>n+(state.sizes[id]?.volumeMl??0),0),space=Math.max(0,td.capacityMl-occupied)
    const kg=t.storage?.wall?Math.max(0,25000-(weight(t)-td.massG)):Infinity
    const fit=d.lengthMm>td.insideLength?0:Math.max(0,Math.min(v.count,Math.floor(space/Math.max(1,state.sizes[v.id].volumeMl/v.count)),Math.floor(kg/Math.max(1,weight(v)/v.count))))
    const label=t.storage?.kind==='crate'?'В ящик':'На полку'
    const put=button(label+' · '+litres(space)+' свободно'+(v.count>1&&fit?' · до '+fit+' шт.':fit?'':' · не влезает'),()=>act('MoveItem',{count:Math.min(amount(),fit),to:ref(t)}),'full secondary')
    put.disabled=!fit;put.dataset.store=t.id;detail.append(contextControl(put,'store/'+t.id,false,'',put.disabled?'Не помещается в выбранное хранилище':'',t.id+'@'+t.rev))
   }
  }
  const targets:[string,string][]=[]
  for(const b of state.roots){
   if(['overflow','market'].includes(b.kind))continue
   if(b.id!==from.id&&b.object!=='built-storage'&&b.object!=='base-board'&&!b.rain&&!b.solar&&b.tentYaw===undefined&&b.bedYaw===undefined&&!v.storage?.wall)targets.push([b.id,b.label])
   for(const t of state.items){
    const type=definition(t.definitionId)
    if(v.storage?.wall||t.id===v.id||t.id===v.parent||rootFor(t).id!==b.id||!type.capacityMl||t.sealed||type.accepts&&type.id!=='clinic_05')continue
    targets.push([t.id,name(t)+' · '+b.label])
   }
  }
  if(targets.length){
   label('Куда переместить','kitDest')
   const dest=options(targets,'kitDest','Куда переместить')
   bind(dest,contextControl(button('Перенести',()=>act('MoveItem',{count:amount(),to:ref((roots.get(dest.value)??items.get(dest.value))!)}),''),'move',true,'#kitDest'))
  }
  if(v.fluid){
   const vessels=state.items.filter(x=>x.id!==v.id&&definition(x.definitionId).liquidMl&&!x.ration&&rootFor(x).kind!=='market')
   if(vessels.length){
    label('Перелить в другую тару','kitPour')
    const into=options(vessels.map(x=>[x.id,name(x)+' · '+litres(x.fluid?.ml??0)]),'kitPour','Выберите тару')
    const ml=node('input');ml.type='number';ml.value=String(Math.min(v.fluid.ml,300));ml.min='1';ml.max=String(v.fluid.ml)
    ml.id='kitMl';ml.setAttribute('aria-label','Сколько миллилитров')
    detail.append(into)
    bind(ml,contextControl(button('Перелить, мл',()=>act('Pour',{count:Number(ml.value),other:ref(items.get(into.value)!)}),''),'pour',true,'#kitPour'))
   }
  }
  if(self){
   if(!isFilterSupply(d.id)&&['repair','dismantle','filter','boil','supplyCharge','wash','mend','diagnose','cleanTool','dry','cookTool','wipeTool','season','bake','measure'].includes(d.action)){
    const eligible=state.items.filter(x=>x.id!==v.id&&rootFor(x).kind!=='market')
    label('Цель действия','kitOther')
    bind(options([['','Автовыбор'],...eligible.map(x=>[x.id,name(x)] as [string,string])],'kitOther','Цель действия'))
   }
   if(d.liquidMl&&!v.ration){
    if(d.id!=='garage_07'&&(!v.fluid||v.fluid.type==='drink_01'))detail.append(contextControl(button('Набрать из крана',()=>act('Refill')),'refill',true))
    if(fuelNearby().some(s=>s.kinds.petrol)&&(d.id==='garage_07'||d.id==='camp_07')&&(!v.fluid||v.fluid.type==='garage_08')&&(v.fluid?.ml??0)<d.liquidMl)
     detail.append(contextControl(button('АЗС · набрать бензин',()=>act('Refill',{option:'station-petrol'})),'station-petrol'))
    if(fuelNearby().some(s=>s.kinds.diesel)&&(d.id==='garage_07'||d.id==='camp_07')&&(!v.fluid||v.fluid.type==='garage_09')&&(v.fluid?.ml??0)<d.liquidMl)
     detail.append(contextControl(button('АЗС · набрать дизель',()=>act('Refill',{option:'station-diesel'})),'station-diesel'))
   }
   if(d.tag==='ranged')detail.append(contextControl(button('Разрядить',()=>act('UseItem',{option:'empty'})),'unload',true))
   if(magazineSpec(v.definitionId)){
    const spec=magazineSpec(v.definitionId),room=spec.capacity-(v.magRounds??0)
    if(room){
     label('Сколько патронов вложить','kitMagCount')
     const amount=node('input');amount.id='kitMagCount';amount.type='number';amount.min='1';amount.max=String(room);amount.value=String(room)
     amount.setAttribute('aria-label','Количество патронов для снаряжения')
     bind(amount,contextControl(button(spec.clip?'Снарядить обойму':'Снарядить магазин',()=>act('UseItem',{option:'pack-magazine',count:Number(amount.value)}),''),'pack-magazine',true,'#kitMagCount'))
    }
    if(v.magRounds)detail.append(contextControl(button('Извлечь патроны',()=>act('UseItem',{option:'unpack-magazine'})),'unpack-magazine',true))
   }
   if(d.tag==='fresh'&&freshness(v)==='spoiled')detail.append(contextControl(button('В компост',()=>act('UseItem',{option:'compost'})),'compost',true))
   exchange('Продать')
   detail.append(contextControl(button('На землю',()=>act('Drop',{count:amount()}),'full secondary'),'drop',v.count>1,v.count>1?'#kitCount':''))
  }
  bind(contextControl(button(state.pinned.includes(v.id)?'★ Снять':'☆ Важное',()=>act('Pin'),''),'pin'),
   contextControl(button(compare===v.id?'Отменить сравнение':'Сравнить',()=>{compare=compare===v.id?'':v.id;details()},''),'compare',true))
  if(self&&d.id!==cartId&&d.id!==cartWheel&&d.id!=='camp_16'&&!v.contents.length&&!v.magRounds&&!v.fluid&&!['salvage','fresh','snack','pantry','cans'].includes(d.tag)&&d.massG>=40){
   const key='scrap/'+v.id
   detail.append(contextControl(button(confirm===key?'Подтвердить разбор':'Разобрать вещь',()=>{
    if(confirm!==key){confirm=key;details();return}
    act('Salvage')
   },'full danger'),'salvage',true))
  }
  for(const text of state.alerts.slice(-2))detail.append(node('div',hint(text),'hint'))
  detail.scrollTop=y
 }
 for(const [i,b] of buttons.entries())b.onclick=()=>change(i)
 find.oninput=()=>paint();sort.onchange=()=>paint()
 $('kitClose').onclick=()=>{rememberPin(0,false);pinned[0]=hovered[0]=false;expanded[0]=false;syncRails();if(!expanded[1])close(true)}
 $('kitDetailClose').onclick=()=>{if(page===3)change(0);else{inspector.hidden=true;if(basketMode){basketMode=false;confirm='';basketShortcut()}};for(let i=0;i<2;i++)if(!hovered[i]&&!pinned[i])deferCollapse(i)}
 $('kitNearClose').onclick=()=>{rememberPin(1,false);pinned[1]=hovered[1]=false;expanded[1]=false;syncRails();if(!expanded[0])close(false)}
 function key(e:KeyboardEvent){
  if(!shown())return false
  if(popup.shown())return popup.key(e)
  if(e.ctrlKey||e.altKey||e.metaKey)return false
  if(e.code==='ContextMenu'||e.shiftKey&&e.code==='F10'){
   const anchor=document.activeElement as HTMLElement|null
   const id=anchor?.dataset.id??anchor?.dataset.gear
   if(anchor&&id&&items.has(id)&&el.contains(anchor)){const r=anchor.getBoundingClientRect();openItemContext(id,anchor,{x:r.left+r.width/2,y:r.bottom});return true}
  }
  if(e.code==='Escape'){
   if(queue||current?.work)send({key:'Escape',x:0,y:0})
   else close()
   return true
  }
  const target=document.activeElement
  if(target?.tagName==='INPUT'||target?.tagName==='SELECT')return false
  if(e.code===toggleCode()){close();return true}
  const [previous,next]=sectionCodes()
  if(e.code===previous||e.code===next){change(page+(e.code===previous?-1:1));return true}
  if(e.code==='Slash'){find.focus();return true}
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
   if(order.length){
    const currentRow=el.querySelector<HTMLElement>('[data-id="'+CSS.escape(focus)+'"]'),origin=currentRow?.getBoundingClientRect()
    const dx=e.code==='ArrowLeft'?-1:e.code==='ArrowRight'?1:0,dy=e.code==='ArrowUp'?-1:e.code==='ArrowDown'?1:0
    let targetId='',best=Infinity
    if(origin)for(const row of el.querySelectorAll<HTMLElement>('[data-id]')){
     if(row===currentRow)continue
     const r=row.getBoundingClientRect(),x=r.x+r.width/2-origin.x-origin.width/2,y=r.y+r.height/2-origin.y-origin.height/2
     const forward=x*dx+y*dy,side=Math.abs(x*dy-y*dx)
     if(forward>8&&side<Math.max(90,origin.width*.75)&&forward+side*3<best){best=forward+side*3;targetId=row.dataset.id!}
    }
    const i=order.indexOf(focus)
    choose(targetId||order[(i+((dx||dy)<0?-1:1)+order.length)%order.length],true)
    const next=el.querySelector<HTMLElement>('[data-id="'+CSS.escape(focus)+'"]')
    next?.focus({preventScroll:true});next?.scrollIntoView({block:'nearest'})
   }
   return true
  }
  if(e.code==='Enter'&&(!target||target.tagName!=='BUTTON'||el.contains(target)&&target.hasAttribute('data-id'))){
   ;($('kitUse')??list.querySelector<HTMLButtonElement>('[data-search]'))?.click();return true
  }
  if(e.code==='KeyD'&&$('kitSplit')){$('kitSplit').click();return true}
  if(e.code==='KeyT'&&$('kitDest')){$('kitDest').focus();return true}
  return false
 }
 function receive(snapshot:InventoryView){
  if(!shown())return
  const stamp=JSON.stringify([snapshot.rev,snapshot.pinned,snapshot.personal,snapshot.contacts,snapshot.money,snapshot.trader,snapshot.craftHeat,snapshot.craftCooking,snapshot.craftPower,
   snapshot.roots.map(r=>[r.id,r.rev]),snapshot.items.map(v=>[v.id,v.rev])])
  // Comparing the selected quote against the previous snapshot avoids a
  // redundant DOM rebuild merely because the user just selected a row.
  const quoteChanged=JSON.stringify(current?.quotes?.[focus])!==JSON.stringify(snapshot.quotes?.[focus])||[...basket.keys()].some(id=>JSON.stringify(current?.quotes?.[id])!==JSON.stringify(snapshot.quotes?.[id]))
  const comparison=(v:InventoryView|undefined)=>v?.sizes[focus]?.info?.find(line=>line.startsWith('Механика 3 ·'))
  const insightChanged=comparison(current)!==comparison(snapshot)
  const opening=!current
  current=snapshot
  roots=new Map(snapshot.roots.map(r=>[r.id,r]))
  items=new Map(snapshot.items.map(v=>[v.id,v]))
  if(popup.shown()&&contextToken&&!sameItemContext(contextToken,itemContextToken(snapshot,contextToken.id))){popup.close(false);message('Предмет или отделение изменились · откройте меню снова',true)}
  if(stamp===fingerprint&&!quoteChanged&&!insightChanged){refreshContext();return}
  fingerprint=stamp
  if(dragged){deferPaint=true;return}
  const active=document.activeElement as HTMLElement|undefined,quickFocus=active?.dataset.store,focusPrimary=active?.id==='kitUse',tradeFocus=['kitTradeCount','kitTradeAll','kitTrade','kitBasketAdd','kitBasketCommit','kitBasketClear','kitMarketHold'].includes(active?.id??'')?active?.id:undefined
  paint()
  refreshContext()
  if(tradeFocus&&!popup.shown())detail.querySelector<HTMLElement>('#'+tradeFocus+':enabled')?.focus({preventScroll:true})
  else if(quickFocus&&!popup.shown())detail.querySelector<HTMLButtonElement>('[data-store="'+CSS.escape(quickFocus)+'"]:enabled')?.focus({preventScroll:true})
  else if(focusPrimary&&!popup.shown())detail.querySelector<HTMLButtonElement>('#kitUse:enabled')?.focus({preventScroll:true})
  if(opening)list.scrollTop=scroll[page]
 }
 function receipt(r:Receipt){
  if(queue&&queue!==r.commandId)return
  if(basketPending===r.commandId){basketPending='';if(r.code==='OK'){basket.clear();basketShortcut()}}
  pending='';queue=''
  if(!shown())return
  message(r.message,r.code!=='OK')
  if(r.itemId&&page!==3)focus=r.itemId
  fingerprint=''
  el.querySelector('.pending')?.classList.remove('pending')
  for(let i=0;i<2;i++)if(!pinned[i]&&!hovered[i])deferCollapse(i)
 }
 function update(hp:number,t:number,attacked:boolean){
  if(!shown())return
  if(attacked||hp<lastHealth-1){close(true);return}
  lastHealth=hp
  const j=current?.work
  work.hidden=!j
  if(j){
   work.style.setProperty('--done',Math.min(100,(t-j.start)/Math.max(1,j.until-j.start)*100)+'%')
   work.textContent=j.label+' · '+seconds(Math.max(0,j.until-t)*50)
  }
 }
 return {open,close,shown,key,receive,receipt,update,refreshBindings,fieldBlocked,interactionActive,dock:dockState,contextShown:popup.shown,quick:(type:Operation,from:Revision,fields:Partial<Request>={})=>!shown()?submit(type,from,fields,true):undefined,reset:()=>{dockActive=false;close();syncRails();sequence=0;queue=''}}
}
