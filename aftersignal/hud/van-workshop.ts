import type {InventoryView,Operation,Receipt,Request,Revision,Thing} from '../inventory/model.ts'
import type {WorkshopRow} from '../inventory/van-workshop-view.ts'
import {definition} from '../inventory/catalog.ts'
import {vanWindowLook,type VanWindowsRead} from '../worldgen/van-windows.ts'
import {frontServicePrice} from '../worldgen/van-body.ts'
import {engineServicePrice} from '../worldgen/van-oil.ts'
import {paintVehicle} from '../worldgen/vehicle-art.ts'
import {canOpenVanWorkshop} from '../inventory/van-workshop-view.ts'
import type {World} from '../sim.ts'

type Quick=(type:Operation,from:Revision,fields:Partial<Request>)=>string|undefined
type Diagnose=(op:string)=>boolean
const el=<K extends keyof HTMLElementTagNameMap>(tag:K,text='',cls='')=>{
 const n=document.createElement(tag);n.textContent=text;n.className=cls;return n
}
const button=(label:string,fn:()=>void,cls='')=>{const b=el('button',label,cls);b.type='button';b.onclick=fn;return b}
const litres=(ml:number)=>ml<1000?Math.floor(ml)+' мл':(ml/1000).toFixed(2).replace('.',',').replace(/0$/,'')+' л'
const ratio=(row:WorkshopRow)=>row.value===undefined?undefined:row.kind==='fluid'?Math.round(row.value/(row.maximum??1)*100):row.value
const level=(row:WorkshopRow)=>{const v=ratio(row);return v===undefined?'unknown':row.kind==='body'?(v<50?'bad':v<95?'warn':'ok'):v<20?'bad':v<45?'warn':'ok'}
function value(row:WorkshopRow){
 if(row.value===undefined)return 'Неизвестно'
 return row.kind==='fluid'?litres(row.value)+' / '+litres(row.maximum!):row.value+'%'
}
const markers=[
 ['front-body','КЗ',79,8],['auto_01','АКБ',36,27],['auto_04','СТ',63,36],['auto_05','РД',50,15],['auto_03','РМ',28,11],['engine','ДВ',50,57],['auto_08','МФ',75,49],
 ['auto_11','ТК',8,53],['wheel-fl','ПЛ',8,28],['wheel-fr','ПП',92,32],['wheel-rl','ЗЛ',8,75],['wheel-rr','ЗП',92,75],['garage_08','Б',50,79],['garage_10','М',25,46],['garage_11','ОЖ',76,22]
] as const
/** A technical plan matching the native 4.8×2.08 m van proportions; four real wheel slots and a single system brake kit. Marker geometry
 * is schematic. Thumbnail is rendered with the actual in-game model. */
