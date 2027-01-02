import test from 'node:test'
import assert from 'node:assert/strict'
import {mechanicsFixture} from './mechanics-expertise-fixture.ts'
import {setRoadServicePanel} from '../inventory/road-service-panel.ts'
import {view} from '../inventory/access.ts'
import {beginInventory,advanceInventory,stopInventory,ref} from '../inventory/commands.ts'
import {bin,rootOf,touch,verify} from '../inventory/ledger.ts'
import {grant,refresh} from '../inventory/actors.ts'
import {restore} from '../persistence.ts'
import {commonFrame} from '../inventory/public.ts'
import type {Request,Thing} from '../inventory/model.ts'

test('Actual mechanic3 exact authorized nearby service donor comparison; real 6/7 finite tool selected physical repair, cap/cancel/restart and private data',()=>{
 const {w,s,scene,a,b}=mechanicsFixture(['a','b'])
 const info=(id:string,v:Thing)=>view(w,id).sizes[v.id]?.info?.join(' ')??''
 const oldMounted=structuredClone(s.roadElectrical),originalVan=structuredClone(s.equipment)
 assert.doesNotMatch(info(a.id,a.part),/Механика 3/)
 assert(setRoadServicePanel(w,a.id,a.v,a.v.revision,true)&&setRoadServicePanel(w,b.id,b.v,b.v.revision,true))
 a.p.skills.mechanics.level=2;assert.doesNotMatch(info(a.id,a.part),/Механика 3/)
 a.p.skills.mechanics.level=3;const comparator=info(a.id,a.part),installed=Math.floor(a.installed.durability)
 assert.match(comparator,/Механика 3/);assert(comparator.includes('донор 25% / установлено '+installed+'%')&&comparator.includes('разница '+(25-installed>0?'+':'')+(25-installed)+' п.п.'))
 assert(!view(w,a.id).items.some(v=>v.id===a.installed.id||v.id===b.part.id));assert(!view(w,b.id).items.some(v=>v.id===b.installed.id||v.id===a.part.id));const json=JSON.parse(commonFrame(w)+'}'),exact=(v:unknown,id:string):boolean=>v===id||!!v&&typeof v==='object'&&Object.entries(v).some(([k,x])=>k===id||exact(x,id));assert(!exact(json,a.installed.id)&&!exact(json,b.installed.id)&&!exact(json,a.part.id)&&!exact(json,b.part.id))
 assert(setRoadServicePanel(w,a.id,a.v,a.v.revision,false));assert.doesNotMatch(info(a.id,a.part),/Механика 3/);assert(setRoadServicePanel(w,a.id,a.v,a.v.revision,true))
 assert(!info(b.id,a.part));a.p.skills.mechanics.level=6
 let seq=0
 const start=(row:typeof a,target=row.part,tool=row.tool)=>{const c:Request={v:1,type:'UseItem',commandId:'mechanics-'+(++seq),inputSeq:seq,from:ref(bin(s,tool.parent)!),itemId:tool.id,itemRev:tool.rev,other:ref(target)};assert.equal(beginInventory(w,row.id,c),undefined);return row.p.packing!.until}
 const finish=(row:typeof a,target=row.part,tool=row.tool)=>{const until=start(row,target,tool);w.t=until;assert.equal(advanceInventory(w,row.id,false)?.code,'OK')}
 start(b);assert.equal(stopInventory(w,b.id)?.code,'INTERRUPTED');assert.equal(b.part.durability,25);assert.equal(b.tool.durability,80)
 const ownParents=[a.part.parent,b.part.parent],startCharge=[a.part.charge,b.part.charge]
 finish(a);finish(b)
 assert.equal(a.part.durability,33);assert.equal(b.part.durability,39);assert.equal(a.tool.durability,78);assert.equal(b.tool.durability,78);assert.equal(a.part.maxDurability,95);assert.equal(b.part.maxDurability,95)
 assert.deepEqual([a.part.parent,b.part.parent],ownParents);assert.deepEqual([a.part.charge,b.part.charge],startCharge);assert.deepEqual(s.roadElectrical,oldMounted);assert.deepEqual(s.equipment,originalVan);assert.equal(a.p.skills.mechanics.xp,0);assert.equal(b.p.skills.mechanics.xp,3)
 // Same original wear/cap policy for non-auto, and cap still prevents
 // bonus from going above the true saved repair ceiling.
 const coat=grant(w,b.id,'wear_09')!;coat.durability=25;touch(s,coat);refresh(w,b.id);assert(rootOf(s,coat).owner===b.id);finish(b,coat);assert.equal(coat.durability,33)
 b.part.durability=93;touch(s,b.part);finish(b);assert.equal(b.part.durability,95)
 const restored=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert(restored.store!.items[a.part.id].durability===33&&restored.store!.items[b.part.id].durability===95&&restored.players[b.id].skills.mechanics.xp===3);assert.deepEqual(restored.store!.roadElectrical,oldMounted);assert(verify(restored.store!))
 console.log('ROTLINE_ACTUAL_MECHANICS_THRESHOLD '+JSON.stringify({comparison:comparator,installed,level6:{part:a.part.id,resource:33,tool:78,xp:a.p.skills.mechanics.xp},level7:{part:b.part.id,resource:39,toolAfterFirst:78,xp:b.p.skills.mechanics.xp,cap:95},sameParents:ownParents,coat:33,private:true,closedDenied:true,cancel:true,restart:true,originalMounted:true}))
})
