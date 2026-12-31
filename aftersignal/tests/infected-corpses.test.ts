import assert from 'node:assert/strict'
import test from 'node:test'
import {populate,releaseStock,followStock} from '../infected/origin.ts'
import {corpseProjection,corpseLimit,recordCorpse,type CorpseVisual} from '../infected/corpses.ts'
import {visible,action,type Mob} from '../sim.ts'
import {restore} from '../persistence.ts'
import {adjacent,view} from '../inventory/access.ts'
import {verify} from '../inventory/ledger.ts'
import type {Ledger,Root} from '../inventory/model.ts'
import type {Position} from '../worldgen/scene.ts'
import {ward,scene} from './ward.ts'

const rows=(packet:string|undefined):CorpseVisual[]=>JSON.parse(packet!).corpseVisuals
test('Q1.1 • a confirmed death preserves one stock, original artwork and persistence, not dormant removal',()=>{
 const {w,s,p}=ward(1)
 Object.assign(p,{x:930,y:910,level:0,online:true,ammo:0,cool:0})
 const mob:Mob={x:929.3,y:910,level:0,hp:1,cool:0,stagger:1000}
 populate(w,mob,3);Object.assign(mob,{form:'heavy',origin:'officer',arms:[18,45],legs:[0,14],sight:{yaw:1.75,progress:{}}})
 w.mobs=[mob];followStock(w,mob)
 const root=s.roots[mob.lootRoot!],items=[...root.contents],count=Object.keys(s.roots).length
 const selected=corpseProjection(),project=()=>selected.update(s,p,40,0,scene,(a,b)=>visible(w,a,b))
 assert.deepEqual(rows(project()),[])
 // Dormant/culling-like disappearance is not a death event.
 w.mobs=[];assert.equal(project(),undefined);assert.equal(root.infectedCorpse,undefined);assert.equal(root.unavailable,true)
 w.mobs=[mob]
 action(w,'p','hit',{x:-1,y:0})
 assert.equal(w.mobs.length,0);assert.equal(root.unavailable,false);assert.equal(Object.keys(s.roots).length,count)
 assert.deepEqual(root.contents,items);assert.equal(adjacent(w,'p').roots.filter(r=>r.id===root.id).length,1)
 const stored=structuredClone(root.infectedCorpse!)
 assert.deepEqual(stored,{uid:mob.uid,form:'heavy',origin:'officer',arms:[18,45],legs:[0,14],at:w.t,yaw:1.75})
 const first=rows(project());assert.equal(first.length,1);assert.equal(first[0].uid,mob.uid)
 assert.deepEqual(first[0].arms,[18,45]);assert.equal(first[0].x,mob.x);assert.equal(project(),undefined)
 // Re-enter at same coordinates after being absent / move to another floor.
 const far={...p,x:p.x+1000};assert.deepEqual(rows(selected.update(s,far,40,0,scene,()=>true)),[])
 assert.deepEqual(rows(project()),first)
 assert.deepEqual(rows(selected.update(s,{...p,level:2},40,0,scene,()=>true)),[])
 assert.deepEqual(rows(project()),first)
 // Idempotence: repeated death notification cannot rewrite appearance or relocate stock.
 mob.x+=3;mob.arms![0]=45;releaseStock(w,mob)
 assert.deepEqual(root.infectedCorpse,stored);assert.equal(root.where!.x,first[0].x)
 assert.ok(!JSON.stringify(view(w,'p')).includes('infectedCorpse'))
 verify(s)
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene),saved=restored.store!.roots[root.id]
 assert.deepEqual(saved.infectedCorpse,stored);assert.deepEqual(saved.contents,items)
 const after=rows(corpseProjection().update(restored.store,restored.players.p,40,0,scene,(a,b)=>visible(restored,a,b)))
 assert.deepEqual(after,first);verify(restored.store!)
 // Older v20 saves already contain available infection stock, not an exact death pose.
 const legacy=JSON.parse(JSON.stringify(w));delete legacy.store.roots[root.id].infectedCorpse
 const old=restore(legacy,'training',scene)
 assert.deepEqual(rows(corpseProjection().update(old.store,old.players.p,40,0,scene,()=>true)),[])
})
test('Q1.1 • private spatial projection, 120 visible bodies, bounded dense work and unchanged packets',()=>{
 const ledger={roots:{}} as unknown as Ledger
 const add=(uid:string,x:number,y:number,at:number,level=0,unavailable=false)=>{
  ledger.roots['infected/'+uid]={id:'infected/'+uid,kind:'remains',label:'Fixture remains',rev:0,capacityMl:1000,lengthMm:500,maxLoadG:1000,where:{x,y,level},unavailable,contents:[],
   infectedCorpse:{uid,at,yaw:0,form:'ordinary'}} as Root
 }
 for(let i=0;i<10000;i++)add('far'+i,1000+i*19,1000,i)
 for(let i=0;i<800;i++)add('dense'+i,i%16/2,Math.floor(i/16)%16/2,i)
 for(let i=0;i<10;i++)add('upper'+i,0,0,i,1)
 add('living',0,0,0,0,true)
 let calls=0
 const open=()=>{calls++;return true},origin:Position={x:0,y:0,level:0}
 const projector=corpseProjection()
 const first=rows(projector.update(ledger,origin,50,0,undefined,open))
 assert.equal(first.length,corpseLimit);assert.equal(calls,corpseLimit)
 assert.ok(first.every(v=>v.uid.startsWith('dense')&&!('contents' in v)&&v.level===0))
 assert.equal(projector.update(ledger,origin,50,0,undefined,open),undefined);assert.equal(calls,corpseLimit)
 // Geometry revision changes without changing actor; visibility recomputed, never sent through a closed wall.
 calls=0
 assert.deepEqual(rows(projector.update(ledger,origin,50,1,undefined,()=>{calls++;return false})),[])
 assert.ok(calls<=384);assert.equal(projector.update(ledger,origin,50,1,undefined,open),undefined)
 assert.deepEqual(rows(projector.update(ledger,{...origin,level:1},50,2,undefined,open)).map(v=>v.level),Array(10).fill(1))
 assert.equal(Object.keys(ledger.roots).length,10811)
 const other=corpseProjection()
 assert.deepEqual(rows(other.update(ledger,{x:15000,y:0},50,0,undefined,open)),[])
 projector.reset();assert.equal(rows(projector.update(ledger,origin,50,2,undefined,open)).length,corpseLimit)
})


