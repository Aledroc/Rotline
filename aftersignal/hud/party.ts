import type {PartyState,PartyPreview,PartyMember} from '../network/party.ts'
import {partyChatText,partyChatHistory,partyChatRows} from '../network/party-chat.ts'
type Action='create'|'resolve'|'accept'|'cancel'|'invite'|'status'|'leave'
const $=(id:string)=>document.getElementById(id)!
const b=(id:string)=>$(id) as HTMLButtonElement
const valid=(v:unknown):v is PartyState=>!!v&&typeof v==='object'&&typeof (v as PartyState).code==='string'&&typeof (v as PartyState).region==='string'&&Array.isArray((v as PartyState).members)&&!(v as PartyPreview).preview
const previewValid=(v:unknown):v is PartyPreview=>!!v&&typeof v==='object'&&(v as PartyPreview).preview===true&&typeof (v as PartyPreview).ticket==='string'&&typeof (v as PartyPreview).region==='string'&&Array.isArray((v as PartyPreview).members)&&Number.isFinite((v as PartyPreview).acceptUntil)&&Number.isFinite((v as PartyPreview).serverNow)
export function partyPanel(id:string,region:()=>string,proof:()=>string|undefined,selectRegion:(key:string)=>void,live:()=>boolean,send:(packet:object)=>void,regionName=(key:string)=>key){
 const dialog=$('partyWindow') as HTMLDialogElement,input=$('partyInput') as HTMLInputElement,codeField=$('partyCode') as HTMLInputElement
 const key='rotline:party:'+id,pendingKey=key+':pending'
 const chat=partyChatHistory(),chatInput=$('partyChatInput') as HTMLInputElement,chatLog=$('partyChatLog'),chatBlock=$('partyChatBlock')
 let chatActive=false,outgoing:{text:string,until:number}|undefined
 let state:PartyState|undefined,pending:PartyPreview|undefined,busy=false,inviteDeadline=0,acceptDeadline=0,timer:number|undefined
 try{const v=JSON.parse(sessionStorage.getItem(key)??'null');if(valid(v))state=v;const p=JSON.parse(sessionStorage.getItem(pendingKey)??'null');if(previewValid(p))pending=p}catch{}
 const notice=(text:string)=>{$('partyNotice').textContent=text}
 const chatFeedback=(text:string)=>{const status=$('partyChatStatus');status.textContent=text;status.hidden=!text}
 function updateChat(){
  chatBlock.hidden=!(state&&chatActive&&live());chatInput.disabled=chatBlock.hidden
  if(outgoing&&performance.now()>=outgoing.until){outgoing=undefined;chatFeedback('Нет подтверждения · проверьте связь; повторите вручную при необходимости')}
  b('partyChatSend').disabled=chatBlock.hidden||!!outgoing||!chatInput.value.trim()
 }
 function resetChat(){chat.reset();chatActive=false;outgoing=undefined;chatLog.replaceChildren();chatInput.value='';chatFeedback('');updateChat()}
 function submitChat(){
  if(!chatActive||!live()||!state||outgoing)return
  const text=partyChatText(chatInput.value);if(!text){chatFeedback('До 160 символов без управляющих знаков');return}
  outgoing={text,until:performance.now()+4000};chatFeedback('Отправляем…');updateChat();send({type:'PartyChat',text})
 }
 function receiveChat(value:unknown,error:unknown){
  if(!chatActive)return
  if(typeof error==='string'){outgoing=undefined;chatFeedback(error);updateChat();return}
  const message=chat.receive(value);if(!message)return
  const row=document.createElement('div'),name=document.createElement('strong'),text=document.createElement('span');row.className='party-chat-row';row.dataset.self=String(message.from===id);name.textContent=(message.from===id?'Вы · ':'')+message.call+': ';text.textContent=message.text;row.append(name,text);chatLog.append(row)
  while(chatLog.childElementCount>partyChatRows)chatLog.firstElementChild?.remove();chatLog.scrollTop=chatLog.scrollHeight
  if(message.from===id&&outgoing?.text===message.text){if(partyChatText(chatInput.value)===outgoing.text)chatInput.value='';outgoing=undefined;chatFeedback('')}
  updateChat()
 }
 const remaining=(deadline:number)=>Math.max(0,Math.ceil((deadline-performance.now())/1000))
 const clock=(secs:number)=>Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0')
 function roster(target:string,members:PartyMember[],leader:string){$(target).replaceChildren();for(const m of members){const row=document.createElement('div');row.className='party-member';row.dataset.online=String(!!m.online)
  const name=document.createElement('span'),status=document.createElement('span');name.textContent=m.call||m.name||'Участник';status.textContent=(m.id===leader?'Лидер · ':'')+(m.online?'В мире':'Ожидает');row.append(name,status);$(target).append(row)}}
 function updateTimers(){
  if(state){const secs=remaining(inviteDeadline),leader=state.leader===id,active=leader&&!!state.code&&secs>0;$('partyInviteBlock').hidden=!leader;codeField.value=active?state.code:'';b('partyCopy').disabled=busy||!active;b('partyRenew').disabled=busy;$('partyInviteTime').textContent=active?'Одноразовый код · '+clock(secs)+(state.invitePending?' · друг подтверждает':''):'Код использован или истёк. Создайте новый для следующего друга.';b('partyRenew').textContent=active?'Заменить код':'Новый код приглашения'}
  if(pending){const secs=remaining(acceptDeadline);$('partyAcceptTime').textContent=secs?'Подтвердите за '+clock(secs):'Подтверждение истекло. Отмените и снова проверьте код.';b('partyConfirm').disabled=busy||!secs;b('partyCancel').disabled=busy}
  updateChat()
 }
 function render(){
  $('partyLabel').textContent=state?'В группе':pending?'Подтвердить приглашение':'Не в группе'
  $('partyEmpty').hidden=!!state||!!pending;$('partyActive').hidden=!state;$('partyPreview').hidden=!pending
  $('partyHelp').textContent=pending?'Проверьте район и участников. Новый герой появится рядом с другом только после принятия и входа в мир.':state?'Новые участники приходят по одноразовому коду. Сохранённые герои возвращаются на прежнее место.':live()?'Создайте группу прямо в мире. Чтобы присоединиться к другому району, вернитесь в главное меню.':'Создайте группу или проверьте приглашение друга. Одноразовый код действует 15 минут; после проверки есть 60 секунд на подтверждение.'
  b('partyJoin').disabled=busy||live();input.disabled=busy||live();b('partyCreate').disabled=busy;b('partyLeave').disabled=busy
  $('partyRegion').hidden=!state||live()||state.region===region()
  if(state){$('partyGroupRegion').textContent=regionName(state.region);roster('partyMembers',state.members,state.leader)}else $('partyMembers').replaceChildren()
  if(pending){$('partyPreviewRegion').textContent=regionName(pending.region);roster('partyPreviewMembers',pending.members,pending.leader)}else $('partyPreviewMembers').replaceChildren()
  updateTimers()
 }
 function saveGroup(value:PartyState|undefined){if(!value||state?.chatChannel!==value.chatChannel)resetChat();state=value;pending=undefined;inviteDeadline=value?.inviteUntil&&Number.isFinite(value.serverNow)?performance.now()+Math.max(0,value.inviteUntil-value.serverNow):0;acceptDeadline=0
  try{if(value)sessionStorage.setItem(key,JSON.stringify(value));else sessionStorage.removeItem(key);sessionStorage.removeItem(pendingKey)}catch{}render()}
 function savePreview(value:PartyPreview){resetChat();pending=value;state=undefined;acceptDeadline=performance.now()+Math.max(0,value.acceptUntil-value.serverNow);inviteDeadline=0
  try{sessionStorage.removeItem(key);sessionStorage.setItem(pendingKey,JSON.stringify(value))}catch{}render()}
 function focusAction(retry=false,force=false){if(!dialog.open)return;const focused=document.activeElement;if(focused&&focused!==document.body&&focused!==dialog&&!focused.closest('[hidden]')&&!retry&&!force)return
  if(pending)b(remaining(acceptDeadline)>0?'partyConfirm':'partyCancel').focus();else if(state){if(state.leader===id&&remaining(inviteDeadline)>0&&state.code)codeField.focus();else b(state.leader===id?'partyRenew':!$('partyRegion').hidden?'partyRegion':'partyClose').focus()}
  else if(retry&&!live()){input.focus();input.select()}else b('partyCreate').focus()
 }
 async function request(action:Action,fields:Record<string,string>={}){const token=proof();if(!token)throw Error('Для групп требуется защищённый HTTPS или localhost.');const res=await fetch('/party',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action,region:region(),id,proof:token,...fields})});const result=await res.json();if(!res.ok)throw Object.assign(Error(typeof result.error==='string'?result.error:'Группа временно недоступна.'),{status:res.status});return result}
 async function reconcile(){const had=!!state||!!pending,result=await request('status');if(valid(result))saveGroup(result);else if(previewValid(result))savePreview(result);else if(result?.ok)saveGroup(undefined);else throw Error('Не удалось проверить группу.');return had&&!state&&!pending}
 async function call(action:Action){
  if(busy)return
  if(action==='resolve'&&!input.value.trim()){notice('Введите код друга.');input.focus();return}
  if((action==='accept'||action==='cancel')&&!pending)return
  busy=true;render();notice(action==='status'?'Проверяем группу…':'Подключаемся…')
  try{
   if(action==='status'){const expired=await reconcile();notice(expired?'Группа или приглашение больше не доступны. Герой сохранён.':'');return}
   const fields:Record<string,string>=action==='resolve'?{code:input.value.trim().toUpperCase()}:action==='accept'||action==='cancel'?{ticket:pending!.ticket}:{}
   const result=await request(action,fields)
   if(action==='leave'||action==='cancel'){saveGroup(undefined);notice(action==='leave'?'Вы покинули группу.':'Приглашение отменено.');return}
   if(previewValid(result)&&action==='resolve'){savePreview(result);notice('Подтвердите участие. До подтверждения вы не в группе.');return}
   if(!valid(result))throw Error('Не удалось получить данные группы.')
   saveGroup(result)
   if(!live()&&result.region!==region())selectRegion(result.region)
   if(live()&&action==='create')send({type:'PartyRefresh'})
   notice(action==='create'?'Приглашение готово · действует 15 минут.':action==='invite'?'Новый одноразовый код готов.':action==='accept'?'Приглашение принято. Нажмите «Войти в мир».':'Вы уже в группе.')
  }catch(error){if((action==='accept'||action==='cancel')&&(error as {status?:number})?.status===404)saveGroup(undefined);notice(error instanceof Error?error.message:'Не удалось выполнить действие.')}
  finally{busy=false;render();focusAction(action==='resolve'||action==='accept'||action==='cancel')}
 }
 b('partyCreate').onclick=()=>void call('create');b('partyJoin').onclick=()=>void call('resolve');b('partyConfirm').onclick=()=>void call('accept');b('partyCancel').onclick=()=>void call('cancel');b('partyRenew').onclick=()=>void call('invite')
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(!live())void call('resolve')}}
 b('partyCopy').onclick=async()=>{if(!state?.code||!remaining(inviteDeadline))return;try{await navigator.clipboard.writeText(state.code);notice('Одноразовый код скопирован.')}catch{codeField.focus();codeField.select();notice('Выделен код. Скопируйте его.')}}
 b('partyRegion').onclick=()=>{if(state&&!live()){selectRegion(state.region);render();notice('Район группы выбран.')}}
 b('partyLeave').onclick=()=>{if(live()){resetChat();send({type:'PartyLeave'});notice('Покидаем группу…')}else void call('leave')}
 chatInput.oninput=updateChat;chatInput.onkeydown=e=>{if(e.key==='Escape'||e.key==='Tab')return;e.stopPropagation();if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(!e.repeat)submitChat()}}
 b('partyChatSend').onclick=submitChat
 function close(){if(dialog.open)dialog.close()}
 b('partyClose').onclick=close;dialog.addEventListener('close',()=>{if(timer!==undefined){clearInterval(timer);timer=undefined}})
 function open(refresh=true){render();notice('');dialog.showModal();focusAction(false,true);timer??=window.setInterval(updateTimers,500);if(refresh&&(state||pending))void call('status')}
 render()
 return {open,close,resetChat,receiveChat,shown:()=>dialog.open,active:()=>!!state&&state.region===region(),mismatch:()=>!!state&&state.region!==region(),
  async beforeEntry(){if(busy)return 'Подождите завершения действия группы.';if(!state&&!pending)return '';try{if(await reconcile())return 'Группа или приглашение больше не доступны. Выберите группу или войдите отдельно.';if(pending)return 'Сначала подтвердите или отмените приглашение.';return ''}catch(error){return error instanceof Error?error.message:'Не удалось проверить группу.'}},
  receive(value:unknown,message?:unknown){if(value===null){saveGroup(undefined);if(dialog.open)notice('Вы не в группе.')}else if(valid(value)){const changed=state?.code!==value.code;saveGroup(value);chatActive=chat.join(value.chatChannel);if(!chatActive)resetChat();updateChat();if(changed||live())notice('')}if(typeof message==='string')notice(message);focusAction()}
 }
}
