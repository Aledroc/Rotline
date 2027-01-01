import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {Parties,invitationTTL,acceptanceTTL,type PartyState,type PartyPreview} from '../network/party.ts'
import {proofDigest} from '../network/profile-auth.ts'

test('Group lifetime is independent of one-use code; explicit protected confirmation expires in 60s, cancellation/reissue, no premature membership or replay',()=>{
 let now=100000;const groups=new Parties(()=>now),region='training',valid=(key:string)=>key===region
 const [host,guest,third]=Array.from({length:3},()=>({id:randomUUID(),proof:randomBytes(32).toString('hex')}))
 const call=(who:typeof host,action:string,fields:Record<string,string>={})=>groups.request({...who,action,region,...fields},valid)
 const state=(who:typeof host)=>{const r=call(who,'status');assert.equal(r.status,200);return r.body as PartyState}
 const admit=(who:typeof host)=>groups.admission(who.id,proofDigest(who.proof),region)
 const create=call(host,'create');assert.equal(create.status,200);const first=create.body as PartyState;assert.match(first.code,/^[2-9A-HJ-NP-Z]{5}-[2-9A-HJ-NP-Z]{5}$/);assert.equal(first.inviteUntil!-first.serverNow,invitationTTL);assert.equal(first.members.length,1);const hostMembership=admit(host);assert.ok(hostMembership)
 assert.equal(call(guest,'resolve',{code:'AAAAA-AAAAA'}).status,404)
 const request=call(guest,'resolve',{code:first.code});assert.equal(request.status,200);const p=request.body as PartyPreview;assert.equal(p.preview,true);assert.equal(p.acceptUntil-p.serverNow,acceptanceTTL);assert.equal(admit(guest),undefined);assert.equal(state(host).members.length,1);assert.equal(state(host).invitePending,true);assert.equal(call(third,'resolve',{code:first.code}).status,409);assert.equal(call(third,'accept',{ticket:p.ticket}).status,404);assert.equal(call({...guest,proof:third.proof},'accept',{ticket:p.ticket}).status,404)
 now+=25000;const repeated=call(guest,'resolve',{code:first.code}).body as PartyPreview;assert.equal(repeated.acceptUntil,p.acceptUntil);assert.equal(repeated.ticket,p.ticket);assert.equal((call(guest,'status').body as PartyPreview).ticket,p.ticket)
 assert.equal(call(guest,'cancel',{ticket:p.ticket}).status,200);assert.equal(admit(guest),undefined);assert.equal(state(host).invitePending,false)
 const p2=call(third,'resolve',{code:first.code}).body as PartyPreview;assert.notEqual(p2.ticket,p.ticket);now=p2.acceptUntil;assert.equal(call(third,'accept',{ticket:p2.ticket}).status,404);assert.equal(admit(third),undefined);assert.equal(state(host).members.length,1)
 const p3=call(guest,'resolve',{code:first.code}).body as PartyPreview;assert.equal(p3.acceptUntil-now,acceptanceTTL);now+=acceptanceTTL-1;const accepted=call(guest,'accept',{ticket:p3.ticket});assert.equal(accepted.status,200);assert.equal((accepted.body as PartyState).code,'');assert.equal((accepted.body as PartyState).members.length,2);assert.ok(admit(guest));assert.equal(admit(host)!.party,hostMembership.party);assert.equal(state(host).code,'');assert.equal(call(third,'resolve',{code:first.code}).status,404);assert.equal(call(guest,'accept',{ticket:p3.ticket}).status,200);assert.equal(state(host).members.length,2);assert.equal(call(guest,'invite').status,403)
 const next=call(host,'invite').body as PartyState;assert.notEqual(next.code,first.code);assert.equal(next.inviteUntil!-now,invitationTTL);assert.equal(state(guest).code,'');const canceled=call(third,'resolve',{code:next.code}).body as PartyPreview;const replacement=call(host,'invite').body as PartyState;assert.notEqual(replacement.code,next.code);assert.equal(call(third,'accept',{ticket:canceled.ticket}).status,404);assert.equal(call(third,'resolve',{code:next.code}).status,404);assert.equal(admit(guest)!.party,hostMembership.party)
 now=replacement.inviteUntil!;assert.equal(call(third,'resolve',{code:replacement.code}).status,404);assert.equal(state(host).code,'');assert.equal(admit(host)!.party,hostMembership.party);assert.ok(admit(guest));assert.equal(state(host).members.length,2)
 const last=call(host,'invite').body as PartyState;now=last.inviteUntil!-1000;const short=call(third,'resolve',{code:last.code}).body as PartyPreview;assert.equal(short.acceptUntil,last.inviteUntil);now=short.acceptUntil;assert.equal(call(third,'accept',{ticket:short.ticket}).status,404)
 assert.equal(call(guest,'leave').status,200);assert.equal(admit(guest),undefined);assert.equal(state(host).members.length,1);assert.ok(admit(host));assert.equal(new Parties(()=>now).admission(host.id,proofDigest(host.proof),region),undefined,'groups intentionally ephemeral across process restart')
 console.log('ROTLINE_PARTY_INVITE '+JSON.stringify({inviteMs:invitationTTL,acceptMs:acceptanceTTL,previewMember:false,proofBound:true,cancel:true,expired:true,once:true,retryIdempotent:true,protectedLeaderRenew:true,groupRetained:true,ephemeralRestart:true}))
})
