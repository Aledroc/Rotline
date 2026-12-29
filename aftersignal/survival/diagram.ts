import {zones,type Zone} from './model.ts'

const ns='http://www.w3.org/2000/svg'
// Front view. Left always refers to the patient's own left side.
const paths=[
 'M75 5C61 5 56 13 57 25L60 35L69 43L81 43L90 35L93 25C94 13 89 5 75 5Z',
 'M67 43L64 49L52 54Q46 61 48 78L54 99L50 132L75 142L100 132L96 99L102 78Q104 61 98 54L86 49L83 43Z',
 'M118 98L131 95L136 111L138 135L146 147L145 162L139 166L133 161L131 150L124 147L125 141L127 137L118 115Z',
 'M32 98L19 95L14 111L12 135L4 147L5 162L11 166L17 161L19 150L26 147L25 141L23 137L32 115Z',
 'M102 54Q119 54 122 67L131 93L117 97L109 86L103 74Z',
 'M48 54Q31 54 28 67L19 93L33 97L41 86L47 74Z',
 'M80 205L103 203L106 226L99 258L100 269L85 269L83 248L79 224Z',
 'M70 205L47 203L44 226L51 258L50 269L65 269L67 248L71 224Z',
 'M77 144L101 134Q108 147 106 164L102 200L80 202L77 173Z',
 'M73 144L49 134Q42 147 44 164L48 200L70 202L73 173Z',
 'M85 272L100 272L114 286L114 292L87 292L83 286Z',
 'M65 272L50 272L36 286L36 292L63 292L67 286Z'
]
const anchors=[[75,26],[75,82],[129,120],[21,120],[115,75],[35,75],[92,223],[58,223],[91,167],[59,167],[96,284],[54,284]]
export function symbol(z:Zone){
 return z.loss?'!':z.complication?'◆':z.bandaged?'＋':z.trauma||z.pain?'·':''
}
export function diagram(choose?:(i:number)=>void){
 const svg=document.createElementNS(ns,'svg')
 svg.setAttribute('viewBox','0 0 150 300')
 svg.setAttribute('aria-label','Зоны тела, вид спереди')
 svg.setAttribute('role',choose?'group':'img')
 svg.classList.add('bodyFigure')
 const parts=paths.map((d,i)=>{
  const group=document.createElementNS(ns,'g')
  const path=document.createElementNS(ns,'path')
  const text=document.createElementNS(ns,'text')
  const title=document.createElementNS(ns,'title')
  path.setAttribute('d',d)
  text.setAttribute('x',String(anchors[i][0]));text.setAttribute('y',String(anchors[i][1]))
  group.append(title,path,text);svg.append(group)
  if(choose){
   group.dataset.zone=String(i)
   group.setAttribute('role','button')
   group.setAttribute('tabindex','0')
   group.onclick=()=>choose(i)
   group.onkeydown=e=>{
    if(e.code==='Enter'||e.code==='Space'){e.preventDefault();choose(i)}
   }
  }
  return {group,title,text}
 })
 let signature=''
 function update(body:Zone[],current=-1){
  const key=current+'|'+body.map(z=>symbol(z)+z.wound).join('/')
  if(signature===key)return
  signature=key
  for(const [i,{group,title,text}] of parts.entries()){
   const z=body[i]
   group.setAttribute('class',(z.loss?'bleeding':z.complication?'infected':z.bandaged?'wrapped':z.trauma||z.pain?'hurt':'clear')+(current===i?' selected':''))
   const label=zones[i]+(z.wound?' · '+z.wound:'')+(z.complication?' · местное осложнение':'')+(z.bandaged?' · повязка':'')
   title.textContent=label;text.textContent=symbol(z)
   if(choose){
    group.setAttribute('aria-pressed',String(i===current))
    group.setAttribute('aria-label',label)
   }
  }
 }
 return {svg,update}
}
