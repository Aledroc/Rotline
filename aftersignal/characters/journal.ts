import {skills,skillKeys,traits,type Skill} from './catalog.ts'
import {choices,cost,day,type Track,type Sheet} from './growth.ts'
import {btn,fmt,get,selected,tag} from './ui.ts'

/** Same ordered skill IDs and exact authoritative progression, displayed as
 * native field-journal groups and branching diagrams. No simulated perks. */
const chapters=[{title:'Полевые навыки',keys:skillKeys.slice(0,6)},{title:'Ремесло и помощь',keys:skillKeys.slice(6,13)},{title:'Среда и общение',keys:skillKeys.slice(13)}]
function levelStrip(level:number,large=false){
 const row=tag('div','','levelStrip'+(large?' numbered':''))
 row.setAttribute('role','img');row.setAttribute('aria-label','Уровень '+level+' из 10')
 for(let i=1;i<=10;i++){
  const node=tag('span',large?String(i):'',(i<=level?'complete':'future')+(i===level?' current':'')+((i===3||i===7)&&large?' milestone':''))
  row.append(node)
 }
 return row
}
function xpMeter(level:number,xp:number){
 const prog=tag('progress');prog.max=cost(level);prog.value=level===10?prog.max:xp;prog.setAttribute('aria-label','Опыт текущего уровня');return prog
}
export function journal(send:(packet:object)=>void,toggleCode=()=> 'KeyJ',sectionCodes=():readonly [string,string]=>['KeyQ','KeyX']){
 const el=get<HTMLDialogElement>('career'),list=get('skillList'),detail=get('specialization'),log=get('experience')
 let skill:Skill='mechanics',sheet:Sheet|undefined,tick=0
 const shown=()=>el.open
 let chapter:'skills'|'practice'='skills'
 function showChapter(next:'skills'|'practice'){
  chapter=next;el.dataset.chapter=chapter
  selected(get('careerSkills'),next==='skills');selected(get('careerPractice'),next==='practice')
  detail.hidden=next==='practice';log.hidden=next==='skills'
 }
 get('careerSkills').onclick=()=>showChapter('skills')
 get('careerPractice').onclick=()=>showChapter('practice')
 const close=()=>{if(shown())el.close()}
 get('closeCareer').onclick=close
 get('backJournal').onclick=close
 el.onclose=()=>send({type:'Journal',open:false})
 el.onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey)return
  if(e.code===toggleCode()){close();e.preventDefault();e.stopPropagation();return}
  const [previous,next]=sectionCodes()
  if(!['ArrowUp','ArrowDown',previous,next].includes(e.code)||!sheet)return
  e.preventDefault()
  const direction=e.code==='ArrowUp'||e.code===previous?-1:1
  choose(skillKeys[(skillKeys.indexOf(skill)+direction+skillKeys.length)%skillKeys.length])
 }
 function perks(k:Track,level:number,options:number[]){
  if(!Object.hasOwn(choices,k))return
  detail.append(tag('div','СПЕЦИАЛИЗАЦИЯ · ВЫБЕРИТЕ ОДНУ ИЗ ДВУХ ВЕТВЕЙ','caption branchHeading'))
  const tree=tag('div','','branchTree'),perks=choices[k]
  for(let i=0;i<perks.length;i++){
   const tier=2*(i+1),which=options[i],entry=perks[i],ready=which===undefined&&level>=tier&&i===options.length
   const row=tag('div','','branchTier '+(which!==undefined?'chosenTier':ready?'readyTier':'lockedTier'))
   const header=tag('div','','branchHeader');header.append(tag('span',String(tier).padStart(2,'0'),'tierNumber'),tag('strong','Уровень '+tier),tag('span',which!==undefined?'Выбрано':ready?'Доступен выбор':'Закрыто','tierStatus'))
   row.append(header)
   if(ready)row.append(tag('p','Выбор постоянный. Возьмите один бонус.','sub branchHelp'))
   const split=tag('div','','branchSplit');split.setAttribute('aria-label','Два варианта специализации, уровень '+tier)
   for(let n=0;n<2;n++){
    const chosen=which===n,excluded=which!==undefined&&!chosen
    if(ready){
     const pick=btn('',()=>send({type:'Specialize',revision:sheet!.revision,skill:k,tier,option:n}),'perk branchCard readyBranch')
     pick.dataset.tier=String(tier);pick.dataset.option=String(n)
     pick.append(tag('span','Ветвь '+(n===0?'А':'Б')+' · выбрать','branchStatus'),tag('strong',entry[2*n]),tag('span',entry[2*n+1],'sub'))
     split.append(pick)
    }else{
     const card=tag('div','','branchCard '+(chosen?'chosenBranch':excluded?'excludedBranch':'lockedBranch'))
     card.append(tag('span',chosen?'✓ Выбрана':excluded?'Не выбрана':'Ветвь '+(n===0?'А':'Б'),'branchStatus'),tag(chosen?'h3':'strong',entry[2*n]),tag('span',entry[2*n+1],'sub'))
     split.append(card)
    }
   }
   row.append(split);tree.append(row)
  }
  detail.append(tree)
 }
 function choose(k:Skill,scroll=true){
  if(scroll)showChapter('skills')
  skill=k
  const g=sheet!.skills[k],name=skills[k]
  for(const node of list.querySelectorAll('button')){
   const active=node.dataset.key===k
   selected(node,active)
   if(scroll&&active)node.scrollIntoView({block:'nearest'})
  }
  const profile=tag('div','','skillProfile'),heading=tag('div','','skillHeader'),title=tag('div')
  title.append(tag('div','ТЕКУЩИЙ НАВЫК','caption'),tag('h3',name[0]),tag('p',name[1],'sub'))
  const badge=tag('div','','levelBadge');badge.append(tag('strong',String(g.level).padStart(2,'0')),tag('span','ИЗ 10'))
  heading.append(title,badge);profile.append(heading,levelStrip(g.level,true))
  const xp=tag('div','','skillXP');xp.append(tag('span','Опыт уровня'),tag('strong',g.level===10?'Достигнут предел':fmt(g.xp)+' / '+cost(g.level)+' XP'))
  profile.append(xp,xpMeter(g.level,g.xp))
  const nextTier=2+2*g.perks.length
  if(Object.hasOwn(choices,k)&&g.level>=nextTier){
   const jump=btn('Перейти к выбору · уровень '+nextTier,()=>{const choice=detail.querySelector<HTMLButtonElement>('[data-tier="'+nextTier+'"]');choice?.scrollIntoView({block:'nearest'});choice?.focus({preventScroll:true})},'jumpBranch')
   profile.append(jump)
  }
  detail.replaceChildren(profile)
  if(sheet!.mentored?.includes(k))detail.append(tag('p',g.level<3?'Дневник · +20% к опыту до уровня 3':'Дневник · обучение завершено','mentorNote'))
  const passive=tag('div','','passiveMilestones'),headingPassive=tag('div','ПРОФЕССИОНАЛЬНЫЕ ПОРОГИ','caption')
  detail.append(headingPassive)
  for(const [tier,label] of [[3,name[2]],[7,name[3]]] as const){
   const achieved=tier<=g.level,b=tag('div','','milestoneCard '+(achieved?'met':'locked'))
   const stamp=tag('div','','milestoneStamp');stamp.append(tag('strong',String(tier)),tag('span',achieved?'Открыто':'Закрыто'))
   b.append(stamp,tag('p',label));passive.append(b)
  }
  detail.append(passive)
  perks(k as Track,g.level,g.perks)
  if(scroll)detail.scrollTop=0
 }
 const receive=(next:Sheet)=>{
  if(!shown())return
  const first=!sheet,active=document.activeElement as HTMLElement|undefined,focusSkill=active?.dataset.key,focusTier=active?.dataset.tier,focusOption=active?.dataset.option
  sheet=next
  if(first)skill=skillKeys.find(k=>Object.hasOwn(choices,k)&&next.skills[k].level>=2+next.skills[k].perks.length*2)??
   next.recent[0]?.skill??skillKeys.slice().sort((a,b)=>next.skills[b].level-next.skills[a].level)[0]
  const profile=next.profile
  get('careerName').textContent=profile.name+' · '+profile.call+' · '+next.job
  list.replaceChildren()
  for(const group of chapters){
   list.append(tag('div',group.title,'skillGroup'))
   for(const key of group.keys){
    const g=next.skills[key],available=Object.hasOwn(choices,key)&&g.level>=2+2*g.perks.length
    const b=btn('',()=>choose(key),'skillRow');b.dataset.key=key
    const line=tag('div','','skillRowHead');line.append(tag('strong',skills[key][0]),tag('span',available?'Выбор ↑':String(g.level).padStart(2,'0'),available?'skillReady':'skillRank'))
    b.append(line,levelStrip(g.level),xpMeter(g.level,g.xp));list.append(b)
   }
  }
  choose(skill,first)
  // The chosen button is replaced by an immutable outcome. Keep focus inside
  // the dialog so Q/X and arrow navigation survive authoritative confirmation.
  const skillButton=(key:string)=>list.querySelector<HTMLButtonElement>('[data-key="'+CSS.escape(key)+'"]')
  if(focusTier&&focusOption){
   const option=detail.querySelector<HTMLButtonElement>('[data-tier="'+CSS.escape(focusTier)+'"][data-option="'+CSS.escape(focusOption)+'"]')
   ;(option??skillButton(skill))?.focus({preventScroll:true})
  }else if(focusSkill||first)skillButton(focusSkill??skill)?.focus({preventScroll:true})
  const left=3-(Math.floor(tick/day)===next.lessonDay?next.lessons:0),mentor=tag('div','','mentorCard')
  mentor.append(tag('div','НАСТАВНИЧЕСТВО','caption'),tag('h3','Наставник · '+left+' из 3'))
  const slots=tag('div','','lessonSlots');slots.setAttribute('role','img');slots.setAttribute('aria-label','Осталось '+left+' из трёх уроков')
  for(let n=0;n<3;n++)slots.append(tag('span',String(n+1),n<left?'available':'spent'))
  mentor.append(slots,tag('p','Бонус +20% рядом с напарником, опережающим на 3 уровня.','sub'));log.replaceChildren(mentor)
  if(next.profile.traits.length){const marks=tag('div','','journalTraits');marks.append(tag('div','ОСОБЕННОСТИ','caption'));for(const t of next.profile.traits)marks.append(tag('div',traits[t][0]+' · '+traits[t][2],'sub'));log.append(marks)}
  log.append(tag('div','ХРОНОЛОГИЯ ПРАКТИКИ','caption practiceHeading'))
  if(!next.recent.length)log.append(tag('div','Здесь появятся записи о полезных действиях.','recent'))
  for(const v of next.recent){
   const at=(1100+Math.floor(v.at/50))%1440
   const row=tag('div','','recent'),head=tag('div','','practiceHead')
   head.append(tag('strong',skills[v.skill][0]),tag('span','+'+fmt(v.xp)+' XP','practiceXP'))
   row.append(head,tag('div',v.source+(v.taught?' · наставник':''),'sub'),
    tag('div','День '+(1+Math.floor((1100+Math.floor(v.at/50))/1440))+' · '+Math.floor(at/60)+':'+String(at%60).padStart(2,'0'),'practiceDate'))
   log.append(row)
  }
  get('careerHint').textContent='↑ ↓ выбор · повтор за час даёт 25%, следующие повторы — 0'
 }
 const open=(t:number)=>{
  if(shown()){close();return}
  tick=t;sheet=undefined;showChapter('skills')
  get('careerName').textContent='Синхронизация…'
  list.replaceChildren();detail.replaceChildren();log.replaceChildren()
  el.showModal()
  send({type:'Journal',open:true})
 }
 return {open,close,shown,receive}
}
