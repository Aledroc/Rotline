import {bedComfort,bedWarmth,isBedBase,isBedAccessory} from './bedding-shape.ts'
import {newId} from '../uuid.ts'
import {catalog,definition,groups,tickHour} from './catalog.ts'
import {actionName,actionMs} from './verbs.ts'
import {lifeOf,freshness} from './climate.ts'
import {compatible} from './ledger.ts'
import {magazineSpec} from './magazine-spec.ts'
import {thermalItem} from '../survival/thermal.ts'
import {recipes,recipeId,recipeStock,recipePreview,targetNames,type RecipeId} from './recipes.ts'
import {reason} from './reasons.ts'
import type {Request,Receipt,InventoryView,Thing,Root,Operation,Revision} from './model.ts'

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
function sprite(v:Thing){return spriteId(v.meal==='stew'?'kitchen_06':v.definitionId)}
function spriteId(id:string){
 const e=node('i','','sprite'),index=cells.get(id)!
 e.style.backgroundImage='url("/sheets/icon.png")'
 e.style.backgroundPosition=(index%20)/19*100+'% '+Math.floor(index/20)/19*100+'%'
 e.setAttribute('aria-hidden','true')
 return e
}
function name(v:Thing){
 const d=definition(v.definitionId)
 if(v.ration)return 'Походный набор'
 if(v.meal==='stew')return 'Овощная похлёбка'
 if(v.cooked)return d.name+' · готово'
 if(d.tag==='drink'&&!v.fluid)return 'Пустая бутылка'
 if(d.tag==='drink'&&v.fluid?.type!==d.id)return 'Бутылка · '+definition(v.fluid!.type).name
 return d.name
}
function remaining(v:Thing){
 const life=lifeOf(v)
 return life?Math.max(0,life-(v.fluid?.warm??v.warm)/tickHour):Infinity
}
export function inventoryPanel(send:(packet:object)=>void,toggleCode=()=> 'KeyI',hint=(s:string)=>s,fuelNearby=():{kinds:{petrol?:boolean,diesel?:boolean}}[]=>[]){
 const el=$('kit'),list=$('kitList'),detail=$('kitDetail'),feedback=$('kitFeedback'),work=$('kitWork')
 const find=$<HTMLInputElement>('kitSearch'),sort=$<HTMLSelectElement>('kitOrder')
 const buttons=Array.from(el.querySelectorAll<HTMLButtonElement>('[data-rail]'))
 let current:InventoryView|undefined,items=new Map<string,Thing>(),roots=new Map<string,Root>()
 let page=0,focus='',compare='',queue='',pending='',fingerprint='',sequence=0,confirm='',lastHealth=0
 let order:string[]=[],scroll=[0,0,0,0],memory=['','','',''],craftTarget=''
 const weight=(v:Thing)=>current!.sizes[v.id].massG
 const shown=()=>!el.hidden
 function message(text:string,error=false){
  feedback.textContent=hint(text);feedback.classList.toggle('error',error)
 }
 function submit(type:Operation,from:Revision,fields:Partial<Request>={}){
  if(queue||current?.work){message('Идёт действие · Esc прервать',true);return}
  queue=newId();pending=fields.itemId??''
  send({v:1,type,commandId:queue,inputSeq:++sequence,from:ref(from),...fields})
  if(pending)list.querySelector('[data-id="'+pending+'"]')?.classList.add('pending')
  message('Ожидаем подтверждения')
  confirm=''
 }
 function close(interrupt=false){
  if(interrupt&&(current?.work||queue))send({key:'Escape',x:0,y:0})
  if(!shown())return
  scroll[page]=list.scrollTop;memory[page]=focus
  el.hidden=true;document.body.classList.remove('stockOpen')
  send({type:'Inventory',open:false})
 }
 function open(hp:number,tab=page){
  if(shown()){close(true);return}
  current=undefined;fingerprint='';confirm='';pending='';queue='';lastHealth=hp;page=tab;focus=memory[tab]
  el.hidden=false;document.body.classList.add('stockOpen')
  list.replaceChildren(node('div','Читаем отделения…','hint'));detail.replaceChildren();message('')
  work.hidden=true
  send({type:'Inventory',open:true})
 }
 function change(tab:number){
  scroll[page]=list.scrollTop;memory[page]=focus
  page=(tab+buttons.length)%buttons.length;focus=memory[page];find.value='';confirm=''
  if(!queue&&!current?.work)message('')
  paint();list.scrollTop=scroll[page]
 }
 function choose(id:string){
  const next=focus!==id
  focus=id
  for(const row of list.querySelectorAll<HTMLElement>('[data-id]')){
   const active=row.dataset.id===id
   row.classList.toggle('selected',active)
   row.setAttribute('aria-pressed',String(active))
  }
  if(next){detail.scrollTop=0;confirm=''}
  details()
 }
 function contacts(){
  const target=node('div')
  for(const b of current!.contacts){
   const label=b.label+(b.ms?' · '+seconds(b.ms):'')
   if(b.reason){target.append(node('div',label+' · '+hint(b.reason),'hint'));continue}
   const sure='dismantle/'+b.id
   const control=button(b.break?(confirm===sure?'Подтвердить разбор · содержимое на пол':label):'Осмотреть · '+label,()=>{
    if(b.break&&confirm!==sure){confirm=sure;paint();return}
    submit(b.break?'Dismantle':'Search',b,{option:b.break?'spill':String(b.section??0)})
   },'full '+(b.break?'danger':'secondary'))
   control.dataset.search=b.id;target.append(control)
  }
  if(target.childElementCount)list.append(node('div','В пределах 1,4 м','sectionHead'),target)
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
  const line=button('',()=>choose(v.id),'line')
  line.dataset.id=v.id
  const label=node('div',(current!.pinned.includes(v.id)?'★ ':'')+name(v)+(v.count>1?' × '+v.count:''),'label')
  const description:string[]=[]
  if(rootFor(v).tentYaw!==undefined)description.push('Развёрнута')
  if(rootFor(v).bedYaw!==undefined)description.push('На постели')
  if(showSource)description.push(labelOf(parent(v)))
  if(v.ration)description.push(v.ration+' из 2 порций')
  if(v.fluid)description.push(litres(v.fluid.ml))
  if(magazineSpec(v.definitionId))description.push('Патроны '+(v.magRounds??0)+'/'+magazineSpec(v.definitionId).capacity)
  if(definition(v.definitionId).capacityMl)description.push(v.sealed?'Закрыто':v.contents.length?'Внутри · '+v.contents.length:'Пусто')
  const state=freshness(v)
  if(state==='warning'||state==='spoiled')description.push(state==='spoiled'?'Испорчено':'Запах')
  if(v.durability<90)description.push('Ресурс '+Math.round(v.durability)+'%')
  const quote=current!.quotes?.[v.id]
  if(quote?.buy)description.push(quote.value+' очк.')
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
 function paint(){
  if(!current||!shown())return
  const y=list.scrollTop,previous=focus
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
    if(query&&!matches(r.name+' '+r.purpose))continue
    const preview=recipePreview(stock,id,c.hands,craftTarget,current.craftHeat)
    const row=button('',()=>choose(id),'line recipe-card');row.dataset.id=id;row.dataset.ready=String(!!preview.plan);order.push(id)
    const label=node('div',r.name,'label');label.append(node('small',r.purpose))
    row.append(spriteId(id==='stew'?'kitchen_06':r.result),label,node('small',preview.plan?'Готово к работе':r.target&&preview.targets.length?'Выбрать цель':r.heat&&!current.craftHeat?'Нужно тепло':'Нужны материалы'))
    list.append(row)
   }
   if(!order.length)list.append(node('div','Рецепты не найдены','hint'))
   choose(order.includes(previous)?previous:order[0]??'');list.scrollTop=y;return
  }
  const showHere=(r:Root)=>page===0?current!.personal.includes(r.id):page===1?!current!.personal.includes(r.id)&&r.kind!=='vehicle':r.kind==='vehicle'
  if(page===1&&!query)contacts()
  if(page===2&&!query){
   for(const b of current.contacts.filter(b=>b.id.startsWith('van/')))
    list.append(button('Осмотреть · '+b.label+' · '+seconds(b.ms),()=>submit('Search',b)))
  }
  if(page===1&&current.trader!==undefined)
   list.append(node('div','Баланс '+current.money+' · у каравана '+current.trader,'hint'))
  if(sort.value!=='section'||query){
   const hits=current.items.filter(v=>{
    const d=definition(v.definitionId),root=rootFor(v)
    return (showHere(root)||page===2&&root.owner&&['carry_12','carry_06'].includes(items.get(v.parent)?.definitionId??''))&&
     matches(name(v)+' '+d.name+' '+d.id+' '+groups.get(d.tag)?.source)
   })
   hits.sort((a,b)=>sort.value==='life'?remaining(a)-remaining(b):sort.value==='mass'?weight(b)-weight(a):name(a).localeCompare(name(b),'ru'))
   for(const v of hits)renderLine(v,list,true)
  }else{
   for(const root of current.roots){
    if(!showHere(root))continue
    if(!root.contents.length&&page===0&&['hands','sling','body'].includes(root.kind))continue
    const head=node('div',root.label,'sectionHead')
    const built=root.object==='built-storage'?items.get(root.contents[0]):undefined
    if(built){const used=built.contents.reduce((sum,id)=>sum+(current!.sizes[id]?.volumeMl??0),0);head.append(node('div',litres(used)+' / '+litres(definition(built.definitionId).capacityMl)))}
    else if(root.capacityMl<=600000&&root.kind!=='body')head.append(node('div',litres(current.sizes[root.id].volumeMl)+' / '+litres(root.capacityMl)))
    list.append(head)
    if(!root.contents.length)list.append(node('div','Пусто','hint'))
    const takeFrom=built??root
    if(!root.owner&&root.kind!=='market'&&!root.rain&&root.tentYaw===undefined&&root.bedYaw===undefined&&takeFrom.contents.length){
     const take=button((built?'Забрать содержимое · ':'Взять всё · ')+takeFrom.contents.length,()=>submit('TakeAll',takeFrom),'full secondary')
     take.dataset.take=takeFrom.id
     list.append(take)
    }
    for(const k of root.contents)tree(items.get(k)!,list)
   }
   if(page===2)for(const v of current.items.filter(v=>v.definitionId==='carry_12'||v.definitionId==='carry_06')){
    if(rootFor(v).owner)tree(v,list)
   }
  }
  if(!list.childElementCount)list.append(node('div',query?'Ничего не найдено':page===2?
   'Подойдите к фургону или возьмите тележку у западного входа больницы.':
   'Подойдите к мебели лицом. Секции, предметы на полу и вещи напарника доступны на одном этаже.','hint'))
  choose(order.includes(previous)?previous:order[0]??'')
  list.scrollTop=y
 }
 function recipeDetails(){
  if(!recipeId(focus)){detail.append(node('h3','Ремесло'),node('div','Выберите, что нужно сделать.','hint'));return}
  const r=recipes[focus],stock=recipeStock(current!.roots,current!.items,current!.personal),preview=recipePreview(stock,focus,current!.carry.hands,craftTarget,current!.craftHeat)
  detail.append(node('h3',r.name),node('p',r.description,'hint'),node('div',r.placement?'Материалы · доски допустимо с пола':'Материалы · из личных вещей','sectionHead'))
  for(const need of preview.requirements){
   const line=node('div',need.label??definition(need.id).name,'row');line.append(node('strong',(need.personal+need.ground)+'/'+need.count+(need.ground?' · на полу '+need.ground:need.nearby?' · рядом '+need.nearby:''),need.personal+need.ground<need.count?'trouble':''));detail.append(line)
  }
  const tool=node('div',definition(r.tool).name+' · инструмент сохраняется','row');tool.append(node('strong',preview.tool?'Есть':preview.nearTool?'Рядом':'Нет',preview.tool?'':'trouble'));detail.append(tool)
  if(r.waterMl){const water=node('div','Чистая вода','row');water.append(node('strong',preview.water.personal+'/'+r.waterMl+' мл'+(preview.water.nearby?' · рядом '+preview.water.nearby+' мл':''),preview.water.personal<r.waterMl?'trouble':''));detail.append(water)}
  if(r.heat){const heat=node('div','Очаг / тёплая база','row');heat.append(node('strong',current!.craftHeat?'Есть':'Нет',current!.craftHeat?'':'trouble'));detail.append(heat)}
  if(r.target){
   const picker=options([['','Выберите '+targetNames[r.target]],...preview.targets.map(v=>[v.id,name(v)+' · '+(v.fluid?v.fluid.ml+' мл · качество '+Math.round(v.fluid.quality)+'%':Math.round(v.durability)+'%')] as [string,string])],'kitCraftTarget','Предмет для рецепта')
   picker.value=craftTarget;picker.onchange=()=>{craftTarget=picker.value;paint()};detail.append(picker)
  }
  detail.append(node('div','Ориентир '+seconds(r.ms)+' · шум '+r.noise+' м · материалы списываются в конце.','hint'))
  if(preview.code)detail.append(node('p',reason(preview.code),'hint trouble'))
  detail.append(node('p',r.placement?'Положение проверяет сервер. Длинные доски можно оставить рядом на полу. Esc отменяет работу до расхода.':'Вещи рядом сначала перенесите к себе. Esc отменяет работу до расхода.','hint'))
  const act=button(r.name,()=>{
   const v=preview.target??preview.tool;if(!preview.plan||!v)return
   submit('Craft',parent(v),{option:preview.id,itemId:v.id,itemRev:v.rev})
  });act.id='kitUse';act.disabled=!preview.plan||!!current?.work||!!queue;detail.append(act)
 }
 function details(){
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
  if(magazineSpec(v.definitionId))attr(magazineSpec(v.definitionId).clip?'Патроны в обойме':'Патроны в магазине',String(v.magRounds??0)+' / '+magazineSpec(v.definitionId).capacity)
  attr('Вес и объём',grams(weight(v))+' · '+litres(state.sizes[v.id].volumeMl))
  attr('Длина и хват',comma(d.lengthMm/10)+' см · '+(d.hands===2?'две руки':'одна рука'))
  if(d.capacityMl){
   const occupied=v.contents.reduce((sum,id)=>sum+(state.sizes[id]?.volumeMl??0),0)
   attr('Вместимость',litres(occupied)+' / '+litres(d.capacityMl)+(v.sealed?' · закрыто':''))
   if(v.storage?.wall)attr('Нагрузка полки',grams(Math.max(0,weight(v)-d.massG))+' / 25 кг')
  }
  if(v.ration)attr('Порции',v.ration+' / 2 · +24 сытости каждая')
  const bedBase=root.bedYaw!==undefined?state.items.find(x=>x.parent===root.id&&isBedBase(x.definitionId)):undefined
  const bedding=bedBase&&isBedBase(bedBase.definitionId)?{kind:bedBase.definitionId,yaw:root.bedYaw!,blanket:root.contents.some(id=>items.get(id)?.definitionId==='camp_14'),pillow:root.contents.some(id=>items.get(id)?.definitionId==='home_02')}:undefined
  if(bedding){attr('Восстановление сна',Math.round(bedComfort(bedding)*100)+'% от обычной кровати');attr('Тепло при сне',comma(bedWarmth(bedding)));attr('Принадлежности',(bedding.blanket?'Плед':'Без пледа')+' · '+(bedding.pillow?'Подушка':'Без подушки'))}
  if(root.tentYaw!==undefined&&d.id==='camp_01')attr('Укрытие','Развёрнуто · общая защита от дождя')
  if(d.liquidMl&&!v.ration)attr('Тара',litres(v.fluid?.ml??0)+' / '+litres(d.liquidMl))
  if(root.rain&&d.id==='camp_07'){attr('Дождесбор',litres(v.fluid?.ml??0)+' / 10 л');attr('Источник','Открытое ведро на улице')}
  if(v.fluid)attr('Качество',Math.round(v.fluid.quality)+'% · '+Math.round(v.fluid.tempC)+' °C',v.fluid.quality<80)
  attr('Прочность',Math.floor(v.durability)+' / '+(v.maxDurability??100)+'%',v.durability<35)
  if(d.charge||v.charge)attr(d.detail?.charges?'Дозы':'Заряд',Math.floor(v.charge)+(d.detail?.charges?'':d.id==='power_05'?' Вт·ч':'%'))
  const protection=thermalItem(d.id)
  if(protection){attr('Тепло',String(protection.warmth));if(protection.rain)attr('Защита от дождя',Math.round(protection.rain*100)+'%');if(protection.wind)attr('Защита от ветра',Math.round(protection.wind*100)+'%')}
  if(v.dirt||v.wet)attr('Грязь и влага',Math.round(v.dirt*10)/10+'% · '+Math.round(v.wet*10)/10+'%')
  if(lifeOf(v))attr('Срок',freshness(v)==='spoiled'?'Испорчено':(freshness(v)==='warning'?'Запах · ':'')+comma(remaining(v))+' ч',freshness(v)!=='fresh')
  if(v.keyOwner)attr('Замок',v.keyOwner==='van'?'Фургон':v.keyOwner.endsWith('/flat')?'Квартира':'Дежурная смена')
  const reference=items.get(compare)
  if(reference&&reference.id!==v.id){
   attr('Сравнить с',name(reference))
   const delta=weight(v)-weight(reference)
   attr('Разница веса',(delta>0?'+':'')+grams(delta))
   attr('Разница объёма',(d.volumeMl*v.count-definition(reference.definitionId).volumeMl*reference.count)+' мл')
  }
  detail.append(stats)
  for(const tip of state.sizes[v.id].info??[])detail.append(node('div',hint(tip),'hint'))
  const exchange=(label:string)=>{
   if(!trade)return
   const entry=state.roots.find(b=>b.kind==='market')!
   const text=label+' · '+trade.value+' очк.'
   const tradeId='trade/'+v.id
   const offer=button(confirm===tradeId?'Подтвердить · '+text:text,()=>{
    if(confirm!==tradeId){confirm=tradeId;details();message('За 1 шт. · баланс '+state.money+' · у каравана '+state.trader);return}
    act('Trade',{count:1,to:ref(entry),option:String(trade.value)})
   },'full '+(trade.buy?'primary':'secondary'))
   offer.disabled=trade.value<=0||(trade.buy?state.money:state.trader!)<trade.value
   detail.append(offer)
  }
  if(trade?.buy){exchange('Купить');detail.scrollTop=y;return}
  const submitUse=()=>{
   const other=items.get($<HTMLSelectElement>('kitOther')?.value)
   act('UseItem',other?{other:ref(other)}:{})
  }
  if(bedding){
   const base=isBedBase(d.id),primary=button(base?'Собрать постель · 2,4 с':'Снять с постели',()=>act('UseItem',{option:base?'bed-fold':'bed-detach'}),'full primary');primary.id='kitUse';primary.disabled=state.carry.hands>(base?0:1);detail.append(primary)
   if(base){const sleep=button('Спать в постели · до 4 ч',()=>act('UseItem',{option:'bed-sleep'}),'full secondary');sleep.dataset.bedSleep='true';detail.append(sleep)}
   detail.append(node('p','Постель не защищает от дождя. Войдите в центр и спите при безопасных условиях. Для сборки или снятия принадлежностей освободите место.','hint'))
   for(const text of state.alerts.slice(-2))detail.append(node('div',hint(text),'hint'));detail.scrollTop=y;return
  }
  if(root.tentYaw!==undefined&&d.id==='camp_01'){
   const fold=button('Сложить палатку · 2,8 с',()=>act('UseItem',{option:'tent-fold'}),'full primary');fold.id='kitUse';fold.disabled=state.carry.hands>0;detail.append(fold)
   const sleep=button('Спать под тентом · до 4 ч',()=>act('UseItem',{option:'tent-sleep'}),'full secondary');sleep.dataset.tentSleep='true';detail.append(sleep,node('p','Войдите под тент, чтобы защититься от дождя и спать. Перед складыванием все должны выйти. Ткань не защищает от угроз.','hint'))
   for(const text of state.alerts.slice(-2))detail.append(node('div',hint(text),'hint'));detail.scrollTop=y;return
  }
  const beds=self&&isBedAccessory(d.id)?state.items.filter(b=>isBedBase(b.definitionId)&&rootFor(b).bedYaw!==undefined&&!rootFor(b).contents.some(id=>items.get(id)?.definitionId===d.id)):[]
  const addToBed=(target:Thing)=>button('Добавить к '+name(target),()=>act('UseItem',{option:'bed-add',other:ref(target)}),'full primary')
  const primary=self&&isBedAccessory(d.id)?beds.length?addToBed(beds[0]):button('Нужна свободная разложенная постель',()=>{},'full primary'):v.storage?.wall?button('Снять пустую полку · 2,5 с',()=>act('UseItem',{option:'unmount-storage'}),'full primary'):self?button(actionName(v)+' · '+seconds(state.sizes[v.id].useMs??actionMs(v)),submitUse,'full primary'):
   button(root.rain?'Поднять ведро':v.storage?.kind==='crate'?'Поднять ящик целиком':'Забрать',()=>act('Retrieve',{count:amount()}),'full primary')
  if(self&&isBedAccessory(d.id)){primary.disabled=!beds.length;for(const target of beds.slice(1))detail.append(addToBed(target));detail.append(node('p','Одна физическая принадлежность каждого вида на постель.','hint'))}
  if(self&&isBedBase(d.id))detail.append(node('p','Разложите на свободном полу или под палаткой. Сон использует настоящую постель, без мгновенного бонуса.','hint'))
  if(self&&d.action==='barter')primary.hidden=true
  if(self&&d.id==='camp_01')detail.append(node('p','Разворачивается на свободной площадке снаружи. Общая крыша для отдыха и сна, не одноразовое пополнение сил.','hint'))
  if(self&&d.id==='camp_07'){
   const collect=button('Поставить открытое ведро под дождь',()=>act('UseItem',{option:'collect-rain'}),'full secondary')
   collect.disabled=!!v.fluid&&v.fluid.type!=='drink_01';detail.append(collect,node('p',collect.disabled?'Сначала освободите ведро от другого содержимого.':'На свободном месте снаружи дождь постепенно наполнит это же ведро. Вода техническая.','hint'))
  }
  if(root.rain&&d.id==='camp_07'){
   detail.append(node('p',v.fluid?.ml?'Техническую воду можно перелить в свою тару и очистить в игре.':'Пусто · наполняется только во время дождя снаружи.','hint'))
   const to=state.items.find(x=>{const def=definition(x.definitionId);return x.id!==v.id&&!!rootFor(x).owner&&def.liquidMl>0&&def.id!=='garage_07'&&(!x.fluid||x.fluid.type===v.fluid?.type)&&(x.fluid?.ml??0)<def.liquidMl})
   if(to&&v.fluid?.ml){const ml=Math.min(500,v.fluid.ml,definition(to.definitionId).liquidMl-(to.fluid?.ml??0));const pour=button('Налить в '+name(to)+' · '+ml+' мл',()=>act('Pour',{count:ml,other:ref(to)}),'full secondary');pour.dataset.rainPour=to.id;detail.append(pour)}
  }
  if(v.storage?.wall){
   const hasTool=state.items.some(t=>t.definitionId==='tools_02'&&t.durability>0&&rootFor(t).owner)
   const blocked=v.contents.length?'Сначала разгрузите полку.':state.carry.hands||!hasTool?'Освободите руки и возьмите отвёртку.':''
   primary.disabled=!!blocked;if(blocked)detail.append(node('p',blocked,'hint'))
  }
  primary.id='kitUse';detail.append(primary)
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
   bind(count,split)
  }
  const same=state.items.find(x=>x.id!==v.id&&x.parent===v.parent&&compatible(x,v)&&x.count+v.count<=d.stack)
  if(same)detail.append(button('Объединить стопки',()=>act('Combine',{other:ref(same)})))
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
    put.disabled=!fit;put.dataset.store=t.id;detail.append(put)
   }
  }
  const targets:[string,string][]=[]
  for(const b of state.roots){
   if(['overflow','market'].includes(b.kind))continue
   if(b.id!==from.id&&b.object!=='built-storage'&&!b.rain&&b.tentYaw===undefined&&b.bedYaw===undefined&&!v.storage?.wall)targets.push([b.id,b.label])
   for(const t of state.items){
    const type=definition(t.definitionId)
    if(v.storage?.wall||t.id===v.id||t.id===v.parent||rootFor(t).id!==b.id||!type.capacityMl||t.sealed||type.accepts&&type.id!=='clinic_05')continue
    targets.push([t.id,name(t)+' · '+b.label])
   }
  }
  if(targets.length){
   label('Куда переместить','kitDest')
   const dest=options(targets,'kitDest','Куда переместить')
   bind(dest,button('Перенести',()=>act('MoveItem',{count:amount(),to:ref((roots.get(dest.value)??items.get(dest.value))!)}),''))
  }
  if(v.fluid){
   const vessels=state.items.filter(x=>x.id!==v.id&&definition(x.definitionId).liquidMl&&!x.ration&&rootFor(x).kind!=='market')
   if(vessels.length){
    label('Перелить в другую тару','kitPour')
    const into=options(vessels.map(x=>[x.id,name(x)+' · '+litres(x.fluid?.ml??0)]),'kitPour','Выберите тару')
    const ml=node('input');ml.type='number';ml.value=String(Math.min(v.fluid.ml,300));ml.min='1';ml.max=String(v.fluid.ml)
    ml.id='kitMl';ml.setAttribute('aria-label','Сколько миллилитров')
    detail.append(into)
    bind(ml,button('Перелить, мл',()=>act('Pour',{count:Number(ml.value),other:ref(items.get(into.value)!)}),''))
   }
  }
  if(self){
   if(['repair','dismantle','filter','boil','supplyCharge','wash','mend','diagnose','cleanTool','dry','cookTool','wipeTool','season','bake','measure'].includes(d.action)){
    const eligible=state.items.filter(x=>x.id!==v.id&&rootFor(x).kind!=='market')
    label('Цель действия','kitOther')
    bind(options([['','Автовыбор'],...eligible.map(x=>[x.id,name(x)] as [string,string])],'kitOther','Цель действия'))
   }
   if(d.liquidMl&&!v.ration){
    if(d.id!=='garage_07'&&(!v.fluid||v.fluid.type==='drink_01'))detail.append(button('Набрать из крана',()=>act('Refill')))
    if(fuelNearby().some(s=>s.kinds.petrol)&&(d.id==='garage_07'||d.id==='camp_07')&&(!v.fluid||v.fluid.type==='garage_08')&&(v.fluid?.ml??0)<d.liquidMl)
     detail.append(button('АЗС · набрать бензин',()=>act('Refill',{option:'station-petrol'})))
    if(fuelNearby().some(s=>s.kinds.diesel)&&(d.id==='garage_07'||d.id==='camp_07')&&(!v.fluid||v.fluid.type==='garage_09')&&(v.fluid?.ml??0)<d.liquidMl)
     detail.append(button('АЗС · набрать дизель',()=>act('Refill',{option:'station-diesel'})))
   }
   if(d.tag==='ranged')detail.append(button('Разрядить',()=>act('UseItem',{option:'empty'})))
   if(magazineSpec(v.definitionId)){
    const spec=magazineSpec(v.definitionId),room=spec.capacity-(v.magRounds??0)
    if(room){
     label('Сколько патронов вложить','kitMagCount')
     const amount=node('input');amount.id='kitMagCount';amount.type='number';amount.min='1';amount.max=String(room);amount.value=String(room)
     amount.setAttribute('aria-label','Количество патронов для снаряжения')
     bind(amount,button(spec.clip?'Снарядить обойму':'Снарядить магазин',()=>act('UseItem',{option:'pack-magazine',count:Number(amount.value)}),''))
    }
    if(v.magRounds)detail.append(button('Извлечь патроны',()=>act('UseItem',{option:'unpack-magazine'})))
   }
   if(d.tag==='fresh'&&freshness(v)==='spoiled')detail.append(button('В компост',()=>act('UseItem',{option:'compost'})))
   exchange('Продать')
   detail.append(button('На землю',()=>act('Drop',{count:amount()}),'full secondary'))
  }
  bind(button(state.pinned.includes(v.id)?'★ Снять':'☆ Важное',()=>act('Pin'),''),
   button(compare===v.id?'Отменить':'Сравнить',()=>{compare=compare===v.id?'':v.id;details()},''))
  if(self&&!v.contents.length&&!v.magRounds&&!v.fluid&&!['salvage','fresh','snack','pantry','cans'].includes(d.tag)&&d.massG>=40){
   const key='scrap/'+v.id
   detail.append(button(confirm===key?'Подтвердить разбор':'Разобрать вещь',()=>{
    if(confirm!==key){confirm=key;details();return}
    act('Salvage')
   },'full danger'))
  }
  for(const text of state.alerts.slice(-2))detail.append(node('div',hint(text),'hint'))
  detail.scrollTop=y
 }
 for(const [i,b] of buttons.entries())b.onclick=()=>change(i)
 find.oninput=()=>paint();sort.onchange=()=>paint()
 $('kitClose').onclick=()=>close(true)
 function key(e:KeyboardEvent){
  if(!shown()||e.ctrlKey||e.altKey||e.metaKey)return false
  if(e.code==='Escape'){
   if(queue||current?.work)send({key:'Escape',x:0,y:0})
   else close()
   return true
  }
  const target=document.activeElement
  if(target?.tagName==='INPUT'||target?.tagName==='SELECT')return false
  if(e.code===toggleCode()){close();return true}
  if(e.code==='KeyQ'||e.code==='KeyX'){change(page+(e.code==='KeyQ'?-1:1));return true}
  if(e.code==='Slash'){find.focus();return true}
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)){
   if(order.length){
    const currentRow=list.querySelector<HTMLElement>('[data-id="'+CSS.escape(focus)+'"]'),origin=currentRow?.getBoundingClientRect()
    const dx=e.code==='ArrowLeft'?-1:e.code==='ArrowRight'?1:0,dy=e.code==='ArrowUp'?-1:e.code==='ArrowDown'?1:0
    let targetId='',best=Infinity
    if(origin)for(const row of list.querySelectorAll<HTMLElement>('[data-id]')){
     if(row===currentRow)continue
     const r=row.getBoundingClientRect(),x=r.x+r.width/2-origin.x-origin.width/2,y=r.y+r.height/2-origin.y-origin.height/2
     const forward=x*dx+y*dy,side=Math.abs(x*dy-y*dx)
     if(forward>8&&side<Math.max(90,origin.width*.75)&&forward+side*3<best){best=forward+side*3;targetId=row.dataset.id!}
    }
    const i=order.indexOf(focus)
    choose(targetId||order[(i+((dx||dy)<0?-1:1)+order.length)%order.length])
    const next=list.querySelector<HTMLElement>('[data-id="'+CSS.escape(focus)+'"]')
    next?.focus({preventScroll:true});next?.scrollIntoView({block:'nearest'})
   }
   return true
  }
  if(e.code==='Enter'&&(!target||target.tagName!=='BUTTON'||list.contains(target)&&target.hasAttribute('data-id'))){
   ;($('kitUse')??list.querySelector<HTMLButtonElement>('[data-search]'))?.click();return true
  }
  if(e.code==='KeyD'&&$('kitSplit')){$('kitSplit').click();return true}
  if(e.code==='KeyT'&&$('kitDest')){$('kitDest').focus();return true}
  return false
 }
 function receive(snapshot:InventoryView){
  if(!shown())return
  const stamp=JSON.stringify([snapshot.rev,snapshot.pinned,snapshot.personal,snapshot.contacts,snapshot.money,snapshot.craftHeat,
   snapshot.roots.map(r=>[r.id,r.rev]),snapshot.items.map(v=>[v.id,v.rev])])
  const opening=!current
  current=snapshot
  roots=new Map(snapshot.roots.map(r=>[r.id,r]))
  items=new Map(snapshot.items.map(v=>[v.id,v]))
  if(stamp===fingerprint)return
  fingerprint=stamp
  const active=document.activeElement as HTMLElement|undefined,quickFocus=active?.dataset.store,focusPrimary=active?.id==='kitUse'
  paint()
  if(quickFocus)detail.querySelector<HTMLButtonElement>('[data-store="'+CSS.escape(quickFocus)+'"]:enabled')?.focus({preventScroll:true})
  else if(focusPrimary)detail.querySelector<HTMLButtonElement>('#kitUse:enabled')?.focus({preventScroll:true})
  if(opening)list.scrollTop=scroll[page]
 }
 function receipt(r:Receipt){
  if(queue&&queue!==r.commandId)return
  pending='';queue=''
  if(!shown())return
  message(r.message,r.code!=='OK')
  if(r.itemId&&page!==3)focus=r.itemId
  fingerprint=''
  list.querySelector('.pending')?.classList.remove('pending')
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
 return {open,close,shown,key,receive,receipt,update,reset:()=>{close();sequence=0;queue=''}}
}
