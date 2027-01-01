import {bindingSpecs,bindingName,keyLabel,type BindingAction,type InputBindings} from './input/bindings.ts'
/** A native reference/settings modal; opening/capturing releases existing
 * holds. Only this modal listens during key capture, never the game router. */
export function controlHelp(button:HTMLElement,dialog:HTMLDialogElement,close:HTMLElement,list:HTMLElement,release:()=>void,bindings:InputBindings,changed:()=>void){
 let editing=false,capture:BindingAction|undefined,pending:{action:BindingAction,code:string,other:BindingAction}|undefined
 const make=(label:string,id:string,run:()=>void)=>{const b=document.createElement('button');b.type='button';b.id=id;b.textContent=label;b.onclick=run;return b}
 const commandBar=document.createElement('div');commandBar.id='bindingCommandBar'
 const edit=make('Настроить клавиши','editBindings',()=>showEdit(!editing))
 commandBar.append(edit);list.before(commandBar)
 const pane=document.createElement('div');pane.id='bindingsPanel';pane.hidden=true
 const info=document.createElement('p');info.className='binding-note';info.textContent='Выберите действие и нажмите новую физическую клавишу. Стрелки остаются навигацией в меню. Esc, F1, F2, F4 и остальные системные действия закреплены.'
 const grid=document.createElement('div');grid.id='bindingRows'
 const rows=new Map<BindingAction,HTMLButtonElement>()
 for(const [action,title] of bindingSpecs){
  const row=document.createElement('div');row.className='binding-row'
  const name=document.createElement('span');name.textContent=title
  const b=make('', 'bind-'+action,()=>begin(action))
  b.dataset.binding=action;b.setAttribute('aria-label','Назначить: '+title)
  rows.set(action,b);row.append(name,b);grid.append(row)
 }
 const status=document.createElement('p');status.id='bindingStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite')
 const controls=document.createElement('div');controls.id='bindingActions'
 const swap=make('Поменять местами','bindingSwap',()=>{
  if(!pending)return
  const {action,code}=pending,answer=bindings.assign(action,code,true)
  clear()
  if(answer.kind==='ok'){announce('Клавиши поменялись местами.');accepted()}
  else announce(answer.reason??'Назначение изменилось. Повторите выбор.')
 })
 const cancel=make('Отмена','bindingCancel',()=>{clear();announce('Назначение отменено.');paint()})
 const reset=make('Сбросить по умолчанию','bindingReset',()=>{clear();bindings.reset();announce('Восстановлены исходные клавиши.');accepted()})
 controls.append(swap,cancel,reset);pane.append(info,grid,status,controls);list.after(pane)
 function groups(){
  return [
   {name:'Передвижение',rows:[[bindings.movementLabel(),'Движение'],[bindings.label('ShiftLeft'),'Бег'],[bindings.label('KeyZ'),'Тихий шаг / места в машине'],[bindings.label('KeyC'),'Медленный шаг'],[bindings.label('KeyQ')+' / '+bindings.label('KeyX'),'Поворот камеры / разделы'],['Колесо','Масштаб']]},
   {name:'Действия',rows:[[bindings.label('KeyE'),'Действие · удержать для выбора'],[bindings.label('KeyV'),'Круг быстрых действий · транспорт и личные вещи'],['Alt','Подсветить объекты'],[bindings.label('KeyI'),'Инвентарь'],[bindings.label('Space'),'Толчок / сопротивление · за рулём тормоз'],['R','Перезарядка · удержать для выбора'],['ПКМ / ЛКМ','Прицел / бой'],['G','Шум']]},
   {name:'Выживание',rows:[[bindings.label('KeyH'),'Здоровье'],['5','Бинт в учебном этапе'],['T','Сон'],[bindings.label('KeyF'),'Свет'],[bindings.label('KeyJ'),'Навыки'],[bindings.label('KeyM'),'Карта'],['Tab','Сводка / этаж карты'],['F2','Размер текста'],['F4','Громкость окружения'],['Esc','Закрыть / отменить действие']]}
  ]
 }
 function reference(){
  list.replaceChildren()
  for(const group of groups()){
   const section=document.createElement('section'),title=document.createElement('h3'),dl=document.createElement('dl');title.textContent=group.name
   for(const [key,text] of group.rows){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=text;dl.append(dt,dd)}
   section.append(title,dl);list.append(section)
  }
 }
 function paint(){
  for(const [action,b] of rows){
   b.textContent=capture===action?'Нажмите…':bindings.label(action)
   b.setAttribute('aria-pressed',String(capture===action))
   b.setAttribute('aria-label','Назначить: '+bindingName(action)+' · '+bindings.label(action))
  }
  swap.hidden=!pending;cancel.hidden=!capture&&!pending
 }
 function announce(message:string){status.textContent=message}
 function clear(){capture=undefined;pending=undefined;paint()}
 function accepted(){release();reference();paint();changed()}
 function begin(action:BindingAction){
  release();pending=undefined;capture=action;announce(bindingName(action)+' · нажмите клавишу. Esc отменяет.');paint()
 }
 function showEdit(value:boolean){
  editing=value;clear();announce('')
  list.hidden=value;pane.hidden=!value;edit.textContent=value?'К справке':'Настроить клавиши'
  if(value)rows.get(bindingSpecs[0][0])?.focus();else edit.focus()
 }
 function hide(){clear();if(editing)showEdit(false);if(dialog.open)dialog.close();button.setAttribute('aria-expanded','false')}
 function toggle(){if(dialog.open){hide();return}release();reference();dialog.showModal();button.setAttribute('aria-expanded','true');close.focus()}
 dialog.addEventListener('keydown',e=>{
  if(e.code==='F1')return // always reaches global help toggle
  if(e.code==='Escape'&&(capture||pending)){e.preventDefault();e.stopPropagation();clear();announce('Назначение отменено.');return}
  if(!capture)return
  e.preventDefault();e.stopPropagation()
  if(e.repeat)return
  if(e.ctrlKey||e.altKey||e.metaKey||e.shiftKey&&e.code!=='ShiftLeft'&&e.code!=='ShiftRight'){
   announce('Сочетания не назначаются. Нажмите одну клавишу.');return
  }
  const action=capture,result=bindings.assign(action,e.code)
  if(result.kind==='invalid'){announce(result.reason??'Клавиша недоступна.');return}
  if(result.kind==='conflict'){
   if(!result.swap||!result.other){announce(result.reason??'Клавиша занята.');return}
   pending={action,code:e.code,other:result.other};capture=undefined
   announce(keyLabel(e.code)+' уже: '+bindingName(result.other)+'. Поменять с '+bindings.label(action)+'?');paint();swap.focus();return
  }
  clear();announce(result.kind==='same'?'Клавиша уже назначена.':'Назначено: '+bindingName(action)+' · '+bindings.label(action))
  if(result.kind==='ok')accepted()
 },true)
 button.addEventListener('click',toggle);close.addEventListener('click',hide)
 dialog.addEventListener('close',()=>{clear();if(editing)showEdit(false);button.setAttribute('aria-expanded','false')})
 reference();paint()
 return {toggle,hide,shown:()=>dialog.open,owns:(target:EventTarget|null)=>target===button||target===close}
}