test('Q1.1 • local death invalidation is immediate, far death ignored, moving refresh staggered',()=>{
 const ledger={roots:{}} as unknown as Ledger
 const add=(uid:string,x:number,at:number)=>{
  const root={id:'infected/'+uid,kind:'remains',label:'Fixture remains',rev:0,capacityMl:1000,lengthMm:500,maxLoadG:1000,where:{x,y:0,level:0},unavailable:false,contents:[]} as Root
  ledger.roots[root.id]=root
  recordCorpse(ledger,root,{uid,x,y:0,level:0,hp:0,cool:0,form:'ordinary'},at)
 }
 const projector=corpseProjection(3),actor={x:0,y:0,level:0}
 let calls=0
 const open=()=>{calls++;return true}
 assert.deepEqual(rows(projector.update(ledger,actor,20,0,undefined,open,0)),[])
 add('far',1000,1)
 assert.equal(projector.update(ledger,actor,20,0,undefined,open,1),undefined)
 assert.equal(calls,0,'far death cannot invalidate local LOS')
 add('near',2,2)
 assert.equal(rows(projector.update(ledger,actor,20,0,undefined,open,2)).length,1)
 assert.equal(calls,1,'confirmed local death immediate regardless phase')
 const moved={x:.1,y:0,level:0}
 assert.equal(projector.update(ledger,moved,20,0,undefined,()=>{calls++;return false},4),undefined)
 assert.equal(calls,1,'moving-only cosmetic refresh is staggered')
 assert.deepEqual(rows(projector.update(ledger,moved,20,0,undefined,()=>{calls++;return false},7)),[])
 assert.equal(calls,2)
 assert.equal(rows(projector.update(ledger,moved,20,1,undefined,open,8)).length,1,'topology change immediate')
})
