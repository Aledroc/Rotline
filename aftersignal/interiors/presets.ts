import data from '../data.json' with {type:'json'}
import library from './buildings.json' with {type:'json'}
import {stream} from '../worldgen/spatial.ts'
import type {Plan} from '../worldgen/scene.ts'

export type Functionality='store'|'water'|'rest'|'sleep'|'read'|'power'|'listen'|'work'|'screen'|'stairs'
const item=(name:string,width:number,depth:number,height:number,action:Functionality,stock:string[]=[])=>
 ({name,width,depth,height,action,stock})

/** Physical dimensions are independent of sprite and icon dimensions. */
export const palette={
 desk:item('Стол',1.25,.75,.78,'store',['paper_05','paper_01','power_01']),
 table:item('Столешница',1.5,.75,.8,'store',['snack_01','pantry_07','drink_01']),
 workbench:item('Верстак',1.5,.75,.93,'work',['tools_04','power_01','tools_16']),
 chair:item('Кресло',.75,.75,.88,'rest'),
 bench:item('Скамья',1.5,.5,.5,'rest'),
 cot:item('Кровать',2,.85,.72,'sleep'),
 couch:item('Кушетка',2,.75,.85,'rest'),
 nightstand:item('Тумбочка',.5,.5,.65,'store',['paper_01','snack_01','med_03']),
 locker:item('Личный шкафчик',.75,.5,1.8,'store',['wear_09','guard_10','carry_03']),
 shelf:item('Стеллаж',1.25,.5,1.85,'store',['pantry_07','snack_01','drink_01']),
 pantry:item('Полка',.75,.5,1.5,'store',['drink_01','snack_01','pantry_07']),
 partition:item('Ширма',1.25,.25,1.7,'screen'),
 wardrobe:item('Платяной шкаф',1.25,.75,2,'store',['wear_09','carry_01','guard_10']),
 sink:item('Раковина',.75,.5,.8,'water'),
 shower:item('Душ',.75,.75,1.9,'water'),
 cold:item('Холодильник',.75,.75,1.85,'store',['drink_01','snack_01']),
 till:item('Прилавок',1.5,.75,1.15,'store',['paper_06','power_01','carry_03']),
 board:item('Доска объявлений',1.25,.25,1.8,'read'),
 notice:item('Расписание',.75,.25,1.65,'read'),
 log:item('Журнал на подставке',.5,.5,.98,'read'),
 map:item('Схема района',1,.25,1.5,'read'),
 fuse:item('Распределительный щит',.75,.25,1.6,'power'),
 dryer:item('Сушильный барабан',.75,.75,1,'store',['wear_09','med_02']),
 radio:item('Радиопост',1,.5,1.18,'listen'),
 files:item('Шкаф документов',.75,.5,1.85,'store',['paper_05','paper_06','paper_01']),
 roll:item('Бельевой шкаф',1,.75,1.9,'store',['wear_09','med_02']),
 parts:item('Полка запчастей',1,.5,1.5,'store',['tools_04','tools_16','power_01']),
 basket:item('Ящик',.75,.5,.55,'store',['power_01','drink_01','paper_01']),
 pack:item('Забытый багаж',.75,.5,.45,'store',['carry_01','snack_01','paper_01']),
 pallet:item('Поддон',1.25,1,.65,'store',['pantry_07','drink_01','snack_01']),
 rescue:item('Спасательный шкаф',1,.5,2,'store',['med_04','melee_01','power_13']),
 medicine:item('Медицинский шкаф',1,.5,1.9,'store',['med_01','med_03','med_05']),
 tray:item('Лотки',.75,.5,.92,'store',['med_02','med_03','med_05']),
 trolley:item('Перевязочная тележка',1,.5,.96,'store',['med_01','med_02','med_03','med_04']),
 pharmacy:item('Холодильник аптеки',1,.75,1.85,'store',['med_02','med_05']),
 maintenance:item('Сервисная тележка',1,.75,.85,'store',['tools_04','power_01']),
 duty:item('Стойка дежурного',1.75,.75,1.3,'store',['power_13','paper_05','power_01']),
 lockbox:item('Защищённое хранилище',.75,.75,1.55,'store'),
 hooks:item('Ключница',.5,.25,1.5,'store',['paper_05']),
 light:item('Настольная лампа',.5,.5,1.35,'power'),
 steps:item('Лестница',1.5,2.5,2.8,'stairs')
}
export type FixtureKind=keyof typeof palette
export type Surface='home'|'public'|'medical'|'service'|'wet'|'office'|'garden'
const kit=(label:string,floor:Surface,...objects:FixtureKind[])=>({label,floor,objects})
/** The first furniture slot defines the function. Secondary objects may be omitted on a tight floor. */
export const modules={
 living:kit('Общая комната','home','table','chair','chair','board'),
 bedroom:kit('Спальня','home','cot','nightstand','wardrobe','light'),
 kitchen:kit('Кухня','wet','sink','table','cold','pantry','chair'),
 bath:kit('Санузел','wet','sink','shelf'),
 shower:kit('Душевая','wet','shower','bench','locker'),
 changing:kit('Раздевалка','service','locker','bench','locker'),
 garden:kit('Садовый инвентарь','garden','basket','workbench','shelf'),
 groceries:kit('Торговый зал','public','shelf','shelf','basket','till'),
 counter:kit('Прилавок','public','till','shelf','board'),
 cooler:kit('Холодная кладовая','wet','cold','shelf','cold'),
 loading:kit('Разгрузка','service','pallet','basket','log'),
 stock:kit('Подсобка','service','shelf','basket','notice'),
 pantry:kit('Кладовая','home','pantry','basket'),
 dispensing:kit('Отпуск лекарств','medical','till','medicine','notice'),
 medical:kit('Аптечный блок','medical','pharmacy','medicine','fuse','log'),
 exam:kit('Осмотр','medical','couch','partition','trolley','sink'),
 treatment:kit('Перевязочная','medical','trolley','couch','medicine','sink'),
 sterile:kit('Стерильная','medical','tray','roll','medicine','sink'),
 post:kit('Сестринский пост','medical','radio','board','hooks','desk','chair'),
 reception:kit('Приёмная','public','till','chair','chair','notice','log'),
 ward:kit('Палата','medical','cot','nightstand','cot','nightstand','cot','nightstand'),
 service:kit('Технический узел','service','maintenance','fuse','workbench'),
 landing:kit('Лестница и санузел','wet','sink','bench'),
 duty:kit('Дежурная часть','office','duty','bench','radio','hooks'),
 property:kit('Камера хранения','service','locker','locker','log'),
 vault:kit('Защищённое хранилище','service','lockbox','log'),
 archive:kit('Архив','office','files','desk','files'),
 dispatch:kit('Диспетчерская','office','radio','desk','map'),
 interview:kit('Комната опроса','office','table','chair','chair','board'),
 briefing:kit('Комната инструктажа','office','table','bench','map','board'),
 intake:kit('Приём граждан','public','desk','chair','bench','notice'),
 staff:kit('Служебная зона','service','locker','bench','hooks'),
 records:kit('Кабинет протоколов','office','desk','chair','files'),
 evidence:kit('Хранилище вещдоков','service','locker','files','log'),
 rescue:kit('Пожарный бокс','service','rescue','workbench','parts'),
 garage:kit('Ремонтный пост','service','workbench','parts','light','log'),
 tools:kit('Инструментальная','service','parts','workbench','locker'),
 parts:kit('Запчасти','service','parts','basket','parts'),
 warehouse:kit('Склад','service','pallet','shelf','shelf','log'),
 workshop:kit('Цех','service','workbench','fuse','parts','rescue'),
 class:kit('Класс','public','desk','board','pack','chair'),
 canteen:kit('Столовая','public','table','chair','pantry','sink'),
 gym:kit('Спортивный зал','public','bench','pack','locker'),
 shelter:kit('Укрытие','home','cot','pack','board','pantry'),
 reading:kit('Читальный зал','office','desk','files','map','chair'),
 linen:kit('Бельевая','public','roll','basket','shelf'),
 dining:kit('Обеденный зал','home','table','chair','chair','notice'),
 court:kit('Выход во двор','garden','bench','notice'),
 office:kit('Кабинет','office','desk','chair','files','light'),
 study:kit('Рабочий кабинет','office','desk','map','chair','files'),
 server:kit('Серверная','service','fuse','parts','light'),
 ticket:kit('Кассы','office','till','notice','files'),
 luggage:kit('Багажная','service','pack','shelf','pack'),
 waiting:kit('Зал ожидания','public','bench','notice','pack'),
 barn:kit('Сарай','service','basket','parts','pallet'),
 meeting:kit('Зал собраний','public','bench','board','bench'),
 mail:kit('Почтовое окно','office','till','files','notice'),
 sorting:kit('Сортировка','service','basket','files','table','pack'),
 wash:kit('Стирка','wet','dryer','sink','dryer','basket'),
 switchboard:kit('Щитовая','service','fuse','notice','parts'),
 break:kit('Комната отдыха','home','chair','table','cold'),
 utility:kit('Хозяйственная ниша','service','basket','bench')
}
export type RoomKind=keyof typeof modules
type Variant={name:string,weight:number,above?:boolean,area?:number,below?:number,rear?:boolean,extend?:string[]}
type Recipe={entrance:string,rooms:string[],variants?:Variant[],story:string}
type Source=Partial<Recipe> & {base?:string}
function inherit(name:string,seen=new Set<string>()):Recipe{
 const raw:Source=Object.hasOwn(library,name)?library[name as keyof typeof library]:library.unknown
 if(seen.has(name))throw Error('Циклический пресет '+name)
 seen.add(name)
 return {...(raw.base?inherit(raw.base,seen):{}),...raw} as Recipe
}
export const recipes=Object.fromEntries(Object.keys(library).map(name=>[name,inherit(name)]))
export function validateRecipes(){
 for(const [id,p] of Object.entries(recipes)){
  if(!p.entrance||!p.rooms?.length||!p.story)throw Error('Неполная программа '+id)
  for(const v of p.variants??[])if(!(v.weight>0)||!v.name)throw Error('Вес варианта '+id)
  for(const room of [...p.rooms,...(p.variants??[]).flatMap(v=>v.extend??[])])
   if(!Object.hasOwn(modules,room))throw Error('Неизвестный модуль '+id+' / '+room)
 }
 for(const m of Object.values(modules)){
  if(!m.objects.length||m.objects.some(kind=>!Object.hasOwn(palette,kind)))throw Error('Нет мебели '+m.label)
 }
 for(const f of Object.values(palette))for(const id of f.stock)
  if(!data.catalog.some(d=>d.id===id))throw Error('Нет предмета '+id)
}
validateRecipes()
export type Program={
 kind:string,entrance:string,story:string,rooms:RoomKind[],variant:string,
 secure:boolean,small:boolean,passage:number,vehicle:boolean,uses:{kind:string,ref:string,frontage?:string,room:RoomKind}[]
}
const residential=new Set(['house','detached','apartments','terrace'])
export function chooseProgram(p:Plan,seed:string):Program{
 let kind=p.uses[0]?.kind??p.kind
 if(p.kind==='abandoned')kind='abandoned'
 const base=Object.hasOwn(recipes,kind)?recipes[kind]:recipes.unknown
 const rear=p.walls.filter(w=>w.kind==='door'||w.kind==='arch').length>1
 const variants=(base.variants??[]).filter(v=>(v.area??0)<=p.area&&p.area<(v.below??Infinity)&&
  (!v.above||p.level>0)&&(!v.rear||rear))
 let pick=stream(seed,'building-program',p.id)()*variants.reduce((a,v)=>a+v.weight,0)
 const variant=variants.find(v=>(pick-=v.weight)<0)
 const rooms=[...base.rooms,...(variant?.extend??[])] as RoomKind[]
 const small=p.area<180
 const security=data.secureLocker
 const secure=kind==='police'&&stream(seed,'security',p.id)()<(small?security.smallStationProbability:security.fullStationProbability)
 if(secure)rooms.splice(small?1:3,0,'vault')
 const uses=p.uses.slice(1).filter(u=>u.kind!=='unknown'&&u.kind!=='abandoned').map(u=>({
  kind:u.kind,ref:u.ref,frontage:u.frontage,room:((Object.hasOwn(recipes,u.kind)?recipes[u.kind]:recipes.unknown).rooms[0]) as RoomKind
 }))
 const entrance=kind==='police'?(small?'Малый пост':'Районный участок'):base.entrance
 const vehicle=['hospital','clinic','warehouse','supermarket','garage','car_repair','ward'].includes(kind)
 return {kind,entrance,story:base.story,variant:variant?.name??'standard',secure,small,rooms,uses,
  passage:kind==='hospital'&&p.area>=300?2.4:residential.has(kind)?1.2:1.8,vehicle}
}

