/** Physical browser keys only at the input boundary; the existing Rotline
 * protocol, canonical held codes and all simulation commands stay unchanged. */
export const bindingSpecs=[
 ['KeyW','Вперёд'],['KeyA','Влево'],['KeyS','Назад'],['KeyD','Вправо'],
 ['ShiftLeft','Бег'],['KeyC','Медленный шаг'],['KeyZ','Тихий шаг'],
 ['KeyE','Действие / удержать'],['KeyI','Инвентарь'],['KeyH','Здоровье'],['KeyJ','Навыки'],['KeyM','Карта'],
 ['KeyV','Быстрые действия'],['KeyQ','Камера / предыдущий раздел'],['KeyX','Камера / следующий раздел'],['KeyF','Фонарь'],['Space','Сопротивление / тормоз водителя']
] as const
export type BindingAction=typeof bindingSpecs[number][0]
type Layout=Record<BindingAction,string>
type StoragePort=Pick<Storage,'getItem'|'setItem'>
const actions=bindingSpecs.map(([a])=>a)
const movement=actions.slice(0,4)
const legacyActions=actions.slice(0,12),secondary=actions.slice(12)
export const bindingName=(a:BindingAction)=>bindingSpecs.find(([id])=>id===a)![1]
export const defaultLayout=():Layout=>Object.fromEntries(actions.map(a=>[a,a])) as Layout
export const bindingsKey=(profile:string)=>'rotline:bindings:v1:'+profile
const fixed:Record<string,string>={
 KeyB:'Еда',KeyG:'Шум',KeyL:'Следы',KeyN:'Отказ',KeyP:'Передача',
 KeyR:'Перезарядка / маршрут',KeyT:'Сон',KeyY:'Принять',
 Digit1:'Убежище / карта',Digit2:'Убежище / карта',Digit3:'Убежище / карта',Digit4:'Рейс / карта',Digit5:'Учебный бинт / карта',
 Escape:'Назад / отмена',F1:'Справка',F2:'Размер текста',F4:'Звук',Tab:'Сводка / меню',Enter:'Подтверждение',
 AltLeft:'Подсветка',AltRight:'Подсветка',Backspace:'Сброс маршрута',Slash:'Поиск',Home:'Навигация',End:'Навигация'
}
const signs:Record<string,string>={ArrowUp:'↑',ArrowDown:'↓',ArrowLeft:'←',ArrowRight:'→',
 ShiftLeft:'Shift',ShiftRight:'RShift',Space:'Пробел',Escape:'Esc',BracketLeft:'[',BracketRight:']',
 Minus:'−',Equal:'=',Semicolon:';',Quote:"'",Comma:',',Period:'.',Backquote:'`',IntlBackslash:'\\'}
