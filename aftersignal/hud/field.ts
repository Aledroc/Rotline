import {fieldIcon} from './icons.ts'
import {activeMoodles,type Readings} from './moodles.ts'
import type {InputBindings,BindingAction} from '../input/bindings.ts'
export type FieldPanel='kit'|'health'|'journal'|'map'|'group'
const readingNames:Record<string,string>={water:'Вода',food:'Сытость',energy:'Силы',alertness:'Бодрость',morale:'Мораль',cold:'Холод',hot:'Перегрев',wet:'Промокание',panic:'Паника',dirt:'Грязь'}
const panels:Partial<Record<FieldPanel,BindingAction>>={kit:'KeyI',health:'KeyH',journal:'KeyJ',map:'KeyM'}
export function fieldHud(root:HTMLElement,nav:HTMLElement,bindings:InputBindings,open:(panel:FieldPanel,healthTab?:'wounds'|'stats',reading?:string)=>void){
 const buttons=Array.from(nav.querySelectorAll<HTMLButtonElement>('[data-field-panel]'))
 for(const button of buttons){const panel=button.dataset.fieldPanel as FieldPanel;button.prepend(fieldIcon(panel));button.onclick=()=>open(panel)}
 const moodles=new Map<string,{button:HTMLButtonElement;tip:HTMLElement;title:HTMLElement;description:HTMLElement;value:HTMLElement}>()
 let lastRevision=-1,signature=''
 function update(readings:Readings){
  if(lastRevision!==bindings.revision()){
   lastRevision=bindings.revision()
   for(const button of buttons){const key=panels[button.dataset.fieldPanel as FieldPanel],label=key?bindings.label(key):'';const kbd=button.querySelector('kbd');if(kbd)kbd.textContent=label;button.setAttribute('aria-label',button.querySelector('span')!.textContent!+(label?' · '+label:''));button.title=button.getAttribute('aria-label')!}
  }
  const next=activeMoodles(readings),sig=lastRevision+'|'+next.map(v=>[v.key,v.level,v.value,v.detail]).join('|')
  if(signature===sig)return
  signature=sig
  root.dataset.dense=String(next.length>6)
  const keys=new Set<string>(next.map(v=>v.key))
  for(const [key,m] of moodles)if(!keys.has(key)){m.button.remove();moodles.delete(key)}
  for(const [index,v] of next.entries()){
   let m=moodles.get(v.key)
   if(!m){
    const button=document.createElement('button');button.type='button';button.className='moodle';button.dataset.moodle=v.key;button.onclick=()=>open('health',v.key==='hp'||v.key==='pain'?'wounds':'stats',readingNames[v.key])
    const tip=document.createElement('span');tip.className='moodle-tip'
    const title=document.createElement('strong'),description=document.createElement('span'),value=document.createElement('small')
    const pips=document.createElement('i');pips.className='moodle-pips';pips.setAttribute('aria-hidden','true');pips.append(...Array.from({length:3},()=>document.createElement('i')))
    tip.append(title,description,value);button.append(fieldIcon(v.key),pips,tip)
    m={button,tip,title,description,value};moodles.set(v.key,m)
   }
   const description=bindings.hints(v.detail)
   m.button.dataset.level=String(v.level);m.button.setAttribute('aria-label',v.label+' · '+description)
   m.title.textContent=v.label+' · '+(['','легко','сильно','критично'][v.level])
   m.description.textContent=description;m.value.textContent=v.value+'%'
   if(root.children[index]!==m.button)root.insertBefore(m.button,root.children[index]??null)
  }
 }
 return {update,owns:(target:EventTarget|null)=>target instanceof Node&&(nav.contains(target)||root.contains(target)||target===document.getElementById('injuryHint'))}
}
