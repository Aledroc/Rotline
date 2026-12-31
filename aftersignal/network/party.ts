import {randomBytes} from 'node:crypto'
import type {IncomingMessage,ServerResponse} from 'node:http'
import type {WebSocket} from 'ws'
import {proofDigest} from './profile-auth.ts'
import {validProof} from './profile-proof.ts'

/** Ephemeral invitations, not identity or server permissions. The existing
 * profile proof is independently verified again on the actual game socket. */
const alphabet='23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
const TTL=2*60*60*1000,pendingTTL=30*60*1000,maxParties=512,maxMembers=4096
const online=(m:Member)=>m.socket?.readyState===1
const keyFor=(id:string,digest:string)=>id+':'+digest
const publicCode=(raw:string)=>raw.slice(0,5)+'-'+raw.slice(5)
const normalCode=(value:unknown)=>typeof value==='string'?value.trim().toUpperCase().replaceAll('-',''):''
const validId=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9-]{36}$/.test(v)
function newCode(){return Array.from(randomBytes(10),n=>alphabet[n&31]).join('')}
export type PartyMember={id:string,name:string,call:string,online:boolean}
export type PartyState={code:string,region:string,leader:string,members:PartyMember[]}
type Member={key:string,id:string,name:string,call:string,joined:boolean,until:number,socket?:WebSocket}
type Party={raw:string,region:string,leader:string,until:number,members:Map<string,Member>}
export type PartyAdmission={party:Party,member:Member}
type Result={status:number,body:PartyState|{error:string}|{ok:true}}
const error=(status:number,error:string):Result=>({status,body:{error}})
export class Parties{
 private groups=new Map<string,Party>()
 private memberships=new Map<string,Party>()
 private sockets=new WeakMap<WebSocket,PartyAdmission>()
 private rates=new Map<string,{until:number,count:number}>()
 private now:()=>number
 constructor(now=()=>Date.now()){this.now=now}
 private state(p:Party):PartyState{
  return {code:publicCode(p.raw),region:p.region,leader:p.members.get(p.leader)?.id??'',members:[...p.members.values()].filter(m=>m.joined||m.key===p.leader).map(m=>({id:m.id,name:m.name||(m.key===p.leader?'Организатор':'Участник'),call:m.call,online:online(m)}))}
 }
 private send(ws:WebSocket|undefined,packet:object){if(ws?.readyState===1)try{ws.send(JSON.stringify(packet))}catch{/* close listener retains authoritative status */}}
 private broadcast(p:Party){const packet={party:this.state(p)};for(const m of p.members.values())this.send(m.socket,packet)}
 private remove(p:Party,m:Member,notice?:string){
  p.members.delete(m.key);this.memberships.delete(m.key)
  if(m.socket){this.sockets.delete(m.socket);this.send(m.socket,{party:null,...(notice?{partyNotice:notice}:{})});delete m.socket}
  if(p.leader===m.key)p.leader=[...p.members.values()].find(x=>online(x))?.key??p.members.keys().next().value??''
  if(!p.members.size)this.groups.delete(p.raw)
  else this.broadcast(p)
 }
 private sweep(){
  const now=this.now()
  for(const p of this.groups.values()){
   if(p.until<=now&&![...p.members.values()].some(online)){for(const m of [...p.members.values()])this.remove(p,m);continue}
   for(const m of [...p.members.values()])if(!online(m)&&m.until<=now)this.remove(p,m)
  }
 }
 private reserve(p:Party,id:string,digest:string){
  const key=keyFor(id,digest),old=p.members.get(key)
  if(old){old.until=this.now()+(old.joined?TTL:pendingTTL);return old}
  const m:Member={key,id,name:'',call:'',joined:false,until:this.now()+pendingTTL}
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
  const key=keyFor(q.id,digest),previous=this.memberships.get(key)
  if(q.action==='leave'){
   const m=previous?.members.get(key);if(previous&&m)this.remove(previous,m)
   return {status:200,body:{ok:true}}
  }
  if(q.action==='create'){
   if(typeof q.region!=='string'||!validPlace(q.region))return error(400,'Не выбран допустимый район')
   if(previous){if(previous.region!==q.region)return error(409,'Выйдите из предыдущей группы');return {status:200,body:this.state(previous)}}
   if(this.groups.size>=maxParties||this.memberships.size>=maxMembers)return error(503,'Сервис групп временно заполнен')
   let raw=newCode();while(this.groups.has(raw))raw=newCode()
   const p:Party={raw,region:q.region,leader:key,members:new Map(),until:this.now()+TTL}
   this.groups.set(raw,p);this.reserve(p,q.id,digest)
   return {status:200,body:this.state(p)}
  }
  if(q.action==='resolve'){
   const raw=normalCode(q.code)
   if(raw.length!==10||[...raw].some(c=>!alphabet.includes(c)))return error(400,'Неверный код группы')
   const p=this.groups.get(raw)
   if(!p)return error(404,'Группа не существует или код истёк')
   if(previous&&previous!==p)return error(409,'Выйдите из предыдущей группы')
   if(!previous&&this.memberships.size>=maxMembers)return error(503,'Сервис групп временно заполнен')
   this.reserve(p,q.id,digest);p.until=this.now()+TTL
   return {status:200,body:this.state(p)}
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
  // Leader first, then established online friends. Pending reservations are
  // never spawn anchors, and a group code does not expose their position.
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
 missing(ws:WebSocket){this.send(ws,{party:null,partyNotice:'Код группы истёк · сохранённый герой не перемещён'})}
}
