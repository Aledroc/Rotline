import test from 'node:test'
import assert from 'node:assert/strict'
import {tableFixture} from './table-tip-fixture.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf,cancelRoomJob,fieldRoomOptions} from '../interiors/actions.ts'
import {beginInventory,advanceInventory,ref} from '../inventory/commands.ts'
import {adjacent,view,search} from '../inventory/access.ts'
import {bin,verify} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import {clear} from '../sim.ts'
import type {Request,Thing,Root} from '../inventory/model.ts'

test('Actual native domestic table timed overturn spills only known physical surface, atomic stale/cancel, hidden drawer remains, same obstacle/right/restart',()=>{
 const {w,s,scene,table,surface,drawer,goods,extra,owner,peer}=tableFixture(['a','b']),p=w.players[owner],q=w.players[peer]
 let sequence=0
 const command=(id:string,data:Omit<Request,'v'|'commandId'|'inputSeq'>)=>{const c:Request={...data,v:1,commandId:'table-'+(++sequence),inputSeq:sequence};assert.equal(beginInventory(w,id,c),undefined);w.t=w.players[id].packing!.until;assert.equal(advanceInventory(w,id,false)?.code,'OK')}
 const option=(op:string)=>roomOptions(w,owner).find(o=>o.subject===table.id&&o.op===op)
 assert(!option('table-overturn'),'before any real surface search no overturn action')
 assert(!fieldRoomOptions(roomOptions(w,owner)).some(o=>o.op==='take'&&o.subject===table.id),'owner E search stays suppressed')
 command(peer,{type:'Search',from:{id:table.id,rev:w.geo!.changes[table.id]?.rev??0},option:'0'})
 assert(surface.opened&&surface.open&&!drawer.opened)
 const transfer=(thing:Thing,to:Root)=>command(peer,{type:'MoveItem',from:ref(bin(s,thing.parent)!),to:ref(to),itemId:thing.id,itemRev:thing.rev,count:thing.count})
 transfer(goods,surface)
 const hidden=drawer.contents.slice(),hiddenItems=hidden.map(id=>{const v=s.items[id];return {id,parent:v.parent,count:v.count,born:v.born,contents:v.contents.slice()}}),pre=surface.contents.slice()
 const start=(op:string)=>{const o=option(op);assert(o&&!o.reason&&o.manual&&o.hands===2);assert(useRoom(w,owner,exactIntentOf(o)));assert(p.job);return p.job}
 const finish=()=>{w.t=p.job!.until;assert(workRoom(w,owner,false));assert(!p.job)}
 const first=start('table-overturn');assert.equal(first.until-first.start,50);cancelRoomJob(w,p);assert.equal(w.geo!.changes[table.id].tableTipped,undefined);assert.deepEqual(surface.contents,pre)
 start('table-overturn');const oldRev=surface.rev;transfer(extra,surface);assert(surface.rev>oldRev);finish();assert.match(p.notice?.text??'',/изменилось/);assert.equal(w.geo!.changes[table.id].tableTipped,undefined);assert(surface.contents.includes(extra.id)&&surface.contents.includes(goods.id));assert(!w.drops.some(d=>s.roots[d.id].label==='Со стола'))
 // The exact set of already-opened surface goods is preserved, including
 // seed stock. The separate hidden drawer is never searched or drained.
 const spill=surface.contents.slice(),physical=spill.map(id=>{const v=s.items[id];return {id,count:v.count,children:v.contents.slice(),born:v.born}})
 assert(!clear(w,table.centre),'the original furniture remains a physical obstacle');start('table-overturn');finish()
 const dropped=Object.values(s.roots).filter(r=>r.kind==='ground'&&r.label==='Со стола');assert.equal(dropped.length,1);const floor=dropped[0]
 assert.deepEqual(floor.contents,spill);assert.equal(surface.open,false);assert(surface.contents.length===0&&drawer.open===false&&!drawer.opened);assert.deepEqual(drawer.contents,hidden);assert.deepEqual(hidden.map(id=>{const v=s.items[id];return {id,parent:v.parent,count:v.count,born:v.born,contents:v.contents.slice()}}),hiddenItems)
 assert(!clear(w,table.centre));assert(w.geo!.changes[table.id].tableTipped&&!w.geo!.changes[table.id].broken)
 assert(!adjacent(w,owner).contacts.some(v=>v.id===table.id)&&!adjacent(w,peer).roots.some(v=>v.object===table.id));assert(!view(w,peer).items.some(v=>hidden.includes(v.id)))
 assert.equal(search(w,peer,{v:1,type:'Search',commandId:'deny',inputSeq:999,from:{id:table.id,rev:w.geo!.changes[table.id].rev!},option:'1'}),'NO_ACCESS');assert.deepEqual(floor.where,table.stand)
 assert.deepEqual(spill.map(id=>{const v=s.items[id];assert.equal(v.parent,floor.id);return {id,count:v.count,children:v.contents.slice(),born:v.born}}),physical)
 const saved=restore(JSON.parse(JSON.stringify(w)),w.region,scene);assert(saved.geo!.changes[table.id].tableTipped&&saved.store!.roots[floor.id]&&verify(saved.store!));assert.deepEqual(saved.store!.roots[floor.id].contents,spill)
 const bad=JSON.parse(JSON.stringify(w));bad.geo.changes['nonexistent/zone/0/slot/0']={tableTipped:true,open:false};assert.throws(()=>restore(bad,w.region,scene),/опрокинутого стола/)
 const badOpen=JSON.parse(JSON.stringify(w));badOpen.store.roots[surface.id].open=true;assert.throws(()=>restore(badOpen,w.region,scene),/опрокинутого стола/)
 start('table-right');finish();assert.equal(w.geo!.changes[table.id].tableTipped,undefined);assert(!clear(w,table.centre));assert.equal(surface.contents.length,0);assert.deepEqual(drawer.contents,hidden);assert.deepEqual(floor.contents,spill);assert(verify(s))
 command(peer,{type:'Search',from:{id:table.id,rev:w.geo!.changes[table.id].rev!},option:'0'});assert(surface.opened&&surface.open&&!drawer.opened)
 assert.deepEqual(floor.contents,spill);assert.equal(surface.contents.length,0);assert(!q.packing)
 console.log('ROTLINE_ACTUAL_TABLE_TIP '+JSON.stringify({table:table.id,physical,seedHiddenDrawer:hidden,spillRoot:floor.id,where:floor.where,staleCancelled:true,voluntaryCancel:true,tippedRestore:true,forgedDenied:true,rightNoReturn:true,collisionUnchanged:true,drawerPrivate:true}))
})
