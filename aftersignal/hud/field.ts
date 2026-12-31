import {fieldIcon} from './icons.ts'
import type {InputBindings,BindingAction} from '../input/bindings.ts'
export type FieldPanel='kit'|'health'|'journal'|'map'
type Readings={hp:number;energy:number;water:number;food:number;alertness:number}
const panels:Record<FieldPanel,BindingAction>={kit:'KeyI',health:'KeyH',journal:'KeyJ',map:'KeyM'}
const reserves=[['hp','Здоровье',35],['energy','Силы',25],['water','Вода',30],['food','Сытость',25],['alertness','Бодрость',10]] as const
export function reserveState(value:number,limit:number){return value<=limit?'low':value<=Math.max(45,limit+15)?'warn':'good'}
export function fieldHud(root:HTMLElement,nav:HTMLElement,bindings:InputBindings,open:(panel:FieldPanel)=>void){
 const rows=reserves.map(([key,label,limit])=>{
  const row=document.createElement('div');row.className='field-reserve';row.dataset.reserve=key
  const name=document.createElement('span');name.className='reserve-label';name.textContent=label
  const value=document.createElement('span');value.className='reserve-value'
  const meter=document.createElement('meter');meter.min=0;meter.max=100;meter.setAttribute('aria-label',label)
  row.title=label;row.append(fieldIcon(key),name,value,meter);root.append(row)
  return {key,limit,row,value,meter}
 })
 const buttons=Array.from(nav.querySelectorAll<HTMLButtonElement>('[data-field-panel]'))
 for(const button of buttons){const panel=button.dataset.fieldPanel as FieldPanel;button.prepend(fieldIcon(panel));button.onclick=()=>open(panel)}
 let lastRevision=-1
 function update(readings:Readings){
  if(lastRevision!==bindings.revision()){
   lastRevision=bindings.revision()
   for(const button of buttons){const label=bindings.label(panels[button.dataset.fieldPanel as FieldPanel]);button.querySelector('kbd')!.textContent=label;button.title=button.textContent!.trim()+' · '+label}
  }
  for(const r of rows){
   const n=Math.max(0,Math.min(100,Math.ceil(readings[r.key])))
   if(r.value.textContent!==String(n)){r.value.textContent=String(n);r.meter.value=n;r.row.dataset.state=reserveState(n,r.limit)}
  }
 }
 return {update,owns:(target:EventTarget|null)=>target instanceof Node&&nav.contains(target)}
}
