import type {World} from '../sim.ts'
import type {HealthView} from './aid.ts'
import {btn,fmt,get,selected,tag} from '../characters/ui.ts'
import {zones} from './model.ts'
import {diagram,symbol} from './diagram.ts'
import {localCare,memories,phase,readings,remaining,reserves} from './summary.ts'
import {needWarning} from './care-session.ts'

export function healthPanel(id:string,send:(packet:object)=>void,create:(fn:(code:string)=>void)=>void,toggleCode=()=> 'KeyH',toggleLabel=()=> 'H',keyHint=(s:string)=>s,sectionCodes=():readonly [string,string]=>['KeyQ','KeyX']){
 const popup=get<HTMLDialogElement>('health'),pick=get<HTMLSelectElement>('bodyZone')
 const injured=get('injuryHint'),mild=get('gore'),automatic=get('autoResist')
 const hint=diagram(),art=diagram(i=>select(patient,i))
 const hudText=tag('span')
 const privacy=()=>localStorage.getItem('lessBlood')==='true'
 function display(){
  selected(mild,privacy())
  mild.textContent=privacy()?'Показать кровь':'Скрыть кровь'
  const enabled=localStorage.getItem('autoResist')==='true'
  selected(automatic,enabled)
  automatic.textContent=enabled?'Автосопротивление включено':'Автосопротивление выключено'
 }
 mild.onclick=()=>{localStorage.setItem('lessBlood',String(!privacy()));display()}
 automatic.onclick=()=>{
  localStorage.setItem('autoResist',String(localStorage.getItem('autoResist')!=='true'))
  display();window.dispatchEvent(new Event('rotline-resist-mode'))
 }
 display()
 for(const [i,name] of zones.entries()){
  const option=tag('option',name)
  option.value=String(i);pick.append(option)
 }
 get('bodyArt').append(art.svg)
 const vitals=get('bodyVitals'),vitalTitle=tag('strong'),vitalValue=tag('span'),vitalMeter=tag('div','','healthMeter')
 vitalMeter.setAttribute('role','meter');vitalMeter.setAttribute('aria-label','Жизнь');vitalMeter.setAttribute('aria-valuemin','0');vitalMeter.setAttribute('aria-valuemax','100')
 const vitalHeader=tag('div','','healthVitalHead');vitalHeader.append(vitalTitle,vitalValue);vitalMeter.append(tag('i'))
 vitals.replaceChildren(tag('div','ОБЩЕЕ СОСТОЯНИЕ','caption'),vitalHeader,vitalMeter)
 const legend=tag('div','','healthLegend')
 for(const [glyph,label,cls] of [['!','Кровь','bleed'],['◆','Осложнение','complication'],['＋','Повязка','wrapped'],['·','Травма','injured']]){const item=tag('span','','legendItem '+cls);item.append(tag('b',glyph),tag('span',label));legend.append(item)}
 get('bodyArt').after(legend)
 injured.append(hint.svg,hudText)
 const shown=()=>popup.open
 let healthTab:'wounds'|'stats'='wounds',pendingReading:string|undefined
 function showTab(tab:'wounds'|'stats'){
  healthTab=tab;popup.dataset.healthTab=tab
  selected(get('healthWounds'),tab==='wounds');selected(get('healthStats'),tab==='stats')
  get('procedures').hidden=tab==='stats';get('conditionColumn').hidden=tab==='wounds'
 }
 get('healthWounds').onclick=()=>showTab('wounds')
 get('healthStats').onclick=()=>showTab('stats')

 const progress=tag('progress'),jobTitle=tag('strong')
 const cancel=btn('Прервать',()=>send({x:0,y:0,key:'Escape'}))
 get('currentCare').append(jobTitle,progress,cancel)
 const incomingBox=tag('div');incomingBox.id='incomingCare';incomingBox.hidden=true;get('phase').after(incomingBox)
 let view:HealthView|undefined,past='',life=0,lastPaint=-1,sequence=0,desired=-1,patient=id
 const state=new Map<string,string>()
 function sendChoice(who:string,zone:number){
  desired=zone;patient=who
  send({type:'Health',open:true,who,zone,viewSeq:++sequence})
 }
 function select(who:string,zone=-1){
  if(!shown())return
  sendChoice(who,zone)
 }
 function open(tab:'wounds'|'stats'='wounds',reading?:string){
  if(shown())return
  display();showTab(tab);pendingReading=reading
  get('healthReturn').textContent=toggleLabel()+' '+keyHint('вернуться · Q / X сменить зону · время идёт')
  state.clear();view=undefined;lastPaint=-1
  get('patients').replaceChildren();get('careActions').replaceChildren()
  get('careMain').hidden=true
  get('healthTitle').textContent='Осмотр…'
  popup.showModal()
  sendChoice(id,-1)
 }
 function close(){
  if(shown())popup.close()
  send({type:'Health',open:false})
  view=undefined
 }
 get('healthClose').onclick=close
 popup.oncancel=event=>{event.preventDefault();close()}
 function key(e:KeyboardEvent){
  if(!shown()||get<HTMLDialogElement>('creator').open||e.altKey||e.ctrlKey||e.metaKey)return false
  if(e.code===toggleCode()||e.code==='Escape'){close();return true}
  const [previous,next]=sectionCodes()
  if((e.code===previous||e.code===next)&&view){
   select(patient,((desired>=0?desired:view.zone)+(e.code===previous?-1:1)+zones.length)%zones.length)
   return true
  }
  return false
 }
 pick.onchange=()=>{if(view)select(patient,Number(pick.value))}
 function render(w:World,v:HealthView){
  const me=w.players[id],p=w.players[v.who]
  if(!p||!me)return
  get('careMain').hidden=false
  const i=v.zone,own=v.who===id,b=p.vital,dead=!!b.deceased
  const refresh=(k:string,sig:unknown,run:(el:HTMLElement)=>void)=>{
   const next=JSON.stringify(sig)
   if(state.get(k)===next)return
   state.set(k,next);run(get(k))
  }
  const link=v.people.filter(k=>w.players[k])
  get('healthTitle').textContent=p.profile.name
  refresh('patients',[v.who,link.map(k=>[k,w.players[k].profile.call,!!w.players[k].vital.down])],el=>{
   el.replaceChildren(...link.map(key=>{
    const q=w.players[key]
    const button=btn((key===id?'Вы · ':'')+q.profile.call+(q.vital.down?' · SOS':''),()=>select(key))
    button.dataset.patient=key
    selected(button,key===v.who)
    return button
   }))
  })
  const hp=Math.max(0,Math.min(100,Math.ceil(p.hp)))
  vitalTitle.textContent=dead?'Погибший герой':b.down?'Критическое состояние':'Жизнь'
  vitalValue.textContent=hp+' / 100';vitalMeter.style.setProperty('--health',hp+'%');vitalMeter.setAttribute('aria-valuenow',String(hp));vitals.classList.toggle('critical',dead||!!b.down||hp<25)
  art.update(p.body,i)
  pick.value=String(i)
  pick.hidden=dead
  get('bodyArt').inert=dead
  const rows=p.body.map((z,j)=>({j,status:symbol(z)})).filter(a=>a.status)
  refresh('injuredZones',[rows,i,dead],el=>{
   el.replaceChildren(...rows.map(({j,status})=>{
    const b=btn(status+' '+zones[j],()=>select(v.who,j))
    selected(b,j===i)
    b.disabled=dead
    return b
   }))
   if(!rows.length&&!dead)el.append(tag('p','Видимых травм нет.','sub'))
  })
  get('phase').replaceChildren(phase(w,p,own))
  const incoming=v.incoming??[]
  if(incoming.length&&healthTab==='stats'&&state.get('incomingCare')!==JSON.stringify(incoming))showTab('wounds')
  refresh('incomingCare',incoming,el=>{
   el.hidden=!incoming.length;el.replaceChildren()
   for(const action of incoming){
    const card=tag('div','','warning local')
    card.append(tag('strong',action.call+' · '+action.label),tag('p','Помощь вам · оставайтесь на месте','sub'))
    const bar=tag('progress');bar.max=Math.max(1,action.until-action.start);bar.dataset.aid=action.key
    bar.setAttribute('aria-label','Входящая помощь');card.append(bar)
    card.append(btn('Отказаться от помощи',()=>send({type:'Aid',key:action.key,who:id,zone:action.zone})))
    el.append(card)
   }
  })
  for(const bar of incomingBox.querySelectorAll('progress')){
   const action=incoming.find(x=>x.key===bar.dataset.aid)
   if(action)bar.value=Math.max(0,Math.min(bar.max,w.t-action.start))
  }
  const job=me.vital.job
  get('localCare').hidden=dead||!!b.down
  if(!dead&&!b.down)get('localCare').replaceChildren(localCare(p,i,w.t,v.medical,v.forecast))
  refresh('careActions',[v.who,i,v.actions,b.deceased,!!job],el=>{
   el.replaceChildren()
   if(dead){
    const record=b.deceased!
    const next=btn('Создать нового героя',()=>create(code=>send({type:'Successor',record,build:code})),'newLife')
    next.id='nextLife'
    el.append(next,tag('p','Ищите прежние вещи по последней точке в журнале потерь.','sub'))
    return
   }
   if(job)return
   if(!v.actions.length){
    el.append(tag('p',own?'Выберите раненую зону. Для помощи другому игроку подойдите ближе чем на 1,4 м.':'Для этой зоны подходящих средств нет.','sub'))
    return
   }
   const personal=v.actions.filter(action=>action.source!=='station'),station=v.actions.filter(action=>action.source==='station')
   if(personal.length)el.append(tag('div','ДЕЙСТВИЯ','caption'))
   for(const action of [...personal,...station]){
    if(action===station[0])el.append(tag('div','ОБЩИЙ ЗАПАС ПЕРЕВЯЗОЧНОЙ','caption'))
    const b=btn(action.title,()=>send({type:'Aid',key:action.key,who:v.who,zone:i}),'careAction '+(action.reason?'unavailable':'available'))
    b.dataset.op=action.op
    if(action.source){b.dataset.careSource=action.source;if(action.sourceLabel)b.append(tag('span','Из общего запаса · '+action.sourceLabel,'sub'))}
    if(action.reason){
     b.disabled=true;b.append(tag('span',keyHint(action.reason),'sub'))
    }else if(action.ms)b.append(tag('span',fmt(Math.ceil(action.ms/50)/20)+' с · оставайтесь на месте','sub'))
    el.append(b)
   }
  })
  get('currentCare').hidden=!job
  if(job){
   jobTitle.textContent=job.label+' · '+remaining(job.until,w.t)
   progress.max=Math.max(1,job.until-job.start)
   progress.value=w.t-job.start
   progress.setAttribute('aria-label',job.label)
  }
  const feedback=me.notice&&w.t<me.notice.until?keyHint(me.notice.text):''
  if(get('careResponse').textContent!==feedback)get('careResponse').textContent=feedback
  refresh('reserves',[v.water,w.settlement.debt],el=>el.replaceChildren(reserves(w,v)))
  const stats=readings(p,own?w.insights?.rest:undefined).map(([label,num,bad,note])=>({label,num:Math.ceil(num),bad,note}))
  refresh('conditionList',[stats,dead],el=>{
   el.replaceChildren()
   if(dead)return
   el.append(tag('div','САМОЧУВСТВИЕ','caption healthConditionHeading'))
   for(const {label,num,bad,note} of stats){
    const row=tag('div','','reading'+((bad?num>60:num<25)?' urgent':''))
    row.dataset.reading=label
    const bar=tag('i')
    bar.style.setProperty('--value',num+'%')
    bar.setAttribute('role','meter');bar.setAttribute('aria-label',label);bar.setAttribute('aria-valuemin','0');bar.setAttribute('aria-valuemax','100');bar.setAttribute('aria-valuenow',String(num))
    row.append(tag('strong',label),tag('span',String(num)),bar,tag('p',note,'sub'))
    el.append(row)
   }
  })
  if(pendingReading&&healthTab==='stats'){
   const row=Array.from(get('conditionList').querySelectorAll<HTMLElement>('[data-reading]')).find(el=>el.dataset.reading===pendingReading)
   if(row){pendingReading=undefined;row.scrollIntoView({block:'nearest'})}
  }
  refresh('memories',v.journal,el=>el.replaceChildren(memories(v)))
 }
 function update(w:World){
  const p=w.players[id],b=p.vital
  const death=b.deceased??''
  const firstDeath=!!death&&past!==death
  if(life&&life!==b.life&&shown())close()
  life=b.life;past=death
  const problem=p.body.some(z=>z.trauma||z.loss||z.complication)
  const need=needWarning(p)
  // Reserve status already carries these actionable details in the same
  // compact field instrument; reserve the wound row for distinct warnings.
  const repeated=!!need
  injured.hidden=!(problem||death||b.down||b.syndrome||need&&!repeated)
  if(!injured.hidden){
   hint.update(p.body)
   const label=death?'Новый герой':b.down?'SOS · '+Math.ceil((b.down.until-w.t)/20)+' с':b.syndrome?'◎ Синдром':problem?'Травма':need
   if(hudText.textContent!==toggleLabel()+' · '+label)hudText.textContent=toggleLabel()+' · '+label
  }
  if(firstDeath){
   if(shown())close()
   return true
  }
  if(view&&shown()&&lastPaint!==w.t&&(lastPaint<0||w.t-lastPaint>=2)){
   lastPaint=w.t;render(w,view)
  }
  return false
 }
 return {open,close,update,shown,key,privacy,receive(data:HealthView,viewSeq:number){
  if(!shown()||viewSeq!==sequence)return
  view=data;desired=data.zone;patient=data.who;lastPaint=-1
 },reset(){
  if(shown())popup.close()
  past='';life=0;view=undefined;injured.hidden=true
 }}
}