type KitChoice={amount:number,items:FixtureKind[],min?:number,window?:boolean,adjacent?:RoomKind}
const additions:Partial<Record<RoomKind,KitChoice[]>>={
 bedroom:[{amount:2,items:['desk','chair'],min:14,window:true},{amount:1,items:['pack','locker']}],
 office:[{amount:2,items:['map','files'],window:true},{amount:2,items:['radio'],adjacent:'archive'}],
 kitchen:[{amount:2,items:['chair','chair'],min:14,adjacent:'living'},{amount:1,items:['basket']}],
 garage:[{amount:3,items:['maintenance'],min:19},{amount:1,items:['bench']}],
 living:[{amount:2,items:['pack']},{amount:1,items:['radio'],window:true}],
 exam:[{amount:1,items:['tray']},{amount:2,items:['medicine'],adjacent:'treatment'}]
}
export function equipment(id:string,kind:RoomKind,area:number,window:boolean,adjacent:RoomKind[],seed:string){
 const content=modules[kind].objects.slice()
 const options=(additions[kind]??[]).filter(v=>area>=(v.min??0)&&(!v.window||window)&&(!v.adjacent||adjacent.includes(v.adjacent)))
 let x=stream(seed,'room-kit',id)()*options.reduce((n,x)=>n+x.amount,0)
 const extra=options.find(v=>(x-=v.amount)<0)
 if(extra)content.push(...extra.items)
 if(kind==='ward')content.length=Math.min(6,Math.floor(area/8)*2)
 return content
}
