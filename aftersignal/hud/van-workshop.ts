import {fuelLinePrice} from '../worldgen/fuel-line.ts'
import {roadHeadlightArtKey,type RoadHeadlightRead} from '../worldgen/road-headlights.ts'
import type {InventoryView,Operation,Receipt,Request,Revision,Thing} from '../inventory/model.ts'
import {vanHoodOpen} from '../inventory/van-hood.ts'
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
const level=(row:WorkshopRow)=>{
 const v=ratio(row)
 if(v===undefined)return 'unknown'
 if(v===0||v<20)return 'bad'
 if(row.symptom||v<(row.kind==='fluid'?45:row.kind==='body'?95:75))return 'warn'
 return 'ok'
}
function value(row:WorkshopRow){
 if(row.value===undefined)return row.symptom?.includes('домкрат')?'Снято':'Неизвестно'
 return row.kind==='fluid'?litres(row.value)+' / '+litres(row.maximum!):row.value+'%'
}
function stateLabel(row:WorkshopRow){
 const state=level(row)
 if(state==='unknown')return row.symptom?.includes('домкрат')?'На домкрате':'Нет данных'
 if(row.kind==='lamp'){if(row.value!==undefined&&row.value<15)return 'Разбито';if(row.lit)return 'Горит'}
 if(row.kind==='window'){if(row.value===0)return 'Разбито';if(row.open)return 'Открыто'}
 if(row.kind==='fluid')return row.value===0?'Пусто':row.symptom?'Проблема':state==='bad'?'Резерв':state==='warn'?'Мало':'Норма'
 if(row.value===0)return 'Разрушено'
 if(state==='bad')return 'Критично'
 if(row.symptom)return 'Проблема'
 return state==='warn'?'Износ':'Норма'
}
const groups=[
 {name:'Двигатель и электрика',keys:['engine','auto_01','auto_04','auto_05','auto_03','auto_08','auto_02','auto_09','auto_06','auto_07']},
 {name:'Ходовая часть',keys:['brake-front','brake-rear','auto_10','wheel-fl','wheel-fr','wheel-rl','wheel-rr','shock-fl','shock-fr','shock-rl','shock-rr','hub-fl','hub-fr','hub-rl','hub-rr','rim-fl','rim-fr','rim-rl','rim-rr']},
 {name:'Кузов и стёкла',keys:['front-body','glass-left','glass-right','lamp-left','lamp-right']},
 {name:'Рабочие жидкости',keys:['fuel-line','garage_08','garage_10','garage_11']}
]
const groupKeys=new Set(groups.flatMap(g=>g.keys))
const NS='http://www.w3.org/2000/svg'
const svgEl=<K extends keyof SVGElementTagNameMap>(tag:K,attrs:Record<string,string>={})=>{
 const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n
}
/** Original service diagram in native van palette. Side panes and individual tyres
 * are their actual slots; internal component positions are schematic, not a new
 * vehicle model. All selectable shapes map to an existing authoritative row. */
