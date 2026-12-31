import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {randomUUID} from 'node:crypto'
import {deviceProof,proofKey,safeProofTransport,validProof} from '../network/profile-proof.ts'
import {matchesDigest,profileDecision,proofDigest,validateProfileProofs} from '../network/profile-auth.ts'
import {district,spawnHero} from '../sim.ts'
import {commonFrame,worldFrame} from '../inventory/public.ts'

test('device key is 256-bit, committed before enrollment, never replaced if corrupt; secure transport only',()=>{
 const map=new Map<string,string>(),storage={getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>{map.set(k,v)}}
 const random=(b:Uint8Array<ArrayBuffer>)=>{b.set(randomBytes(b.length));return b}
 const a=deviceProof('a',storage,random),b=deviceProof('b',storage,random)
 assert.ok(validProof(a)&&validProof(b)&&a!==b)
 assert.ok(deviceProof('a',storage,()=>{throw Error('must not generate again')})===a)
 map.set(proofKey('bad'),'broken')
 assert.equal(deviceProof('bad',storage,random),undefined)
 assert.equal(map.get(proofKey('bad')),'broken')
 assert.equal(deviceProof('blocked',{getItem:()=>null,setItem:()=>{throw Error('blocked')}},random),undefined)
 assert.equal(safeProofTransport('https:','example.com'),true)
 assert.equal(safeProofTransport('http:','127.0.0.1'),true)
 assert.equal(safeProofTransport('http:','localhost'),true)
 assert.equal(safeProofTransport('http:','example.com'),false)
 assert.equal(safeProofTransport('http:','127.0.0.1.evil.example'),false)
})
test('new protected admission, existing legacy untouched, constant-time digest comparison and no public leakage',()=>{
 const secret=randomBytes(32).toString('hex'),wrong=randomBytes(32).toString('hex')
 const hash=proofDigest(secret)!,other=proofDigest(wrong)!
 assert.ok(validProof(hash)&&hash!==secret&&matchesDigest(hash,proofDigest(secret)))
 assert.equal(matchesDigest(hash,other),false)
 assert.equal(proofDigest('bad'),undefined)
 assert.equal(profileDecision(false,undefined,hash),'register')
 assert.equal(profileDecision(true,undefined,hash),'legacy','never auto-claim existing public UUID')
 assert.equal(profileDecision(true,undefined),'legacy')
 assert.equal(profileDecision(true,hash,other),'reject')
 assert.equal(profileDecision(true,hash),'reject')
 assert.equal(profileDecision(true,hash,hash),'protected')
 const id=randomUUID(),w=district('')
 w.players[id]=spawnHero(w,'mechanic');w.profileProofs={[id]:hash}
 validateProfileProofs(w.profileProofs);validateProfileProofs(undefined)
 assert.throws(()=>validateProfileProofs({[id]:'corrupt'}))
 const publicText=commonFrame(w)+worldFrame(w,id)
 assert.ok(!publicText.includes('profileProofs')&&!publicText.includes(hash)&&!publicText.includes(secret),'private digests and raw token never public')
 const saved=JSON.stringify(w)
 assert.ok(saved.includes(hash)&&!saved.includes(secret),'server saves digest only')
})

