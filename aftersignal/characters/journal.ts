import {skills,skillKeys,traits,type Skill} from './catalog.ts'
import {choices,cost,day,type Track,type Sheet} from './growth.ts'
import {btn,fmt,get,selected,tag} from './ui.ts'
export function journal(send:(packet:object)=>void,toggleCode=()=> 'KeyJ'){
 const el=get<HTMLDialogElement>('career'),list=get('skillList'),detail=get('specialization'),log=get('experience')
 let skill:Skill='mechanics',sheet:Sheet|undefined,tick=0
 const shown=()=>el.open
 const close=()=>{if(shown())el.close()}
 get('closeCareer').onclick=close
 get('backJournal').onclick=close
 el.onclose=()=>send({type:'Journal',open:false})
 el.onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return
  if(e.code===toggleCode()){close();e.preventDefault();e.stopPropagation();return}
  if(!['ArrowUp','ArrowDown','KeyX','KeyQ'].includes(e.code)||!sheet)return
  e.preventDefault()
  const direction=e.code==='ArrowUp'||e.code==='KeyQ'?-1:1
  choose(skillKeys[(skillKeys.indexOf(skill)+direction+skillKeys.length)%skillKeys.length])
 }
 function perks(k:Track,level:number,options:number[]){
  if(!Object.hasOwn(choices,k))return
  const perks=choices[k]
  for(let i=0;i<perks.length;i++){
   const tier=2*(i+1),which=options[i],entry=perks[i]
   const row=tag('div','Уровень '+tier,'block')
   if(which!==undefined){
    row.append(tag('h3',entry[which*2],'met'),tag('div',entry[which*2+1],'sub'))
   }else if(level>=tier&&i===options.length){
    row.append(tag('div','Выбор постоянный. Возьмите один бонус.','sub'))
    for(let n=0;n<2;n++){
     const pick=btn('',()=>send({type:'Specialize',revision:sheet!.revision,skill:k,tier,option:n}),'perk')
     pick.dataset.tier=String(tier)
     pick.append(tag('strong',entry[2*n]),tag('span',entry[2*n+1],'sub'))
     row.append(pick)
    }
   }else row.append(tag('div',entry[0]+' или '+entry[2],'sub'))
   detail.append(row)
  }
 }
 function choose(k:Skill,scroll=true){
  skill=k
  const g=sheet!.skills[k],name=skills[k]
  for(const node of list.querySelectorAll('button')){
   const active=node.dataset.key===k
   selected(node,active)
   if(scroll&&active)node.scrollIntoView({block:'nearest'})
  }
  detail.replaceChildren(tag('div','УРОВЕНЬ '+g.level+' / 10','caption'),tag('h3',name[0]),tag('p',name[1]),
   tag('div',g.level===10?'Достигнут предел':fmt(g.xp)+' из '+cost(g.level)+' очков опыта','sub'))
  if(sheet!.mentored?.includes(k))detail.append(tag('p',g.level<3?'Дневник · +20% к опыту до уровня 3':'Дневник · обучение завершено','sub'))
  for(const [tier,label] of [[3,name[2]],[7,name[3]]] as const){
   const b=tag('div',(tier<=g.level?'✓ ':'')+'Уровень '+tier,'block'+(tier<=g.level?' met':''))
   b.append(tag('div',label,'sub'))
   detail.append(b)
  }
  perks(k as Track,g.level,g.perks)
  if(scroll)detail.scrollTop=0
 }
 const receive=(next:Sheet)=>{
  if(!shown())return
  const first=!sheet
  sheet=next
  if(first)skill=skillKeys.find(k=>Object.hasOwn(choices,k)&&next.skills[k].level>=2+next.skills[k].perks.length*2)??
   next.recent[0]?.skill??skillKeys.slice().sort((a,b)=>next.skills[b].level-next.skills[a].level)[0]
  const profile=next.profile
  get('careerName').textContent=profile.name+' · '+profile.call+' · '+next.job
  list.replaceChildren()
  for(const key of skillKeys){
   const g=next.skills[key],available=Object.hasOwn(choices,key)&&g.level>=2+2*g.perks.length
   const b=btn('',()=>choose(key))
   b.dataset.key=key
   const prog=tag('progress')
   prog.max=cost(g.level);prog.value=g.level===10?prog.max:g.xp
   prog.setAttribute('aria-label','Опыт · '+skills[key][0])
   b.append(tag('strong',skills[key][0]+(available?' +':'')),prog,tag('span',String(g.level).padStart(2,'0')))
   list.append(b)
  }
  choose(skill,first)
  const left=3-(Math.floor(tick/day)===next.lessonDay?next.lessons:0)
  log.replaceChildren(tag('div','ПРАКТИКА','caption'),tag('h3','Наставник · '+left+' из 3'),
   tag('div','Бонус +20% рядом с напарником, опережающим на 3 уровня.','sub'))
  for(const t of next.profile.traits)log.append(tag('div',traits[t][0]+' · '+traits[t][2],'sub'))
  if(!next.recent.length)log.append(tag('div','Здесь появятся записи о полезных действиях.','recent'))
  for(const v of next.recent){
   const at=(1100+Math.floor(v.at/50))%1440
   const row=tag('div','','recent')
   row.append(tag('strong',skills[v.skill][0]+' +'+fmt(v.xp)),tag('div',v.source+(v.taught?' · наставник':''),'sub'),
    tag('div','День '+(1+Math.floor((1100+Math.floor(v.at/50))/1440))+' · '+Math.floor(at/60)+':'+String(at%60).padStart(2,'0'),'sub'))
   log.append(row)
  }
  get('careerHint').textContent='↑ ↓ выбор · повтор за час даёт 25%, следующие повторы — 0'
 }
 const open=(t:number)=>{
  if(shown()){close();return}
  tick=t;sheet=undefined
  get('careerName').textContent='Синхронизация…'
  list.replaceChildren();detail.replaceChildren();log.replaceChildren()
  el.showModal()
  send({type:'Journal',open:true})
 }
 return {open,close,shown,receive}
}