export function keyLabel(code:string){
 return signs[code]??(/^Key[A-Z]$/.test(code)?code.slice(3):/^Digit\d$/.test(code)?code.slice(5):
 /^Numpad\d$/.test(code)?'Num '+code.slice(6):code)
}
function invalid(action:BindingAction,code:string):string|undefined{
 if(Object.hasOwn(fixed,code))return keyLabel(code)+' зарезервирована: '+fixed[code]+'.'
 if(code==='Space')return action==='Space'?undefined:'Пробел доступен только для сопротивления / тормоза; в меню он подтверждает кнопки.'
 if((action==='KeyI'||secondary.includes(action))&&code==='KeyD')return 'D в инвентаре используется для разделения стопки.'
 if(/^Arrow(Up|Down|Left|Right)$/.test(code))return movement.includes(action)?undefined:'Стрелки доступны для движения; в меню они остаются навигацией.'
 if(code==='ShiftLeft'||code==='ShiftRight')return action==='ShiftLeft'?undefined:'Shift можно назначить только на бег.'
 if(/^Key[A-Z]$/.test(code)||/^Digit[06789]$/.test(code)||/^Numpad\d$/.test(code)||
  ['BracketLeft','BracketRight','Minus','Equal','Semicolon','Quote','Comma','Period','Backquote','IntlBackslash'].includes(code))return
 return 'Эта клавиша недоступна: используйте обычную буквенную, свободную цифровую или разрешённую специальную клавишу.'
}
function read(storage:StoragePort,profile:string):Layout{
 try{
  const saved=JSON.parse(storage.getItem(bindingsKey(profile))??'null')
  if((saved?.v===1||saved?.v===2)&&saved.keys&&typeof saved.keys==='object'){
   // v1's five fixed keys could not occur in a valid legacy assignment.
   // Preserve exactly the twelve valid preferences and add the old defaults.
   const next=defaultLayout(),used=new Set<string>(saved.v===1?secondary:[])
   for(const action of saved.v===1?legacyActions:actions){
    const value=saved.keys[action]
    if(typeof value!=='string'||invalid(action,value)||used.has(value))return defaultLayout()
    used.add(value);next[action]=value
   }
   return next
  }
 }catch{}
 return defaultLayout()
}
export type Assignment={kind:'ok'|'same'|'invalid'|'conflict',reason?:string,other?:BindingAction,swap?:boolean}
export function inputBindings(profile:string,storage:StoragePort){
 let layout=read(storage,profile),revision=0
 let reverse=new Map<string,BindingAction>()
 function index(){reverse=new Map(actions.map(a=>[layout[a],a]))}
 index()
 function save(){try{storage.setItem(bindingsKey(profile),JSON.stringify({v:2,keys:layout}))}catch{}}
 function assign(action:BindingAction,code:string,swap=false):Assignment{
  if(!actions.includes(action))return {kind:'invalid',reason:'Неизвестное действие.'}
  const reason=invalid(action,code)
  if(reason)return {kind:'invalid',reason}
  if(layout[action]===code)return {kind:'same'}
  const other=reverse.get(code)
  if(other){
   const issue=invalid(other,layout[action])
   if(!swap||issue)return {kind:'conflict',other,swap:!issue,
    reason:issue?'Нельзя поменять эти клавиши местами: '+issue:undefined}
   layout[other]=layout[action]
  }
  layout[action]=code;index();revision++;save()
  return {kind:'ok'}
 }
 const label=(action:BindingAction)=>keyLabel(layout[action])
 const movementLabel=()=>movement.map(label).join(' ')
 return {
  assign,physical:(action:BindingAction)=>layout[action],label,movementLabel,
  sectionCodes:()=>[layout.KeyQ,layout.KeyX] as const,
  revision:()=>revision,snapshot:()=>({...layout}),
  /** Old physical defaults become unbound unless another action acquired them.
   * Fixed controls are not rewritten. Thus no hidden secondary bindings. */
  canonical(code:string):string|undefined{return reverse.get(code)??(actions.includes(code as BindingAction)?undefined:code)},
  assigned(code:string){return reverse.has(code)},
  reset(){layout=defaultLayout();index();revision++;save()},
  hints(value:string){
   // Only existing authored key hints. No global substitution of individual
   // letters in item names, IDs, player callsigns or protocol context keys.
   return value.replace(/(^|[·•;—]\s*|[Уу]держивайте\s+|[Уу]держания\s+|[Оо]ткройте\s+|[Нн]ажмите\s+|через\s+)(Q\s*\/\s*X|[Пп]робел|[EIHJMVQXFZ])(?=$|[\s:.,;·])/gm,
    (_all,prefix:string,key:string)=>prefix+(key.toLocaleLowerCase('ru')==='пробел'?(layout.Space==='Space'?key:label('Space')):key.length>1?label('KeyQ')+' / '+label('KeyX'):label(('Key'+key) as BindingAction))).replace(/\bWASD\b/g,movementLabel())
  }
 }
}
export type InputBindings=ReturnType<typeof inputBindings>

