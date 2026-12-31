type Member={id?:string;name?:string;call?:string;online?:boolean}
type Group={code:string;region:string;members:Member[]|number;leader?:string}
const $=(id:string)=>document.getElementById(id)!
const valid=(v:unknown):v is Group=>!!v&&typeof v==='object'&&typeof (v as Group).code==='string'&&typeof (v as Group).region==='string'&&
 (Array.isArray((v as Group).members)||Number.isSafeInteger((v as Group).members))
export function partyPanel(id:string,region:()=>string,proof:()=>string|undefined,selectRegion:(key:string)=>void,live:()=>boolean,send:(packet:object)=>void){
 const dialog=$('partyWindow') as HTMLDialogElement,input=$('partyInput') as HTMLInputElement,codeField=$('partyCode') as HTMLInputElement
 const key='rotline:party:'+id
 let state:Group|undefined,busy=false
 try{const v=JSON.parse(sessionStorage.getItem(key)??'null');if(valid(v))state=v}catch{}
 const notice=(text:string)=>{$('partyNotice').textContent=text}
 function render(){
  $('partyLabel').textContent=state?state.code:'Не в группе'
  $('partyEmpty').hidden=!!state;$('partyActive').hidden=!state
  $('partyHelp').textContent=live()&&!state?'Создайте группу прямо в мире, передайте код другу. Чтобы присоединиться к чужому району, вернитесь в главное меню.':'Создайте группу для выбранного района. Передайте код другу: новый герой появится возле живого участника, если рядом безопасно. Сохранённые герои возвращаются на прежнее место.'
  ;($('partyJoin') as HTMLButtonElement).disabled=busy||live()
  input.disabled=busy||live();($('partyCreate') as HTMLButtonElement).disabled=busy
  $('partyRegion').hidden=!state||live()||state.region===region()
  codeField.value=state?.code??''
  $('partyMembers').replaceChildren()
  if(state){
   if(Array.isArray(state.members)){
    for(const m of state.members){const row=document.createElement('div');row.className='party-member';row.dataset.online=String(!!m.online)
     const name=document.createElement('span'),status=document.createElement('span')
     name.textContent=m.call||m.name||'Участник';status.textContent=(m.id===state.leader?'Лидер · ':'')+(m.online?'В мире':'Ожидает');row.append(name,status);$('partyMembers').append(row)}
   }else $('partyMembers').textContent='Участников: '+state.members
  }
 }
 function save(value:Group|undefined){
  const changed=!!state!==!!value
  state=value
  try{if(value)sessionStorage.setItem(key,JSON.stringify(value));else sessionStorage.removeItem(key)}catch{}
  render()
  if(changed&&!busy)focusAction()
 }
 function focusAction(retry=false){
  const focused=document.activeElement
  if(!dialog.open||focused&&focused!==document.body&&focused!==dialog&&!focused.closest('[hidden]'))return
  if(state)codeField.focus()
  else if(retry&&!live()){input.focus();input.select()}
  else $('partyCreate').focus()
 }
 async function call(action:'create'|'resolve'|'leave'){
  if(busy)return
  const token=proof();if(!token){notice('Для групп требуется защищённый HTTPS или localhost.');return}
  if(action==='resolve'&&!input.value.trim()){notice('Введите код друга.');input.focus();return}
  busy=true;render();notice('Подключаемся…')
  try{
   const res=await fetch('/party',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action,region:region(),id,proof:token,...(action==='resolve'?{code:input.value.trim().toUpperCase()}: {})})})
   const result=await res.json()
   if(!res.ok)throw Error(typeof result.error==='string'?result.error:'Группа временно недоступна.')
   if(action==='leave'){save(undefined);notice('Вы покинули группу.');return}
   if(!valid(result))throw Error('Не удалось получить данные группы.')
   save(result)
   if(!live()&&result.region!==region())selectRegion(result.region)
   if(live())send({type:'PartyRefresh'})
   notice(action==='create'?'Код готов. Отправьте его другу.':'Вы в группе. Нажмите «Войти в мир».')
  }catch(error){notice(error instanceof Error?error.message:'Не удалось выполнить действие.')}
  finally{busy=false;render();focusAction(action==='resolve')}
 }
 $('partyCreate').onclick=()=>void call('create');$('partyJoin').onclick=()=>void call('resolve')
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(!live())void call('resolve')}}
 $('partyCopy').onclick=async()=>{if(!state)return;try{await navigator.clipboard.writeText(state.code);notice('Код скопирован.')}catch{codeField.focus();codeField.select();notice('Выделен код. Скопируйте его.')}} 
 $('partyRegion').onclick=()=>{if(state&&!live()){selectRegion(state.region);render();notice('Район группы выбран.')}}
 $('partyLeave').onclick=()=>{if(live()){send({type:'PartyLeave'});notice('Покидаем группу…')}else void call('leave')}
 function close(){if(dialog.open)dialog.close()}
 $('partyClose').onclick=close
 function open(){render();notice('');dialog.showModal();(state?codeField:$('partyCreate')).focus()}
 render()
 return {open,close,shown:()=>dialog.open,active:()=>!!state&&state.region===region(),mismatch:()=>!!state&&state.region!==region(),
  receive(value:unknown,message?:unknown){if(value===null){save(undefined);if(dialog.open)notice('Вы не в группе.')}else if(valid(value))save(value);if(typeof message==='string')notice(message)}
 }
}
