import test from 'node:test'
import assert from 'node:assert/strict'
import {trainingProgress,traveled,lootRequestProof,lootReceiptProof,completeMask,coachKey,type WalkEvidence} from '../tutorial/progress.ts'
import type {Root,Thing,Receipt} from '../inventory/model.ts'

function memory(){
 const data=new Map<string,string>()
 return {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v)}}
}
const step=(x:number,t:number,total=x,more:Partial<WalkEvidence>={}):WalkEvidence=>({x,y:0,t,total,level:0,life:1,foot:true,...more})
test('actual movement and door passage, no fake spawn/teleport, five independent lessons and local profile skip/reset',()=>{
 const s=memory(),a=trainingProgress('a',s)
 assert.equal(a.current(),'walk')
 assert.equal(a.mark('loot'),false,'free/non-training region cannot learn')
 a.connection(true);a.observe(step(0,0),()=>false)
 assert.equal(a.observe(step(5,1,0),()=>true),false,'teleport is not confirmed walking')
 assert.equal(a.count(),0)
 a.discontinuity();a.observe(step(0,0,0),()=>false)
 // A native gait of .18m per 20 Hz frame, real cumulative distance.
 for(let i=1;i<=13;i++)a.observe(step(.18*i,i),()=>i===6)
 assert.equal(a.count(),2);assert.equal(a.current(),'loot')
 assert.equal(traveled(step(0,1),step(.18,2,.18,{level:1})),0)
 assert.equal(traveled(step(0,1),step(.18,2,.18,{life:2})),0)
 assert.equal(traveled(step(0,1),step(.18,2,.18,{foot:false})),0)
 assert.equal(traveled(step(0,1),step(.18,50)),0)
 a.mark('journal');assert.equal(a.current(),'loot')
 a.skip();assert.equal(a.active(),false);assert.equal(a.mark('health'),false)
 const reconnect=trainingProgress('a',s);reconnect.connection(true)
 assert.equal(reconnect.state().skipped,true);assert.equal(reconnect.count(),3)
 reconnect.resume();assert.equal(reconnect.active(),true)
 reconnect.mark('loot');reconnect.mark('health');assert.equal(reconnect.state().done,completeMask)
 assert.equal(reconnect.current(),undefined)
 const b=trainingProgress('b',s);b.connection(true);assert.equal(b.count(),0,'independent coop profile')
 reconnect.restart();assert.equal(reconnect.count(),0)
 assert.equal(reconnect.current(),'walk');assert.equal(reconnect.state().skipped,false)
 s.setItem(coachKey('broken'),'{ invalid JSON')
 assert.equal(trainingProgress('broken',s).count(),0)
})
test('loot proof binds a real external-to-personal command and receipt, not a local click or failure',()=>{
 const root=(id:string,owner?:string,kind:Root['kind']='ground')=>({id,owner,kind,rev:1,contents:[]} as unknown as Root)
 const roots=[root('me','a','body'),root('other','b','body'),root('ground'),root('market',undefined,'market')]
 const items=[{id:'mybag',parent:'me'},{id:'box',parent:'ground'},{id:'bag2',parent:'mybag'}] as Thing[]
 const view={roots,items},from=(id:string)=>({id,rev:1})
 const request={type:'Retrieve' as const,commandId:'take',from:from('box')}
 const real=lootRequestProof(view,request,'a')
 assert.ok(real)
 const receipt=(commandId:string,code:string,moved?:number)=>({commandId,code,moved,state:2,message:''} as Receipt)
 assert.equal(lootReceiptProof(real,receipt('other','OK')),false)
 assert.equal(lootReceiptProof(real,receipt('take','STALE_CONTAINER')),false)
 assert.equal(lootReceiptProof(real,receipt('take','OK')),true)
 assert.equal(lootRequestProof(view,{...request,from:from('bag2')},'a'),undefined)
 assert.equal(lootRequestProof(view,{...request,from:from('missing')},'a'),undefined)
 assert.equal(lootRequestProof(view,{...request,from:from('market')},'a'),undefined)
 assert.equal(lootRequestProof(view,{...request,type:'MoveItem',to:from('other')},'a'),undefined)
 assert.ok(lootRequestProof(view,{...request,type:'MoveItem',to:from('bag2')},'a'))
 const all=lootRequestProof(view,{...request,type:'TakeAll'},'a')
 assert.equal(lootReceiptProof(all,receipt('take','OK',0)),false)
 assert.equal(lootReceiptProof(all,receipt('take','NO_VOLUME',1)),true)
})

