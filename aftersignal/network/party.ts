import {randomBytes} from 'node:crypto'
import type {IncomingMessage,ServerResponse} from 'node:http'
import type {WebSocket} from 'ws'
import {proofDigest} from './profile-auth.ts'
import {validProof} from './profile-proof.ts'

/** Ephemeral group membership and a distinct single-use invitation. The
 * existing profile proof remains the actual game identity. A preview is
 * never an admission, player reservation, or spawn capability. */
const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const TTL=2*60*60*1000,maxParties=512,maxMembers=4096
export const invitationTTL=15*60*1000,acceptanceTTL=60*1000
const online=(m:Member)=>m.socket?.readyState===1
const keyFor=(id:string,digest:string)=>id+':'+digest
const publicCode=(raw:string)=>raw.slice(0,5)+'-'+raw.slice(5)
const normalCode=(value:unknown)=>typeof value==='string'?value.trim().toUpperCase().replaceAll('-',''):''
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v)
const validTicket=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v)
function newCode(){return Array.from(randomBytes(10),n=>alphabet[n&31]).join('')}
export type PartyMember={id:string,name:string,call:string,online:boolean}
export type PartyState={code:string,region:string,leader:string,members:PartyMember[],serverNow:number,inviteUntil?:number,invitePending?:boolean}
export type PartyPreview={preview:true,code:string,ticket:string,region:string,leader:string,members:PartyMember[],serverNow:number,acceptUntil:number,inviteUntil:number}
type Pending={key:string,ticket:string,until:number}
type Invitation={raw:string,until:number,pending?:Pending}
type Member={key:string,id:string,name:string,call:string,joined:boolean,until:number,socket?:WebSocket,acceptTicket?:string}
type Party={raw:string,region:string,leader:string,until:number,members:Map<string,Member>,invite?:Invitation,lastInvite?:string}
export type PartyAdmission={party:Party,member:Member}
type Result={status:number,body:PartyState|PartyPreview|{error:string}|{ok:true}}
const error=(status:number,error:string):Result=>({status,body:{error}})
export class Parties{
 private groups=new Map<string,Party>()
 private invites=new Map<string,Party>()
 private pending=new Map<string,Party>()
 private memberships=new Map<string,Party>()
 private sockets=new WeakMap<WebSocket,PartyAdmission>()
 private rates=new Map<string,{until:number,count:number}>()
 private now:()=>number
 constructor(now=()=>Date.now()){this.now=now}
 private roster(p:Party):PartyMember[]{return [...p.members.values()].map(m=>({id:m.id,name:m.name||(m.key===p.leader?'Организатор':'Участник'),call:m.call,online:online(m)}))}
 private state(p:Party,key:string,members=this.roster(p)):PartyState{
  const invite=key===p.leader?p.invite:undefined,t=this.now()
  return {code:invite&&invite.until>t?publicCode(invite.raw):'',region:p.region,leader:p.members.get(p.leader)?.id??'',members,serverNow:t,...(invite&&invite.until>t?{inviteUntil:invite.until,invitePending:!!invite.pending}:{})}
 }
 private preview(p:Party):PartyPreview{const invite=p.invite!,pending=invite.pending!;return {preview:true,code:publicCode(invite.raw),ticket:pending.ticket,region:p.region,leader:p.members.get(p.leader)?.id??'',members:this.roster(p),serverNow:this.now(),acceptUntil:pending.until,inviteUntil:invite.until}}
 private send(ws:WebSocket|undefined,packet:object){if(ws?.readyState===1)try{ws.send(JSON.stringify(packet))}catch{/* close listener retains authoritative status */}}
 private broadcast(p:Party){const roster=this.roster(p),leader={party:this.state(p,p.leader,roster)},member={party:this.state(p,'',roster)};for(const m of p.members.values())this.send(m.socket,m.key===p.leader?leader:member)}
 private unhold(p:Party){const i=p.invite;if(i?.pending){this.pending.delete(i.pending.key);delete i.pending}}
 private revoke(p:Party){if(!p.invite)return;this.unhold(p);this.invites.delete(p.invite.raw);delete p.invite}
 private issue(p:Party){this.revoke(p);let raw=newCode();while(raw===p.lastInvite||this.groups.has(raw)||this.invites.has(raw))raw=newCode();p.lastInvite=raw;p.invite={raw,until:this.now()+invitationTTL};p.until=this.now()+TTL;const leader=p.members.get(p.leader);if(leader)leader.until=p.until;this.invites.set(raw,p)}
 private remove(p:Party,m:Member,notice?:string){
  p.members.delete(m.key);this.memberships.delete(m.key)
  if(m.socket){this.sockets.delete(m.socket);this.send(m.socket,{party:null,...(notice?{partyNotice:notice}:{})});delete m.socket}
  if(p.leader===m.key){this.revoke(p);p.leader=[...p.members.values()].find(x=>online(x))?.key??p.members.keys().next().value??''}
  if(!p.members.size){this.revoke(p);this.groups.delete(p.raw)}else this.broadcast(p)
 }
 private sweep(){
  const now=this.now()
  for(const p of this.groups.values()){
   if(p.invite&&p.invite.until<=now)this.revoke(p)
   else if(p.invite?.pending&&p.invite.pending.until<=now)this.unhold(p)
   if(p.until<=now&&![...p.members.values()].some(online)){for(const m of [...p.members.values()])this.remove(p,m);continue}
   for(const m of [...p.members.values()])if(!online(m)&&m.until<=now)this.remove(p,m)
  }
 }
 private reserve(p:Party,id:string,digest:string,ticket?:string){
  const key=keyFor(id,digest),old=p.members.get(key)
  if(old){old.until=this.now()+TTL;return old}
  const m:Member={key,id,name:'',call:'',joined:false,until:this.now()+TTL,...(ticket?{acceptTicket:ticket}:{})}
  p.members.set(key,m);this.memberships.set(key,p);return m
 }
 private rate(ip:string){
  const t=this.now(),prev=this.rates.get(ip)
  if(prev&&prev.until>t){if(prev.count>=40)return false;prev.count++;return true}
  if(this.rates.size>=1024){for(const [k,v] of this.rates)if(v.until<=t)this.rates.delete(k);if(this.rates.size>=1024)return false}
  this.rates.set(ip,{until:t+60000,count:1});return true
 }
 request(body:unknown,validPlace:(region:string)=>boolean):Result{
  this.sweep()
  if(!body||typeof body!=='object'||Array.isArray(body))return error(400,'Неверный запрос группы')
  const q=body as Record<string,unknown>,digest=proofDigest(q.proof)
  if(!validId(q.id)||!digest)return error(403,'Требуется защищённый профиль')
  const key=keyFor(q.id,digest),previous=this.memberships.get(key),held=this.pending.get(key)
  if(q.action==='status'){
   if(previous)return {status:200,body:this.state(previous,key)}
   if(held?.invite?.pending?.key===key)return {status:200,body:this.preview(held)}
   return {status:200,body:{ok:true}}
  }
  if(q.action==='leave'){
   const m=previous?.members.get(key);if(previous&&m)this.remove(previous,m)
   if(held?.invite?.pending?.key===key){this.unhold(held);this.broadcast(held)}
   return {status:200,body:{ok:true}}
  }
  if(q.action==='create'){
   if(typeof q.region!=='string'||!validPlace(q.region))return error(400,'Не выбран допустимый район')
   if(previous){if(previous.region!==q.region)return error(409,'Выйдите из предыдущей группы');return {status:200,body:this.state(previous,key)}}
   if(held)return error(409,'Сначала отмените ожидающее приглашение')
   if(this.groups.size>=maxParties||this.memberships.size>=maxMembers)return error(503,'Сервис групп временно заполнен')
   let raw=newCode();while(this.groups.has(raw)||this.invites.has(raw))raw=newCode()
   const p:Party={raw,region:q.region,leader:key,members:new Map(),until:this.now()+TTL}
   this.groups.set(raw,p);this.reserve(p,q.id,digest);this.issue(p)
   return {status:200,body:this.state(p,key)}
  }
  if(q.action==='invite'){
   if(!previous||previous.leader!==key)return error(403,'Только лидер группы создаёт приглашение')
   this.issue(previous);this.broadcast(previous);return {status:200,body:this.state(previous,key)}
  }
  if(q.action==='resolve'){
   const raw=normalCode(q.code)
   if(raw.length!==10||[...raw].some(c=>!alphabet.includes(c)))return error(400,'Неверный код приглашения')
   const p=this.invites.get(raw),invite=p?.invite
   if(!p||!invite||invite.raw!==raw)return error(404,'Приглашение уже использовано, отменено или истекло')
   if(previous){if(previous!==p)return error(409,'Выйдите из предыдущей группы');return {status:200,body:this.state(previous,key)}}
   if(held&&held!==p)return error(409,'Сначала отмените предыдущее приглашение')
   if(invite.pending&&invite.pending.key!==key)return error(409,'Другой игрок подтверждает это приглашение')
   // Re-reading never extends the original one-minute acceptance deadline.
   if(!invite.pending){invite.pending={key,ticket:randomBytes(16).toString('hex'),until:Math.min(invite.until,this.now()+acceptanceTTL)};this.pending.set(key,p);this.broadcast(p)}
   return {status:200,body:this.preview(p)}
  }
  if(q.action==='cancel'||q.action==='accept'){
   if(!validTicket(q.ticket))return error(400,'Неверное подтверждение приглашения')
   if(q.action==='accept'&&previous?.members.get(key)?.acceptTicket===q.ticket)return {status:200,body:this.state(previous,key)}
   const p=held,inv=p?.invite,claim=inv?.pending
   if(!p||!inv||claim?.key!==key||claim.ticket!==q.ticket)return error(404,'Время подтверждения истекло или приглашение отменено')
   if(q.action==='cancel'){this.unhold(p);this.broadcast(p);return {status:200,body:{ok:true}}}
   if(previous)return error(409,'Выйдите из предыдущей группы')
   if(this.memberships.size>=maxMembers)return error(503,'Сервис групп временно заполнен')
   // One synchronous commit consumes the code and creates the member.
   // No await, no second caller can reserve this invitation in between.
   this.reserve(p,q.id,digest,claim.ticket);this.revoke(p);p.until=this.now()+TTL;this.broadcast(p)
   return {status:200,body:this.state(p,key)}
  }
  return error(400,'Неизвестное действие группы')
 }
 async http(req:IncomingMessage,res:ServerResponse,validPlace:(region:string)=>boolean){
  const reply=(r:Result)=>{res.writeHead(r.status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(r.body))}
  if(req.method!=='POST'||!(req.headers['content-type']??'').toLowerCase().startsWith('application/json')){reply(error(405,'Используйте POST JSON'));return}
  if(!this.rate(req.socket.remoteAddress??'unknown')){reply(error(429,'Слишком много запросов группы'));req.resume();return}
  let size=0,body=''
  try{for await(const chunk of req){size+=chunk.length;if(size>2048){reply(error(413,'Слишком большой запрос'));req.resume();return}body+=chunk.toString()}}catch{if(!res.headersSent)reply(error(400,'Неверный запрос'));return}
  let data:unknown;try{data=JSON.parse(body)}catch{reply(error(400,'Неверный JSON'));return}
  reply(this.request(data,validPlace))
 }
 admission(id:string,digest:string|undefined,region:string):PartyAdmission|undefined{
  if(!validProof(digest))return
  this.sweep();const key=keyFor(id,digest),p=this.memberships.get(key),m=p?.members.get(key)
  return p?.region===region&&m?{party:p,member:m}:undefined
 }
 isLeader(a:PartyAdmission){return a.member.key===a.party.leader}
 friends(a:PartyAdmission){
  // New actors anchor only to established online friends, not an invitation
  // preview or a not-yet-entered member. Existing spawn logic is unchanged.
  return [...a.party.members.values()].filter(m=>m!==a.member&&m.joined&&online(m)).sort((x,y)=>Number(y.key===a.party.leader)-Number(x.key===a.party.leader)).map(m=>m.id)
 }
 activate(a:PartyAdmission,ws:WebSocket,profile:{name:string,call:string}){
  const {party:p,member:m}=a
  if(this.memberships.get(m.key)!==p||p.members.get(m.key)!==m)return false
  if(m.socket&&m.socket!==ws&&online(m))return false
  m.name=profile.name;m.call=profile.call;m.joined=true;m.socket=ws;m.until=this.now()+TTL;p.until=m.until
  this.sockets.set(ws,a);this.broadcast(p);return true
 }
 refresh(ws:WebSocket,id:string,digest:string|undefined,region:string,profile:{name:string,call:string}){
  const a=this.admission(id,digest,region)
  if(a&&this.activate(a,ws,profile))return
  this.send(ws,{party:null,partyNotice:'Группа не найдена · создайте её заново'})
 }
 disconnect(ws:WebSocket){
  const a=this.sockets.get(ws);if(!a||a.member.socket!==ws)return
  this.sockets.delete(ws);delete a.member.socket;a.member.until=this.now()+TTL;a.party.until=a.member.until;this.broadcast(a.party)
 }
 leaveSocket(ws:WebSocket){const a=this.sockets.get(ws);if(a)this.remove(a.party,a.member);else this.send(ws,{party:null})}
 missing(ws:WebSocket){this.send(ws,{party:null,partyNotice:'Группа не найдена · сохранённый герой не перемещён'})}
}
