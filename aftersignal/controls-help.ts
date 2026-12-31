export const controlGroups=[
 {name:'Передвижение',rows:[['W A S D','Движение'],['Shift','Бег'],['Z','Тихий шаг'],['C','Медленный шаг'],['Q / X','Поворот камеры'],['Колесо','Масштаб']]},
 {name:'Действия',rows:[['E','Действие · удержать для выбора'],['Alt','Подсветить объекты'],['I','Инвентарь'],['Пробел','Толчок / сопротивление'],['R','Перезарядка · удержать для выбора'],['ПКМ / ЛКМ','Прицел / бой'],['G','Шум']]},
 {name:'Выживание',rows:[['H','Здоровье'],['5','Бинт в учебном этапе'],['T','Сон'],['F','Свет'],['J','Навыки'],['M','Карта'],['Tab','Сводка / этаж карты'],['F2','Размер текста'],['F4','Громкость окружения'],['Esc','Закрыть / отменить действие']]}
] as const
/** A native modal separates reference navigation from the actual game input.
 * It is not a pause; the caller immediately releases held controls. */
export function controlHelp(button:HTMLElement,dialog:HTMLDialogElement,close:HTMLElement,list:HTMLElement,release:()=>void){
 for(const group of controlGroups){const section=document.createElement('section'),title=document.createElement('h3'),dl=document.createElement('dl');title.textContent=group.name
  for(const [key,text] of group.rows){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=key;dd.textContent=text;dl.append(dt,dd)}section.append(title,dl);list.append(section)}
 function hide(){if(dialog.open)dialog.close();button.setAttribute('aria-expanded','false')}
 function toggle(){if(dialog.open){hide();return}release();dialog.showModal();button.setAttribute('aria-expanded','true');close.focus()}
 button.addEventListener('click',toggle);close.addEventListener('click',hide);dialog.addEventListener('close',()=>button.setAttribute('aria-expanded','false'))
 return {toggle,hide,shown:()=>dialog.open,owns:(target:EventTarget|null)=>target===button||target===close}
}
