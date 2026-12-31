import {newId} from '../uuid.ts'
import {equipment,fields,jobs,limited,look,opposites,palette,points,roles,skillKeys,skills,styles,traitKeys,traits,tutorial,
 type Look,type Profile,type Role} from './catalog.ts'
import {baseProfile,decodeProfile,encodeProfile,forecast,randomized,rank,validateProfile} from './creation.ts'
import {booth,voice} from './portrait.ts'
import {catalog,definition} from '../inventory/catalog.ts'
import {btn,fmt,get,selected,tag} from './ui.ts'
const tabs=['Облик','Профессия','Навыки','Черты']
const clips=['Покой','Шаг','Присед','Хват']
// Existing original inventory atlas, not a second art set. Job symbols are
// their true starter items; skill/trait symbols are illustrative only.
const cells=new Map([...catalog.keys()].map((id,index)=>[id,index]))
const skillArt=['carry_02','guard_12','guard_10','camp_05','melee_04','ranged_01','med_01','tools_04','pocket_02','tools_16','tools_01','salvage_02','kitchen_10','camp_04','farm_06','signal_02','paper_02','pocket_06']
const traitArt=['guard_12','carry_09','camp_02','camp_04','camp_14','signal_08','guard_10','pantry_11']
function icon(id:string){
 const art=tag('i','','creatorIcon'),index=cells.get(id)
 if(index!==undefined){art.style.backgroundImage='url("/sheets/icon.png")';art.style.backgroundPosition=(index%20)/19*100+'% '+Math.floor(index/20)/19*100+'%'}
 art.setAttribute('aria-hidden','true');return art
}
function rankCells(level:number){
 const el=tag('span','','startRank');el.setAttribute('aria-label','Начальный уровень '+level)
 for(let i=1;i<=3;i++)el.append(tag('i','',i<=level?'filled':''))
 return el
}
const switchTo=<T extends string>(arr:T[],v:T)=>arr.includes(v)?arr.filter(k=>k!==v):[...arr,v]
export function editor(id:string,place:()=>string,audio:()=>AudioContext){
 const panel=get<HTMLDialogElement>('creator'),label=get('roleLabel'),link=get('customize')
 const nav=get('createNav'),poses=get('poses'),edit=get('editArea'),info=get('createInfo'),figure=get<HTMLCanvasElement>('figure')
 const code=get<HTMLInputElement>('profileCode'),share=get('sharePane'),save=get<HTMLButtonElement>('saveBuild')
 const identity=tag('div','','creatorIdentity'),identityCall=tag('strong'),identityName=tag('span')
 identity.append(identityCall,identityName);figure.parentElement!.append(identity)
 // The compact layout keeps the full kit below the two working columns.
 // Offer a direct keyboard/mouse jump rather than depending on nested scroll.
 const kitSummary=get('summary'),jumpKit=btn('Снаряжение ↓',()=>{kitSummary.scrollIntoView({block:'start'});backDraft.focus({preventScroll:true})},'creatorSummaryLink')
 const backDraft=btn('К настройке ↑',()=>{nav.scrollIntoView({block:'start'});jumpKit.focus({preventScroll:true})},'creatorSummaryBack')
 poses.after(jumpKit);kitSummary.prepend(backDraft)
 const storage=()=>['roster-1',id,place()].join('/')
 const lesson=()=>limited(place())
 const recall=()=>decodeProfile(localStorage.getItem(storage())??'',lesson())
 const initial=(role:Role='mechanic')=>baseProfile(role,parseInt(id.slice(0,6),16)||0)
 let chosen=recall()??initial(),draft=structuredClone(chosen)
 let clip=0,turn=1,tab=0,frame=0,last=0,drag:number|undefined
 function refresh(){
  label.textContent=chosen.call+' · '+jobs[chosen.role].name
  for(const key of tutorial){
   const b=get(key)
   b.classList.toggle('active',chosen.role===key)
   selected(b,chosen.role===key)
  }
  link.setAttribute('aria-label','Настроить персонажа · '+label.textContent)
 }
 function saved(p:Profile,remember=true){
  chosen=structuredClone(p)
  if(remember)localStorage.setItem(storage(),encodeProfile(chosen))
  refresh()
 }
 function message(s:string,err=false){info.textContent=s;info.classList.toggle('error',err)}
 function active(){
  const profile=recall()
  if(profile)saved(profile,false)
  else if(lesson()&&!tutorial.includes(chosen.role))saved(initial(),false)
 }
 for(const role of tutorial)get(role).onclick=()=>saved({...chosen,role})
 get('earth').addEventListener('close',active)
 const animation=(now:number)=>{
  if(!panel.open)return
  if(now-last>30){
   booth(figure,draft,turn,clip,now/1000);last=now
  }
  frame=requestAnimationFrame(animation)
 }
 function rotate(n:number){
  turn=(8+turn+n)%8
  get('turnCount').textContent=String(turn+1).padStart(2,'0')+' / 08'
 }
 get('turnBack').onclick=()=>rotate(-1)
 get('turnNext').onclick=()=>rotate(1)
 figure.onpointerdown=e=>{drag=e.clientX;figure.setPointerCapture(e.pointerId)}
 figure.onpointermove=e=>{
  if(drag===undefined||Math.abs(e.clientX-drag)<32)return
  rotate(e.clientX>drag?1:-1);drag=e.clientX
 }
 figure.onpointerup=figure.onpointercancel=()=>{drag=undefined}
 panel.onkeydown=e=>{
  if(e.ctrlKey||e.altKey||e.metaKey||['INPUT','SELECT'].includes(document.activeElement?.tagName??''))return
  if(e.code==='KeyQ'||e.code==='KeyX'){
   change((tab+tabs.length+(e.code==='KeyQ'?-1:1))%tabs.length)
   e.preventDefault()
  }
  if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
   rotate(e.code==='ArrowLeft'?-1:1);e.preventDefault()
  }
 }
 for(const [i,title] of clips.entries()){
  const b=btn(title,()=>{
   clip=i
   Array.from(poses.children).forEach((el,j)=>selected(el as HTMLElement,i===j))
  })
  b.dataset.clip=String(i)
  if(i===3)b.title='Двуручный хват'
  selected(b,i===0);poses.append(b)
 }
 function summary(){
  const job=jobs[draft.role],f=forecast(draft),error=validateProfile(draft,lesson())
  save.disabled=!!error
  identityCall.textContent=draft.call||'Без позывного';identityName.textContent=draft.name||'Без имени'
  get('roleTitle').textContent=job.name
  get('benefit').textContent=job.edge
  const rows=[['Комфортный вес',fmt(f.weight)+' кг'],['Радиус шага',fmt(f.noise)+' м'],['Починка куртки',fmt(f.repair,3)+' с']]
  get('consequences').replaceChildren(...rows.map(([k,v])=>{
   const r=tag('div',k,'row')
   r.append(tag('strong',v));return r
  }))
  const kit=tag('div','','creatorKit')
  for(const [id,n] of Object.entries(equipment(draft))){
   const cell=tag('div','','kitTile');cell.append(icon(id),tag('span',definition(id).name+(n>1?' × '+n:'')));kit.append(cell)
  }
  get('presetKit').replaceChildren(tag('div','СНАРЯЖЕНИЕ','caption'),kit)
  const levels=tag('div','','creatorLevels')
  for(const k of skillKeys.filter(k=>rank(draft,k)>0)){const row=tag('div','','levelLine');row.append(tag('span',skills[k][0]),rankCells(rank(draft,k)));levels.append(row)}
  get('perksList').replaceChildren(tag('div','ПОДГОТОВКА','caption'),levels,
   tag('div',draft.traits.map(k=>traits[k][0]).join(' · ')||'Без черт','sub'))
  const budget=edit.querySelector<HTMLElement>('.creatorBudget')
  if(budget){
   const amount=tab===2?2-draft.bonus.length:points(draft.traits),used=tab===2?draft.bonus.length:draft.traits.length,cap=tab===2?2:4
   budget.classList.toggle('negative',amount<0)
   budget.querySelector('strong')!.textContent=String(amount)
   budget.querySelector('small')!.textContent=used+' / '+cap+' выбрано'
   const strip=budget.querySelector('.budgetCells')!;strip.replaceChildren(...Array.from({length:cap},(_,i)=>tag('i','',i<used?'spent':'')))
  }
  if(!share.hidden&&!error)code.value=encodeProfile(draft)
  const tips=['Внешность не влияет на физические показатели.',
   lesson()?'В свободной игре доступны все 12 профессий.':'Профессию можно изменить до первого входа.',
   'Свободно очков навыков · '+(2-draft.bonus.length),'Свободно очков черт · '+points(draft.traits)]
  message(error||tips[tab],!!error)
 }
 function appearance(){
  const grid=tag('div','','grid')
  edit.append(grid)
  for(const name of ['name','call'] as const){
   const el=tag('label',name==='name'?'Имя':'Позывной')
   const input=tag('input')
   input.id='hero-'+name;input.autocomplete='off'
   input.maxLength=name==='name'?32:16;input.value=draft[name]
   input.oninput=()=>{draft[name]=input.value.trim();summary()}
   el.append(input);grid.append(el)
  }
  for(const k of Object.keys(styles) as (keyof typeof styles)[]){
   const el=tag('label',fields[k]),list=tag('select')
   list.id='look-'+k
   for(const [i,title] of look[k].entries()){
    const item=tag('option',title)
    item.value=String(i);item.selected=draft.look[k]===i
    list.append(item)
   }
   list.onchange=()=>{draft.look[k]=Number(list.value);summary()}
   if(k==='voice'){
    const row=tag('div','','voice')
    const listen=btn('▷',()=>voice(audio(),draft.look.voice))
    listen.setAttribute('aria-label','Послушать голос')
    row.append(list,listen);el.append(row)
   }else el.append(list)
   grid.append(el)
  }
  for(const k of Object.keys(palette) as (keyof typeof palette)[]){
   const group=tag('div',fields[k],'tone'),row=tag('div','','swatch')
   for(const [i,hue] of palette[k].entries()){
    const b=btn('',()=>{draft.look[k]=i;activeColor(row,k);summary()})
    b.setAttribute('aria-label',fields[k]+' '+(i+1));b.style.backgroundColor=hue
    b.dataset.color=k;b.dataset.index=String(i)
    row.append(b)
   }
   group.append(row);edit.append(group);activeColor(row,k)
  }
 }
 function activeColor(row:HTMLElement,k:keyof Look){
  Array.from(row.children).forEach((b,i)=>selected(b as HTMLElement,i===draft.look[k]))
 }
 function chooseSkill(){
  for(const b of edit.querySelectorAll<HTMLButtonElement>('[data-skill]')){
   const k=b.dataset.skill as keyof typeof skills
   selected(b,draft.bonus.includes(k))
   b.querySelector('small')!.textContent=String(rank(draft,k))
   const meter=b.querySelector('.startRank')!;meter.replaceWith(rankCells(Number(b.querySelector('small')!.textContent)))
  }
  summary()
 }
 function budgetCard(title:string,description:string){
  const card=tag('div','','creatorBudget'),header=tag('div','','budgetHeader'),amount=tag('div','','budgetAmount'),cells=tag('div','','budgetCells');
  amount.append(tag('strong'),tag('span','свободно'));header.append(tag('div',title,'caption'),amount)
  card.append(header,tag('p',description),cells,tag('small'));return card
 }
 function change(to:number){
  tab=to
  Array.from(nav.children).forEach((el,i)=>selected(el as HTMLElement,tab===i))
  edit.replaceChildren()
  edit.scrollTop=0
  if(tab===0)appearance()
  const grid=tag('div','','grid')
  if(tab===1){
   edit.append(tag('div',lesson()?'Учебная вылазка · две профессии':'Свободная игра · одна профессия из двенадцати','help sectionLead'),grid)
   for(const role of lesson()?tutorial:roles){
    const j=jobs[role]
    const b=btn('',()=>{
     draft.role=role
     for(const other of grid.querySelectorAll('button'))selected(other,b===other)
     summary()
    },'choice jobChoice')
    b.dataset.job=role
    const head=tag('div','','choiceHead'),name=tag('div','','choiceName')
    name.append(tag('strong',j.name),tag('span',skills[j.primary][0]+' 2 · '+skills[j.second][0]+' 1','sub'))
    head.append(icon(Object.keys(j.kit)[0]),name)
    b.append(head,tag('p',j.edge,'choiceEffect'))
    selected(b,draft.role===role);grid.append(b)
   }
  }
  if(tab===2){
   edit.append(budgetCard('ОЧКИ НАВЫКОВ','Два разных навыка получают по уровню. Нажмите ещё раз, чтобы снять выбор.'),grid)
   for(const key of skillKeys){
    const b=btn('',()=>{
     const next=switchTo(draft.bonus,key)
     if(next.length>2){message('Снимите один из двух выбранных навыков',true);return}
     draft.bonus=next
     chooseSkill()
    },'choice skillChoice')
    b.dataset.skill=key
    const head=tag('div','','choiceHead'),name=tag('div','','choiceName'),title=tag('strong',skills[key][0]),level=tag('small',String(rank(draft,key)))
    title.append(level);name.append(title,rankCells(rank(draft,key)));head.append(icon(skillArt[skillKeys.indexOf(key)]),name)
    b.append(head,tag('p',skills[key][1],'choiceEffect'));grid.append(b)
   }
   chooseSkill()
  }
  if(tab===3){
   edit.append(budgetCard('ОЧКИ ЧЕРТ','До четырёх черт. В начале 2 очка, недостатки возвращают ещё до 4.'))
   for(const sign of [1,-1]){
   const tray=tag('div','','grid traitGrid')
   edit.append(tag('h3',sign>0?'Преимущества':'Недостатки','traitSection'),tray)
   for(const key of traitKeys.filter(k=>Math.sign(traits[k][1])===sign)){
    const [label,cost,hint]=traits[key]
    const b=btn('',()=>{
     const next=switchTo(draft.traits,key)
     if(next.includes(key)&&next.includes(opposites[key]!)){message('Несовместимо с чертой «'+traits[opposites[key]!][0]+'»',true);return}
     if(next.length>4){message('Максимум четыре черты',true);return}
     draft.traits=next
     selected(b,next.includes(key))
     summary()
    },'choice traitChoice '+(sign>0?'positiveTrait':'negativeTrait'))
    b.dataset.trait=key
    const head=tag('div','','choiceHead'),name=tag('div','','choiceName'),title=tag('strong',label)
    title.append(tag('small',(cost>0?'−':'+')+Math.abs(cost),'traitPrice'))
    name.append(title);head.append(icon(traitArt[traitKeys.indexOf(key)]),name)
    b.append(head,tag('p',hint,'choiceEffect'));selected(b,draft.traits.includes(key));tray.append(b)
   }
   }
  }
  summary()
 }
 tabs.forEach((title,i)=>nav.append(btn(title,()=>change(i))))
 let birth:((code:string)=>void)|undefined
 function open(onCreate?:(code:string)=>void){
  birth=onCreate
  active()
  draft=onCreate?initial():structuredClone(chosen)
  get('createTitle').textContent=onCreate?'Преемник':'Новый персонаж'
  get('modeTitle').textContent=onCreate?'Личный опыт начнётся заново':lesson()?'Зелёная лампа':'Свободная игра'
  share.hidden=true
  change(0);rotate(0);panel.showModal()
  frame=requestAnimationFrame(animation)
 }
 link.onclick=()=>open()
 get('exitCreator').onclick=()=>panel.close()
 panel.onclose=()=>{cancelAnimationFrame(frame);drag=undefined}
 get('randomize').onclick=()=>{draft=randomized(newId(),lesson());change(tab)}
 get('shareBuild').onclick=()=>{
  share.hidden=!share.hidden
  if(share.hidden){summary();return}
  code.value=validateProfile(draft,lesson())?'':encodeProfile(draft)
  message('Скопируйте код или вставьте другой, чтобы загрузить его параметры.')
  code.focus();code.select()
 }
 get('hideShare').onclick=()=>{share.hidden=true;summary()}
 get('loadBuild').onclick=()=>{
  const parsed=decodeProfile(code.value.trim(),lesson())
  if(!parsed){message('Код неверный или профессия недоступна в этом режиме',true);return}
  draft=parsed;share.hidden=true;change(0);message('Сборка загружена')
 }
 save.onclick=()=>{
  if(validateProfile(draft,lesson())){summary();return}
  if(birth)birth(encodeProfile(draft))
  else saved(draft)
  panel.close()
 }
 refresh()
 return {successor:open,reset:()=>{if(panel.open&&birth)panel.close();birth=undefined},code:()=>{active();return encodeProfile(chosen)},sync:(p:Profile)=>saved(p)}
}
