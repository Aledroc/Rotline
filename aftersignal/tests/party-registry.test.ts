import assert from 'node:assert/strict'
import {test} from 'node:test'
import {randomBytes,randomUUID} from 'node:crypto'
import type {WebSocket} from 'ws'
import {Parties,type PartyState} from '../network/party.ts'
import {proofDigest} from '../network/profile-auth.ts'
import {partySpawn} from '../network/party-spawn.ts'
import {district,spawnHero,clear} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
const proof=()=>randomBytes(32).toString('hex'),valid=(q:string)=>q==='training'
const fake=()=>{const messages:unknown[]=[],socket={readyState:1,send:(value:string)=>messages.push(JSON.parse(value))} as unknown as WebSocket;return {messages,socket}}
test('party code, bound pending proof, live roster, explicit leave and expiry',()=>{
 let now=1000;const groups=new Parties(()=>now),a=randomUUID(),b=randomUUID(),x=proof(),y=proof(),bad=proof()
 const created=groups.request({action:'create',id:a,proof:x,region:'training'},valid);assert.equal(created.status,200);const group=created.body as PartyState;assert.match(group.code,/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/)
 assert.equal(groups.request({action:'resolve',code:group.code,id:b,proof:'notproof'},valid).status,403)
 assert.equal(groups.request({action:'resolve',code:group.code,id:b,proof:y},valid).status,200)
 assert.equal(groups.admission(b,proofDigest(bad),'training'),undefined);assert.equal(groups.admission(b,proofDigest(y),'other'),undefined)
 const first=groups.admission(a,proofDigest(x),'training')!,second=groups.admission(b,proofDigest(y),'training')!,f=fake(),g=fake()
 assert.deepEqual(groups.friends(second),[]);groups.activate(first,f.socket,{name:'Хозяин',call:'Маяк'});assert.deepEqual(groups.friends(second),[a]);groups.activate(second,g.socket,{name:'Гость',call:'Ива'});assert.equal((f.messages.at(-1) as {party:PartyState}).party.members.length,2)
 assert.ok(!JSON.stringify(f.messages).includes(x));assert.ok(!JSON.stringify(f.messages).includes(proofDigest(x)!));groups.disconnect(g.socket);assert.equal((f.messages.at(-1) as {party:PartyState}).party.members.find(m=>m.id===b)?.online,false)
 groups.leaveSocket(f.socket);assert.equal(groups.admission(a,proofDigest(x),'training'),undefined);assert.equal(groups.isLeader(second),true)
 now+=2*60*60*1000+1;assert.equal(groups.request({action:'resolve',code:group.code,id:a,proof:x},valid).status,404)
})
test('safe party spawn is server-derived, only online living same-floor friend',()=>{
 const scene=buildScene('training'),w=district('training',scene);w.mobs=[];const p=spawnHero(w,'mechanic',0);Object.assign(p,{x:900,y:908,level:0,online:true});w.players.friend=p
 const q=partySpawn(w,scene,['unknown','friend']);assert.ok(q&&clear(w,q));assert.equal(q.level,p.level);assert.ok(Math.hypot(q.x-p.x,q.y-p.y)>=.7&&Math.hypot(q.x-p.x,q.y-p.y)<=5)
 p.online=false;assert.equal(partySpawn(w,scene,['friend']),undefined);p.online=true;p.hp=0;assert.equal(partySpawn(w,scene,['friend']),undefined)
})