const planArt='<svg viewBox="0 0 160 236" aria-hidden="true"><g fill="none" stroke="#405950" stroke-width=".7"><path d="M15 10h130v216H15z M80 8v216" stroke-dasharray="3 4"/></g><g stroke="#34443f" stroke-width="2"><rect x="30" y="44" width="16" height="36" rx="4" fill="#252e2b"/><rect x="114" y="44" width="16" height="36" rx="4" fill="#252e2b"/><rect x="30" y="156" width="16" height="36" rx="4" fill="#252e2b"/><rect x="114" y="156" width="16" height="36" rx="4" fill="#252e2b"/><path d="M51 19 109 19 120 31 122 207 111 217 49 217 38 207 40 31z" fill="#8c9a8b"/><path d="M55 20h50l9 10v13H46V30z" fill="#b9c2ae"/><path d="M45 46h70l-5 22H50z" fill="#45646a"/><path d="M51 73h58v111H51z" fill="#9da894"/><path d="M50 187h60l5 20H45z" fill="#697a70"/><path d="M80 189v17M42 82h8M110 82h8M47 25h16M97 25h16M47 210h12M101 210h12" stroke="#d8ccb0" stroke-linecap="round"/><path d="M54 79h52v100H54z M46 70v113M114 70v113" fill="none" stroke="#596f61" stroke-width="1.5"/></g><path d="M80 14v-8m-5 5 5-5 5 5" fill="none" stroke="#dabe82" stroke-width="2"/></svg>'
export function vanWorkshopPanel(send:(packet:object)=>void,quick:Quick,diagnose:Diagnose){
 const popup=document.getElementById('vanWorkshop')!
 const title=el('h2','Механика фургона');title.id='vehicleTitle'
 const header=el('header');const lead=el('div');lead.append(el('small','МАСТЕРСКАЯ · КАПОТ'),title)
 const engine=el('div','','engine')
 const closeButton=button('×',()=>close(true),'close');closeButton.setAttribute('aria-label','Закрыть капот')
 header.append(lead,engine,closeButton)
 const shell=el('div','','vehicle-shell'),sketch=el('div','','sketch'),sprite=document.createElement('canvas');sprite.width=172;sprite.height=104;sprite.setAttribute('aria-label','Фургон из игры');sprite.style.width='100%'
 // The miniature uses exactly the same mesh, palette, and cached render as the world.
 const g=sprite.getContext('2d');let miniBand=''
 function mini(condition=100,windows?:VanWindowsRead){const band=(condition<80?2:condition<95?1:0)+':'+vanWindowLook(windows?.left)+':'+vanWindowLook(windows?.right);if(!g||band===miniBand)return;miniBand=band;g.clearRect(0,0,sprite.width,sprite.height);paintVehicle(g,86,73,13,0,{powered:false,yaw:-.4,frontBody:condition,windows})}
 mini()
 const figure=el('figure');figure.innerHTML=planArt
 const pinLayer=el('div','','pins');figure.append(pinLayer)
 sketch.append(sprite,el('small','ПЕРЕД / КАПОТ ↑','nose'),figure,el('small','Условная схема узлов','schematic'))
 const readout=el('div','','readout'),list=el('div','','part-list');list.setAttribute('aria-label','Состояние узлов')
 const detail=el('div','','vehicle-detail'),info=el('div','','vehicle-info'),commands=el('div','','vehicle-commands')
 detail.append(info,commands);readout.append(list,detail);shell.append(sketch,readout)
 const footer=el('footer','','vehicle-footer'),progress=el('progress'),feedback=el('span','','feedback');feedback.setAttribute('role','status');progress.max=1;progress.hidden=true
 footer.append(feedback,progress,el('small','Esc · закрыть • Мир не ставится на паузу'))
 popup.append(header,shell,footer)
 let view:InventoryView|undefined,key='auto_01',pending='',busy=false,stamp='',hint='',wasHealth=0,awaitStart=0,openedAt=0
 const shown=()=>!popup.hidden
 function close(cancel=false){
  if(!shown())return
  if(cancel&&(busy||pending))send({key:'Escape',x:0,y:0})
  popup.hidden=true;send({type:'Inventory',open:false});view=undefined;pending='';stamp='';busy=false;hint='';awaitStart=0
 }
 closeButton.onclick=()=>close(true)
 function open(hp:number){
  if(shown())return
  view=undefined;pending='';busy=false;stamp='';wasHealth=hp;awaitStart=0;openedAt=performance.now();hint='Читаем установленные узлы…';popup.hidden=false;list.replaceChildren();info.replaceChildren();commands.replaceChildren();pinLayer.replaceChildren();engine.textContent='';feedback.textContent=hint
  send({type:'Inventory',open:true});closeButton.focus({preventScroll:true})
 }
 function update(w:World,id:string,attacked:boolean){
  if(!shown())return
  const p=w.players[id]
  if(!p||attacked||p.hp<wasHealth-1||!canOpenVanWorkshop(w,id)){close(true);return}
  wasHealth=p.hp
  const job=p.job??p.packing
  const nowBusy=!!job||!!pending||performance.now()<awaitStart
  if(job){
   awaitStart=0;progress.hidden=false;progress.value=Math.max(0,Math.min(1,(w.t-job.start)/Math.max(1,job.until-job.start)))
   feedback.textContent=(p.packing?.label??({'van-inspect':'Осмотр','van-measure':'Замер цепи','van-cooling':'Осмотр охлаждения','van-oil':'Осмотр смазки','van-brakes':'Осмотр тормозов','van-body':'Осмотр кузова'}[p.job?.op??'']??'Работа'))+' · '+Math.max(0,(job.until-w.t)/20).toFixed(1).replace('.',',')+' с'
  }else {progress.hidden=true;if(busy&&!pending&&awaitStart===0&&hint==='Проверяем узел…')hint='Выберите узел для осмотра';feedback.textContent=hint}
  if(nowBusy!==busy){busy=nowBusy;paintDetail()}
 }
 function mine(s:InventoryView){
  const ids=new Set(s.personal),parentById=new Map(s.items.map(v=>[v.id,v.parent]))
  return s.items.filter(v=>{
   let key=v.parent
   for(let n=0;n<16;n++){
    if(ids.has(key))return true
    const next=parentById.get(key);if(next===undefined)return false
    key=next
   }
   return false
  })
 }
 function select(row:WorkshopRow){key=row.key;paintList();paintDetail();list.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'})}
 function makePin(row:WorkshopRow,label:string,x:number,y:number){
  const b=button(label,()=>select(row),'part-pin')
  b.style.left=x+'%';b.style.top=y+'%';b.dataset.state=level(row);b.dataset.marker=row.key
  b.setAttribute('aria-label',row.label+': '+value(row));b.title=row.label+' · '+value(row);b.setAttribute('aria-pressed',String(key===row.key));return b
 }
 function paintList(){
  if(!view?.workshop)return
  const rows=view.workshop.rows
  const left=rows.find(r=>r.key==='glass-left'),right=rows.find(r=>r.key==='glass-right')
  mini(rows.find(r=>r.key==='front-body')?.value,left&&right?{left:{condition:left.value??100,open:!!left.open,generation:0},right:{condition:right.value??100,open:!!right.open,generation:0}}:undefined)
  pinLayer.replaceChildren(...markers.flatMap(([which,label,x,y])=>{
   const row=rows.find(r=>r.key===which)
   return row?[makePin(row,label,x,y)]:[]
  }))
  const parts=rows.map(row=>{
   const b=button('',()=>select(row),'part-row');b.dataset.part=row.key;b.dataset.state=level(row);if(row.kind==='wheel')b.dataset.wheel='yes';if(row.kind==='window')b.dataset.window='yes';b.setAttribute('aria-pressed',String(row.key===key))
   const line=el('div','','part-line');line.append(el('strong',row.label),el('span',value(row),'reading'))
   const bar=el('div','','part-track'),fill=el('i');if(ratio(row)!==undefined)fill.style.width=ratio(row)+'%'
   bar.append(fill);b.append(line,bar);if(row.symptom)b.append(el('small',row.symptom,'part-symptom'))
   return b
  })
  const scroll=list.scrollTop;list.replaceChildren(...parts);list.scrollTop=scroll
  engine.textContent='Мотор '+view.workshop.temperature+' °C'+(view.workshop.blocked?' · ЗАГЛОХ':'')
  engine.dataset.state=view.workshop.blocked?'bad':view.workshop.temperature>=100?'warn':'ok'
 }
 function use(v:Thing,option?:string){
  if(!view||busy||pending)return
  const parent=view.roots.find(r=>r.id===v.parent)??view.items.find(i=>i.id===v.parent)
  if(!parent)return
  const id=quick('UseItem',{id:parent.id,rev:parent.rev},{itemId:v.id,itemRev:v.rev,...(option?{option}:{})})
  if(!id){hint='Предыдущее действие ещё не подтверждено';feedback.textContent=hint;return}
  pending=id;hint='Ожидаем подтверждения…';busy=true;paintDetail()
 }
 function action(label:string,op:string,disabled=false){
  const b=button(label,()=>{if(!busy&&!pending){if(diagnose(op)){hint='Проверяем узел…';awaitStart=performance.now()+1100;busy=true;paintDetail()}else {hint='Действие недоступно · подойдите к капоту';feedback.textContent=hint}}},'vehicle-action')
  b.disabled=!!pending||busy||disabled;return b
 }
 function paintDetail(){
  const s=view,row=s?.workshop?.rows.find(r=>r.key===key);if(!s||!row)return
  info.replaceChildren(el('strong',row.label+' · '+value(row),'node-title'))
  if(row.charge)info.append(el('span','Заряд АКБ: '+row.charge+' • точный замер мультиметром','node-sub'))
  if(row.symptom)info.append(el('span',row.symptom,'node-sub'))
  const items=mine(s),wrench=items.some(x=>x.definitionId==='tools_04'&&x.durability>0),jack=items.some(x=>x.definitionId==='garage_01'&&x.durability>0),wheelKey=items.some(x=>['tools_04','garage_02'].includes(x.definitionId)&&x.durability>0),meter=items.some(x=>x.definitionId==='tools_16'&&x.durability>0)
  const buttons:HTMLButtonElement[]=[]
  if(row.key==='auto_01'||row.key==='auto_04'){
   if(row.key==='auto_01'){const block=items.find(v=>v.definitionId==='garage_12'&&v.durability>0&&v.charge>=1);if(block){const recharge=button('Подзарядить от пускового блока · '+Math.floor(block.charge)+' заряд(а)',()=>use(block),'vehicle-action');recharge.disabled=busy||!!pending||row.canBoost===false;buttons.push(recharge)}}
   buttons.push(action('Осмотреть пуск · 3 с','van-inspect'),action('Замер мультиметром · 6 с','van-measure',!meter))
  }else if(row.key==='auto_05'||row.key==='garage_11')buttons.push(action('Осмотреть охлаждение · 3 с','van-cooling'))
  else if(row.key==='front-body')buttons.push(action('Осмотреть кузов · 3 с','van-body'))
  else if(row.key==='auto_11')buttons.push(action('Осмотреть тормоза · 3 с','van-brakes'))
  else if(['engine','garage_10','auto_08'].includes(row.key))buttons.push(action('Осмотреть смазку · 3 с','van-oil'))
  const candidates=items.filter(v=>row.kind==='wheel'?v.definitionId===row.definitionId&&v.durability>0:row.kind==='part'?v.definitionId===row.key&&v.durability>0&&(row.key!=='auto_01'||v.charge>=15&&v.durability>=10):v.fluid?.type===row.key&&v.fluid.ml>0)
  const thermal=(['auto_05','garage_11','auto_08','garage_10','engine','front-body'].includes(row.key))&&s.workshop!.temperature>=95
  for(const v of candidates){
   const label=row.kind!=='fluid'?'Установить '+Math.floor(v.durability)+'% · '+((s.sizes[v.id]?.useMs??900)/1000).toFixed(1).replace('.',',')+' с':
    'Долить '+litres(Math.min(1000,v.fluid!.ml,Math.max(0,row.maximum!-row.value!)))+' из '+definition(v.definitionId).name.toLowerCase()
   const b=button(label,()=>use(v,row.option),'vehicle-action primary');b.dataset.replacement=v.id
   b.disabled=busy||!!pending||!!thermal||row.kind==='wheel'&&(!jack||!wheelKey)||row.kind==='part'&&(row.key==='auto_11'?(!jack||!wheelKey||s.carry.hands>=2):!wrench)||row.kind==='fluid'&&row.value!>=row.maximum!
   buttons.push(b)
  }
  if(row.kind==='engine'){
   const gasket=items.find(v=>v.definitionId==='salvage_14'&&v.durability>0)
   const grease=items.some(v=>v.definitionId==='salvage_16'&&v.durability>0)
   const oil=s.workshop!.rows.find(r=>r.key==='garage_10')?.value??0,filter=s.workshop!.rows.find(r=>r.key==='auto_08')?.value??0
   const price=engineServicePrice,missing=[!gasket?'прокладка':'',!grease?'смазка':'',!wrench?'ключ':'',filter<35?'исправный фильтр':'',oil<1200+price.oilMl?'масло ≥1,45 л':'',s.carry.hands>=2?'свободные руки':''].filter(Boolean),allowed=!missing.length
   info.append(el('span','Обслуживание: +'+price.restore+' пунктов (до '+price.cap+'%). Цена: прокладка, смазка, '+price.oilMl+' мл масла.','node-sub'))
   if(!allowed)info.append(el('span','Не хватает: '+missing.join(', ')+'.','node-sub'));else if(row.value!>=price.cap)info.append(el('span','Такое обслуживание пока не требуется.','node-sub'))
   if(gasket){const b=button('Обслужить двигатель · 18 с',()=>use(gasket,'van-engine-service'),'vehicle-action primary');b.dataset.engineService=gasket.id;b.disabled=busy||!!pending||!allowed||thermal||row.value!>=price.cap;buttons.push(b)}
  }
  if(row.kind==='window'){info.append(el('span','Открытое или разбитое стекло пропускает ветер и дождь. Подойдите к соответствующей двери: удерживайте E для осмотра, закрытия или замены. Нужны дверное стекло, отвёртка и ключ.','node-sub'))}
  if(row.kind==='body'){
   const price=frontServicePrice,metal=items.find(v=>v.definitionId==='salvage_11'&&v.durability>0&&v.count>=price.metal),fix=items.some(v=>v.definitionId==='salvage_12'&&v.durability>0&&v.count>=price.fastener),hammer=items.some(v=>v.definitionId==='tools_01'&&v.durability>0)
   const missing=[!metal?'металлолом':'',!fix?'крепёж':'',!hammer?'молоток':'',!wrench?'гаечный ключ':'',s.carry.hands>=2?'свободные руки':''].filter(Boolean)
   info.append(el('span','Рихтовка: +'+price.restore+' пунктов (до '+price.cap+'%). Расход: металлолом и крепёж. Радиатор ремонтируется отдельно.','node-sub'))
   if(missing.length)info.append(el('span','Не хватает: '+missing.join(', ')+'.','node-sub'))
   else if(row.value!>=price.cap)info.append(el('span','Рихтовка пока не требуется.','node-sub'))
   if(metal){const b=button('Восстановить кузов · 18 с',()=>use(metal,'van-body-service'),'vehicle-action primary');b.dataset.bodyService=metal.id;b.disabled=busy||!!pending||!!thermal||!!missing.length||row.value!>=price.cap;buttons.push(b)}
  }
  if(row.kind==='wheel'){
   const repair=items.find(v=>v.definitionId==='garage_06'&&v.durability>0)
   if(repair){const b=button('Залатать шину (+20, до '+(row.repairCap??85)+'%)',()=>use(repair,row.option),'vehicle-action');b.dataset.repair=repair.id;b.disabled=busy||!!pending||!jack||!wheelKey||row.value===undefined||row.value<=0||row.value>=(row.repairCap??85);buttons.push(b)}
   if(!jack||!wheelKey)info.append(el('span','Нужны домкрат и гаечный или баллонный ключ.','node-sub'))
   if(row.value===0)info.append(el('span','Разрушенное колесо только заменить.','node-sub'))
  }
  if(row.key==='auto_11'){info.append(el('span','Износ колодок увеличивает тормозной путь. Замена: домкрат и гаечный/баллонный ключ.','node-sub'));if(s.carry.hands>=2)info.append(el('span','Освободите руки.','node-sub'))}
  if(row.kind==='part'&&row.key!=='auto_11'&&!wrench)info.append(el('span','Для замены нужен гаечный ключ.','node-sub'))
  if(thermal)info.append(el('span','Сначала дайте мотору остыть.','node-sub'))
  if(!candidates.length&&row.kind!=='engine'&&row.kind!=='body'&&row.kind!=='window')info.append(el('span',row.kind!=='fluid'?'Нет подходящей запасной детали.':'Нет подходящей жидкости в личной таре.','node-sub'))
  const observations=(s.alerts??[]).filter(t=>row.key==='auto_01'||row.key==='auto_04'?t.startsWith('Осмотр фургона:')||t.startsWith('Замер фургона:'):row.key==='auto_05'||row.key==='garage_11'?t.startsWith('Осмотр охлаждения:'):['engine','garage_10','auto_08'].includes(row.key)?t.startsWith('Осмотр смазки:'):row.key==='auto_11'?t.startsWith('Осмотр тормозов:'):row.key==='front-body'?t.startsWith('Осмотр кузова:'):false)
  if(observations.length)info.append(el('small','ПОСЛЕДНЕЕ НАБЛЮДЕНИЕ · '+observations.at(-1)!.replace(/^[^:]+: /,''),'observation'))
  commands.replaceChildren(...buttons)
 }
 function receive(s:InventoryView){
  if(!shown())return
  if(!s.workshop){
   // The view is server-authoritative and withheld once the hood is unavailable.
   if(view||performance.now()-openedAt>1500)close(true)
   return
  }
  if(!view){hint='Выберите узел для осмотра';feedback.textContent=hint}
  view=s
  if(!s.workshop.rows.some(r=>r.key===key))key=s.workshop.rows[0].key
  const next=JSON.stringify([s.workshop,s.rev,s.alerts])
  if(next===stamp)return
  const focused=document.activeElement as HTMLElement|null
  const selector=focused?.dataset.part?'[data-part="'+CSS.escape(focused.dataset.part)+'"]':focused?.dataset.marker?'[data-marker="'+CSS.escape(focused.dataset.marker)+'"]':focused?.dataset.replacement?'[data-replacement="'+CSS.escape(focused.dataset.replacement)+'"]':undefined
  stamp=next;paintList();paintDetail();if(selector)popup.querySelector<HTMLElement>(selector)?.focus({preventScroll:true})
 }
 function receipt(r:Receipt){
  if(!shown()||r.commandId!==pending)return
  pending='';busy=false;hint=r.message||r.code;feedback.textContent=hint;paintDetail()
 }
 function fail(text:string){if(!shown())return;hint=text;busy=false;pending='';awaitStart=0;feedback.textContent=text;paintDetail()}
 return {shown,open,close,update,receive,receipt,fail}
}
