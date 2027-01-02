import type {Intent,Option} from './actions.ts'

/** Identity is independent of an array position or visible text alone. */
export const contextId=(...parts:(string|number|boolean|null|undefined)[]):string=>JSON.stringify(parts)!
export type PrimaryTicket={
 context:string,label:string,intent?:Intent,detail?:string,reason?:string,
 seconds?:number,noise?:number,hands?:0|1|2
}
export type Choice=Pick<Option,'subject'|'op'|'rev'|'label'|'object'|'reason'|'seconds'|'noise'|'hands'|'tool'|'manual'>
export function choiceKey(v:Choice){
 return contextId(v.subject,v.op,v.rev,v.label,v.object,v.reason,v.seconds,v.noise,v.hands,v.tool,v.manual)
}
export type Selection={initialized:boolean,key?:string,stale:boolean}
export const emptySelection=():Selection=>({initialized:false,stale:false})
/** On updates preserve the exact selected action. If an authoritative
 * revision, availability or title changes, require explicit choice again. */
export type Preferred={intent:Intent,key:string}
export function reconcileSelection(previous:Selection,options:readonly Choice[],preferred?:Preferred):Selection{
 if(!previous.initialized){
  const exact=preferred&&options.find(o=>o.subject===preferred.intent.subject&&o.op===preferred.intent.op&&
   o.rev===preferred.intent.rev&&choiceKey(o)===preferred.key)
  if(preferred&&!exact)return {initialized:true,stale:true}
  const first=exact||options.find(o=>!o.reason&&!o.manual)||options[0]
  return {initialized:true,key:first?choiceKey(first):undefined,stale:false}
 }
 if(previous.key&&options.some(o=>choiceKey(o)===previous.key))return previous
 return {initialized:true,stale:previous.stale||!!previous.key}
}
export function chooseAt(options:readonly Choice[],index:number):Selection{
 const selected=options.length?options[(index%options.length+options.length)%options.length]:undefined
 return {initialized:true,key:selected?choiceKey(selected):undefined,stale:false}
}
export function selectedIndex(selection:Selection,options:readonly Choice[]){
 return selection.key?options.findIndex(o=>choiceKey(o)===selection.key):-1
}
export function exactChoice<T extends Choice>(options:readonly T[],key:string|undefined){
 return key?options.find(o=>choiceKey(o)===key&&!o.reason):undefined
}

type Scheduler={schedule:(callback:()=>void,delay:number)=>unknown,cancel:(handle:unknown)=>void}
/** Tap captures the context at keydown; crossing the hold threshold consumes
 * the gesture. Closing a panel or losing focus clears even an unseen timer. */
export class TapHold<T>{
 private pending?:{value:T,handle:unknown}
 private scheduler:Scheduler
 constructor(scheduler:Scheduler){this.scheduler=scheduler}
 begin(value:T,show:()=>void){
  this.cancel()
  const pending={value,handle:undefined as unknown}
  this.pending=pending
  pending.handle=this.scheduler.schedule(()=>{
   if(this.pending!==pending)return
   this.pending=undefined
   show()
  },310)
 }
 release(){
  const pending=this.pending
  if(!pending)return
  this.cancel()
  return {value:pending.value}
 }
 cancel(){
  const pending=this.pending
  this.pending=undefined
  if(pending)this.scheduler.cancel(pending.handle)
 }
 pendingTap(){return !!this.pending}
}
export function samePrimary(a:PrimaryTicket|undefined,b:PrimaryTicket|undefined){
 return !!a&&!!b&&a.context===b.context&&a.label===b.label&&a.detail===b.detail&&a.reason===b.reason&&
  a.seconds===b.seconds&&a.noise===b.noise&&a.hands===b.hands&&
  a.intent?.subject===b.intent?.subject&&a.intent?.op===b.intent?.op&&a.intent?.rev===b.intent?.rev
}
const roomPhases:Record<string,string>={
 take:'Обыск',open:'Открытие двери',close:'Закрытие двери',unlock:'Открытие ключом',force:'Вскрытие',
 window:'Работа с окном','install-door-bolt':'Установка засова','board-window':'Укрепление окна','remove-window-boards':'Снятие досок',smash:'Стекло',clearGlass:'Уборка осколков',climb:'Переход через окно',
 up:'Подъём на этаж',down:'Спуск на этаж',shut:'Работа с контейнером',read:'Чтение',
 'convoy-deliver':'Сдача коробки G4','clinic-water':'Передача воды','clinic-dressing':'Передача бинта','clinic-open':'Подготовка перевязочной',
 'van-lights-switch':'Переключение фар','van-lamp-smash':'Повреждение фары','road-lights-switch':'Переключение фар','road-lamp-smash':'Повреждение фары','road-rear-smash':'Заднее стекло','road-rear-remove':'Снятие заднего стекла','road-front-smash':'Лобовое стекло','road-front-remove':'Снятие лобового стекла','road-door-toggle':'Боковая дверь','road-lock':'Закрытие ключом','road-unlock':'Открытие ключом','road-unlock-breach':'Доступ через стекло','road-glove-close':'Закрытие бардачка','road-diagnose-start':'Осмотр пусковых узлов','road-diagnose-cooling':'Осмотр охлаждения','road-diagnose-oil':'Осмотр смазки','road-diagnose-body':'Осмотр кузова','road-diagnose-measure':'Замер пусковой цепи','van-inspect':'Осмотр пусковых узлов','van-measure':'Замер пусковой цепи','van-cooling':'Осмотр охлаждения','van-window-inspect':'Осмотр стекла','van-window-toggle':'Перемещение стекла','van-window-smash':'Разбить стекло двери','van-window-replace':'Замена стекла','van-body':'Осмотр кузова','van-brakes':'Осмотр тормозов','van-oil':'Осмотр смазки','van-trunk-close':'Закрытие багажника','van-spare-retrieve':'Снятие старой запаски M','tow-detach':'Отсоединение троса','tow-legacy-retrieve':'Снятие старого троса',
 'priority-fridge':'Приоритет питания','priority-radio':'Приоритет питания','priority-lamps':'Приоритет питания','priority-off':'Приоритет питания',
 'forage-gather':'Сбор природного ресурса','table-overturn':'Опрокидывание стола','table-right':'Установка стола',
 wash:'Умывание',light:'Свет',listen:'Радио','stove-start':'Подготовка печи','stove-stop':'Остановка печи',chill:'Холодильник',screen:'Ширма',rest:'Отдых',inspect:'Осмотр'
}
export const roomPhase=(op:string)=>op.startsWith('road-cargo-close:')?'Грузовой отсек':roomPhases[op]??'Действие'