const planArt='<svg viewBox="0 0 156 295" role="group" aria-label="Схема узлов фургона"><defs><pattern id="workshopTread" width="5" height="7" patternUnits="userSpaceOnUse"><path d="M0 3h5M2.5 0v3m0 4v3" stroke="#536259" stroke-width=".7"/></pattern></defs><g stroke="#526359" stroke-width=".7" fill="none" opacity=".65"><path d="M25 13h106v265H25z" stroke-dasharray="2 4"/><path d="M78 12v266M21 54h114M21 232h114" stroke-dasharray="3 5"/></g><g fill="#2b3632" stroke="#64776a" stroke-width="1.5"><rect x="18" y="61" width="23" height="48" rx="6"/><rect x="115" y="61" width="23" height="48" rx="6"/><rect x="18" y="222" width="23" height="48" rx="6"/><rect x="115" y="222" width="23" height="48" rx="6"/></g><g stroke="#263336" stroke-width="1.5"><path fill="#7c8c7e" d="M47 18h62l13 13v236l-9 9H43l-9-9V31z"/><path fill="#aab29d" d="M49 19h58l9 12v64H40V31z"/><path fill="#c6c6b3" d="M47 173h62v92H47z"/><path fill="#8c9a8b" d="M39 101h78v65H39z"/><path fill="#3b5b61" d="M43 105h70l-9 24H52z"/><path fill="#79918c" stroke="none" d="M46 108h45l-20 7H51z"/><path fill="#6f8072" d="M48 132h60v38H48z"/><path fill="#56685b" d="M51 139h23v25H51zm31 0h23v25H82z"/><path fill="#b7bba8" d="M44 273v-7h68v7z"/><path fill="#43544d" d="M78 266v7M40 162h8m60 0h8M40 183v79m76-79v79M51 178h54v83H51z" fill-opacity=".3" stroke="#586c60"/><path fill="#d5ce9e" d="M42 24h12v7H42zm60 0h12v7h-12z"/><path fill="#945c4b" d="M37 261h7v10h-7zm75 0h7v10h-7z"/><path d="M17 126h15m92 0h15" stroke="#a2aa95" stroke-width="4" stroke-linecap="round"/></g><g fill="#c9b884"><path d="M78 4l-5 8h10z"/><path d="M41 282h74" stroke="#607367" stroke-width=".7"/></g></svg>'
type Marker={key:string,shape:string,attrs:Record<string,string>,text?:string,x?:number,y?:number,detail?:string}
const rect=(key:string,x:number,y:number,width:number,height:number,text?:string,detail?:string):Marker=>({key,shape:'rect',attrs:{x:String(x),y:String(y),width:String(width),height:String(height),rx:key.startsWith('wheel-')?'5':'2'},text,x:x+width/2,y:y+height/2+3,detail})
const markers:Marker[]=[
 {key:'front-body',shape:'path',attrs:{d:'M40 18h76l6 9v8h-88v-8z'}},
 rect('lamp-left',42,24,12,7),rect('lamp-right',102,24,12,7),
 rect('auto_05',43,39,33,11,'РД'),rect('auto_06',80,39,33,11,'ВЕНТ'),
 rect('auto_01',43,54,25,22,'АКБ','M46 57h3m13 0h3'),
 rect('auto_04',73,54,24,22,'СТ'),
 rect('garage_11',101,54,14,22,'ОЖ'),
 rect('auto_03',43,80,72,11,'РЕМЕНЬ'),
 rect('engine',50,95,43,29,'ДВ','M55 100h33m-33 5h33m-33 12h33'),
 rect('auto_08',97,95,18,13,'ФМ'),rect('auto_07',97,111,18,13,'ВФ'),
 rect('garage_10',52,134,18,14,'М'),
 rect('auto_02',50,125,43,9,'СВ'),rect('auto_09',81,134,23,14,'ТН'),
 {key:'glass-left',shape:'path',attrs:{d:'M36 129h9v34h-9z'}},
 {key:'glass-right',shape:'path',attrs:{d:'M111 129h9v34h-9z'}},
 rect('wheel-fl',18,61,23,48,undefined),
 rect('wheel-fr',115,61,23,48,undefined),
 rect('wheel-rl',18,222,23,48,undefined),
 rect('wheel-rr',115,222,23,48,undefined),
 rect('shock-fl',5,76,11,18),rect('shock-fr',140,76,11,18),rect('shock-rl',5,236,11,18),rect('shock-rr',140,236,11,18),
 rect('brake-front',4,104,14,12,'ПТ'),rect('brake-rear',4,257,14,12,'ЗТ'),
 rect('fuel-line',54,205,48,13,'ТЛ'),
 rect('garage_08',51,229,54,25,'БАК','M57 235h42m-42 14h42'),rect('auto_10',53,258,50,12,'ГЛ')
]
export function vanWorkshopPanel(send:(packet:object)=>void,quick:Quick,diagnose:Diagnose){
 const popup=document.getElementById('vanWorkshop')!
 const title=el('h2','Механика · Фургон');title.id='vehicleTitle'
 const header=el('header');const lead=el('div');lead.append(title,el('small','СОСТОЯНИЕ УЗЛОВ · КАПОТ ОТКРЫТ'))
 const engine=el('div','','engine')
 const closeButton=button('×',()=>close(true),'close');closeButton.setAttribute('aria-label','Закрыть окно механики')
 header.append(lead,engine,closeButton)
 const shell=el('div','','vehicle-shell'),sketch=el('div','','sketch'),sprite=document.createElement('canvas');sprite.width=172;sprite.height=104;sprite.setAttribute('aria-label','Фургон из игры');sprite.style.width='100%'
 // The miniature uses exactly the same mesh, palette, and cached render as the world.
 const g=sprite.getContext('2d');let miniBand=''
 function mini(condition=100,windows?:VanWindowsRead,headlights?:RoadHeadlightRead){const band=(condition<80?2:condition<95?1:0)+':'+vanWindowLook(windows?.left)+':'+vanWindowLook(windows?.right)+roadHeadlightArtKey(headlights);if(!g||band===miniBand)return;miniBand=band;g.clearRect(0,0,sprite.width,sprite.height);paintVehicle(g,86,73,13,0,{powered:false,yaw:-.4,frontBody:condition,windows,hoodOpen:true,headlights})}
 mini()
 const figure=el('figure');figure.innerHTML=planArt
 const pinLayer=svgEl('g',{class:'pins'});figure.querySelector('svg')!.append(pinLayer)
 const legend=el('div','','vehicle-legend')
 for(const [label,state] of [['Норма','ok'],['Износ','warn'],['Критично','bad'],['Нет данных','unknown']]){const l=el('span',label);l.dataset.state=state;legend.append(l)}
 sketch.append(el('small','ПЕРЕД / НОС ↑','nose'),figure,legend)
 // Native world miniature lives in the header, not as a second large diagram.
 const identity=el('div','','vehicle-identity');identity.append(sprite);header.insertBefore(identity,engine)
 const readout=el('div','','readout'),list=el('div','','part-list');list.setAttribute('aria-label','Состояние узлов')
 const columns=el('div','','part-columns');columns.append(el('span','Узел'),el('span','Состояние'),el('span','Статус'))
 const detail=el('section','','vehicle-detail'),info=el('div','','vehicle-info'),commands=el('div','','vehicle-commands')
 detail.setAttribute('aria-label','Выбранная деталь');detail.append(info,commands)
 readout.append(columns,list);shell.append(sketch,readout,detail)
 const footer=el('footer','','vehicle-footer'),progress=el('progress'),feedback=el('span','','feedback');feedback.setAttribute('role','status');progress.max=1;progress.hidden=true
 footer.append(feedback,progress,el('small','Esc · закрыть'))
 popup.append(header,shell,footer)
 popup.addEventListener('contextmenu',event=>event.preventDefault())
 popup.addEventListener('keydown',event=>{if(event.key!=='Tab')return;const focusable=Array.from(popup.querySelectorAll<HTMLElement>('button:not(:disabled), [tabindex="0"]')).filter(node=>node.getClientRects().length);const first=focusable[0],last=focusable.at(-1);if(event.shiftKey&&document.activeElement===first&&last){event.preventDefault();last.focus()}else if(!event.shiftKey&&document.activeElement===last&&first){event.preventDefault();first.focus()}})
 let mappedFuel=false,view:InventoryView|undefined,key='auto_01',pending='',busy=false,stamp='',hint='',wasHealth=0,awaitStart=0,openedAt=0
 const shown=()=>!popup.hidden
 function close(cancel=false){
  if(!shown())return
  if(cancel&&(busy||pending))send({key:'Escape',x:0,y:0})
  popup.hidden=true;send({type:'Inventory',open:false});view=undefined;pending='';stamp='';busy=false;hint='';awaitStart=0
 }
 closeButton.onclick=()=>close(true)
 function open(hp:number,gddFuel=false){
  if(shown())return
  mappedFuel=gddFuel;view=undefined;pending='';busy=false;stamp='';wasHealth=hp;awaitStart=0;openedAt=performance.now();hint='Читаем установленные узлы…';popup.hidden=false;list.replaceChildren();info.replaceChildren();commands.replaceChildren();pinLayer.replaceChildren();engine.textContent='';feedback.textContent=hint
  send({type:'Inventory',open:true});closeButton.focus({preventScroll:true})
 }
 function update(w:World,id:string,attacked:boolean){
  if(!shown())return
  const p=w.players[id]
  if(!p||attacked||p.hp<wasHealth-1||!canOpenVanWorkshop(w,id)||!vanHoodOpen(w)){close(true);return}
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
 function select(row:WorkshopRow,context=false){
  key=row.key
  if(!busy&&!pending){hint='Выбран узел · '+row.label;feedback.textContent=hint}
  for(const node of popup.querySelectorAll('[data-part],[data-marker]'))node.setAttribute('aria-pressed',String((node.getAttribute('data-part')??node.getAttribute('data-marker'))===key))
  paintDetail()
  list.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'})
  if(context){const action=commands.querySelector<HTMLButtonElement>('button:not(:disabled)');if(action)action.focus({preventScroll:true});else info.focus({preventScroll:true})}
 }
 info.tabIndex=-1
 function makePin(row:WorkshopRow,marker:Marker){
  const node=svgEl('g',{class:'part-pin',role:'button',tabindex:'0','data-marker':row.key,'data-state':level(row),'aria-label':row.label+': '+value(row)+' · '+stateLabel(row),'aria-pressed':String(key===row.key)})
  const title=svgEl('title');title.textContent=row.label+' · '+value(row);node.append(title)
  const shape=document.createElementNS(NS,marker.shape);for(const [k,v] of Object.entries(marker.attrs))shape.setAttribute(k,v);shape.setAttribute('class','part-shape')
  node.append(shape)
  if(row.kind==='wheel'){const tread=document.createElementNS(NS,marker.shape);for(const [k,v] of Object.entries(marker.attrs))tread.setAttribute(k,v);tread.setAttribute('fill','url(#workshopTread)');tread.setAttribute('class','part-decoration');node.append(tread)}
  if(marker.detail)node.append(svgEl('path',{d:marker.detail,class:'part-detail'}))
  if(marker.text){const text=svgEl('text',{x:String(marker.x),y:String(marker.y),class:'part-mark'});text.textContent=marker.text;node.append(text)}
  node.addEventListener('click',()=>select(row))
  node.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();select(row)}})
  node.addEventListener('contextmenu',event=>{event.preventDefault();event.stopPropagation();select(row,true)})
  return node
 }
 function partRow(row:WorkshopRow){
  const b=button('',()=>select(row),'part-row');b.dataset.part=row.key;b.dataset.state=level(row);if(row.kind==='wheel')b.dataset.wheel='yes';if(row.kind==='window')b.dataset.window='yes'
  b.setAttribute('aria-pressed',String(row.key===key));b.setAttribute('aria-label',row.label+': '+value(row)+' · '+stateLabel(row));b.title=[row.label,value(row),row.symptom].filter(Boolean).join(' · ')
  const line=el('span',row.label,'part-name'),reading=el('span',row.kind==='fluid'&&row.value!==undefined?litres(row.value):value(row),'reading')
  const bar=el('span','','part-track'),fill=el('i');if(ratio(row)!==undefined)fill.style.width=Math.max(0,Math.min(100,ratio(row)!))+'%'
  bar.append(fill)
  const status=el('span',stateLabel(row),'part-status'),condition=el('span','','part-condition');condition.append(reading,bar)
  b.append(line,condition,status)
  b.oncontextmenu=event=>{event.preventDefault();event.stopPropagation();select(row,true)}
  b.onkeydown=event=>{if(event.key!=='ArrowUp'&&event.key!=='ArrowDown')return;event.preventDefault();event.stopPropagation();const all=Array.from(list.querySelectorAll<HTMLButtonElement>('.part-row')),next=all[all.indexOf(b)+(event.key==='ArrowUp'?-1:1)];if(next)next.focus()}
  return b
 }
 function paintList(){
  if(!view?.workshop)return
  const rows=view.workshop.rows,byKey=new Map(rows.map(r=>[r.key,r]))
  const left=byKey.get('glass-left'),right=byKey.get('glass-right')
  mini(byKey.get('front-body')?.value,left&&right?{left:{condition:left.value??100,open:!!left.open,generation:0},right:{condition:right.value??100,open:!!right.open,generation:0}}:undefined,view.workshop.headlights)
  pinLayer.replaceChildren(...markers.flatMap(marker=>{const row=byKey.get(marker.key);return row?[makePin(row,marker)]:[]}))
  const rowsByGroup=[...groups.map(g=>({name:g.name,rows:g.keys.flatMap(k=>{const row=byKey.get(k);return row?[row]:[]})})),{name:'Другие установленные детали',rows:rows.filter(row=>!groupKeys.has(row.key))}]
  const parts=rowsByGroup.flatMap(g=>g.rows.length?[el('div',g.name,'part-group'),...g.rows.map(partRow)]:[])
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
  const heading=el('div','','node-heading'),title=el('strong',row.label+' · '+value(row),'node-title'),status=el('span',stateLabel(row),'node-state');status.dataset.state=level(row);heading.append(title,status);info.replaceChildren(heading)
  if(row.charge)info.append(el('span','Заряд АКБ: '+row.charge+' • точный замер мультиметром','node-sub'))
  if(row.payloadPct!==undefined){info.append(el('span','Груз '+row.payloadPct+'% · до +25% дорожного расхода при полной загрузке','node-sub'));if(mappedFuel)info.append(el('span','Норма 14 л/100 км; покрытие влияет на расход. Работающий мотор на стоянке: 0,7 л за игровой час.','node-sub'))}
  if(row.symptom)info.append(el('span',row.symptom,'node-sub'))
  if(row.kind==='wheel')info.append(el('span','Давление: '+(row.pressureBand??'неизвестно')+(row.punctured?' · прокол, утечка':'')+'. Подойдите к этому колесу · V: шина, манометр, насос.','node-sub'))
  if(row.kind==='hardware')info.append(el('span','Подойдите к этому колесу · V: Ступица и диск. Работайте через реальные этапы домкрата, открытой ступицы и сборки.','node-sub'))
  if(row.kind==='brake')info.append(el('span','Подойдите к колесу нужной оси · V. Исправный тормозной комплект, домкрат и ключ. Осмотр здесь общий, замена на месте.','node-sub'))
  if(row.kind==='shock')info.append(el('span','Подойдите к соответствующему колесу · V. Нужен исправный амортизатор, домкрат и ключ. Неровности и груз сильнее влияют при износе.','node-sub'))
  if(row.kind==='muffler')info.append(el('span','Глушитель M расположен сзади. Выйдите, дождитесь остывания и подойдите к заднему бамперу · V. Нужен совместимый донор и ключ.','node-sub'))
  if(row.kind==='lamp')info.append(el('span','Подойдите к соответствующей фаре спереди · V. Выключите фары; лампа и отвёртка.','node-sub'))
  const items=mine(s),wrench=items.some(x=>x.definitionId==='tools_04'&&x.durability>0),jack=items.some(x=>x.definitionId==='garage_01'&&x.durability>0),wheelKey=items.some(x=>['tools_04','garage_02'].includes(x.definitionId)&&x.durability>0),meter=items.some(x=>x.definitionId==='tools_16'&&x.durability>0)
  const buttons:HTMLButtonElement[]=[]
  if(row.key==='auto_01'||row.key==='auto_04'){
   if(row.key==='auto_01'){const block=items.find(v=>v.definitionId==='garage_12'&&v.durability>0&&v.charge>=1);if(block){const recharge=button('Подзарядить от пускового блока · '+Math.floor(block.charge)+' заряд(а)',()=>use(block),'vehicle-action');recharge.disabled=busy||!!pending||row.canBoost===false;buttons.push(recharge)}}
   buttons.push(action('Осмотреть пуск · 3 с','van-inspect'),action('Замер мультиметром · 6 с','van-measure',!meter))
  }else if(row.key==='auto_05'||row.key==='auto_06'||row.key==='garage_11')buttons.push(action('Осмотреть охлаждение · 3 с','van-cooling'))
  else if(['auto_02','auto_09','auto_07','fuel-line'].includes(row.key))buttons.push(action('Осмотреть пуск и подачу · 3 с','van-inspect'),action('Замер узлов · 6 с','van-measure',!meter))
  else if(row.key==='front-body')buttons.push(action('Осмотреть кузов · 3 с','van-body'))
  else if(row.kind==='brake')buttons.push(action('Осмотреть тормоза · 3 с','van-brakes'))
  else if(['engine','garage_10','auto_08'].includes(row.key))buttons.push(action('Осмотреть смазку · 3 с','van-oil'))
  const candidates=items.filter(v=>row.kind==='wheel'?false:row.kind==='part'?v.definitionId===row.key&&v.durability>0&&(row.key!=='auto_01'||v.charge>=15&&v.durability>=10)&&(!['auto_02','auto_09'].includes(row.key)||v.durability>=15&&v.durability>(row.value??0))&&(!['auto_06','auto_07'].includes(row.key)||v.durability>(row.value??0)):v.fluid?.type===row.key&&v.fluid.ml>0)
  const thermal=(['auto_05','garage_11','auto_08','garage_10','engine','front-body','auto_02','auto_09','auto_06','auto_07','fuel-line'].includes(row.key))&&s.workshop!.temperature>=95
  for(const v of candidates){
   const label=row.kind!=='fluid'?'Установить '+Math.floor(v.durability)+'% · '+((s.sizes[v.id]?.useMs??900)/1000).toFixed(1).replace('.',',')+' с':
    'Долить '+litres(Math.min(1000,v.fluid!.ml,Math.max(0,row.maximum!-row.value!)))+' из '+definition(v.definitionId).name.toLowerCase()
   const b=button(label,()=>use(v,row.option),'vehicle-action primary');b.dataset.replacement=v.id
   b.disabled=busy||!!pending||!!thermal||row.kind==='wheel'&&(!jack||!wheelKey)||row.kind==='part'&&(row.key==='auto_11'?(!jack||!wheelKey||s.carry.hands>=2):!wrench)||row.kind==='fluid'&&row.value!>=row.maximum!||['auto_02','auto_09','auto_06','auto_07'].includes(row.key)&&!row.option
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
  if(['auto_02','auto_09'].includes(row.key))info.append(el('span','Ниже 15% двигатель не запускается; ниже 65% уменьшается тяга. Замена исправной деталью и гаечным ключом при остывшем моторе.','node-sub'))
  if(row.key==='auto_06')info.append(el('span','Слабый вентилятор перегревает работающий мотор на стоянке; встречный поток воздуха при движении помогает охлаждению.','node-sub'))
  if(row.key==='auto_07')info.append(el('span','Изношенный воздушный фильтр снижает тягу и увеличивает расход топлива; мотор не блокируется.','node-sub'))
  if(row.kind==='window'){info.append(el('span','Открытое или разбитое стекло пропускает ветер и дождь. Подойдите к соответствующей двери: удерживайте E для осмотра, закрытия или замены. Нужны дверное стекло, отвёртка и ключ.','node-sub'))}
  if(row.kind==='fuel-line'){
   const price=fuelLinePrice,tube=items.find(v=>v.definitionId==='salvage_13'&&v.durability>0&&v.count>=price.tube),fix=items.some(v=>v.definitionId==='salvage_12'&&v.durability>0&&v.count>=price.fastener),missing=[!tube?'трубка':'',!fix?'крепёж':'',!wrench?'гаечный ключ':'',s.carry.hands>=2?'свободные руки':''].filter(Boolean)
   info.append(el('span','Повреждённая линия теряет горючее даже при заглушённом моторе. Ремонт: трубка, крепёж и ключ. Остаток топлива не восстанавливается.','node-sub'))
   if(missing.length)info.append(el('span','Не хватает: '+missing.join(', ')+'.','node-sub'))
   if(tube){const b=button('Починить линию · 12 с',()=>use(tube,row.option),'vehicle-action primary');b.dataset.fuelLine=tube.id;b.disabled=busy||!!pending||!!thermal||!!missing.length||!row.option||row.value!>=price.condition;buttons.push(b)}
  }
  if(row.kind==='body'){
   const price=frontServicePrice,metal=items.find(v=>v.definitionId==='salvage_11'&&v.durability>0&&v.count>=price.metal),fix=items.some(v=>v.definitionId==='salvage_12'&&v.durability>0&&v.count>=price.fastener),hammer=items.some(v=>v.definitionId==='tools_01'&&v.durability>0)
   const missing=[!metal?'металлолом':'',!fix?'крепёж':'',!hammer?'молоток':'',!wrench?'гаечный ключ':'',s.carry.hands>=2?'свободные руки':''].filter(Boolean)
   info.append(el('span','Рихтовка: +'+price.restore+' пунктов (до '+price.cap+'%). Расход: металлолом и крепёж. Радиатор ремонтируется отдельно.','node-sub'))
   if(missing.length)info.append(el('span','Не хватает: '+missing.join(', ')+'.','node-sub'))
   else if(row.value!>=price.cap)info.append(el('span','Рихтовка пока не требуется.','node-sub'))
   if(metal){const b=button('Восстановить кузов · 18 с',()=>use(metal,'van-body-service'),'vehicle-action primary');b.dataset.bodyService=metal.id;b.disabled=busy||!!pending||!!thermal||!!missing.length||row.value!>=price.cap;buttons.push(b)}
  }
  if(row.kind==='wheel'&&row.value===0)info.append(el('span','Разрушенное колесо только заменить у самого колеса.','node-sub'))
  if(row.key==='auto_11'){info.append(el('span','Износ колодок увеличивает тормозной путь. Замена: домкрат и гаечный/баллонный ключ.','node-sub'));if(s.carry.hands>=2)info.append(el('span','Освободите руки.','node-sub'))}
  if(row.kind==='part'&&row.key!=='auto_11'&&!wrench)info.append(el('span','Для замены нужен гаечный ключ.','node-sub'))
  if(thermal)info.append(el('span','Сначала дайте мотору остыть.','node-sub'))
  if(!candidates.length&&row.kind!=='hardware'&&row.kind!=='wheel'&&row.kind!=='brake'&&row.kind!=='shock'&&row.kind!=='muffler'&&row.kind!=='engine'&&row.kind!=='body'&&row.kind!=='window'&&row.kind!=='lamp')info.append(el('span',row.kind!=='fluid'?'Нет подходящей запасной детали.':'Нет подходящей жидкости в личной таре.','node-sub'))
  const observations=(s.alerts??[]).filter(t=>['auto_01','auto_04','auto_02','auto_09','auto_07','fuel-line'].includes(row.key)?t.startsWith('Осмотр фургона:')||t.startsWith('Замер фургона:'):['auto_05','auto_06','garage_11'].includes(row.key)?t.startsWith('Осмотр охлаждения:'):['engine','garage_10','auto_08'].includes(row.key)?t.startsWith('Осмотр смазки:'):row.kind==='brake'?t.startsWith('Осмотр тормозов:'):row.key==='front-body'?t.startsWith('Осмотр кузова:'):false)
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
