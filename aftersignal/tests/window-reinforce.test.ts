import assert from 'node:assert/strict'
import test from 'node:test'
import {grant,ground,refresh} from '../inventory/actors.ts'
import {issue,verify} from '../inventory/ledger.ts'
import {change,windowBoardHealth,passageRevision,traversable,pointOf} from '../worldgen/scene.ts'
import {axis,leftNormal,offset} from '../worldgen/shape.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {bashHeardDoor} from '../infected/barrier.ts'
import {restore} from '../persistence.ts'
import {ward,scene} from './ward.ts'
import {windowFixture} from './window-reinforce-fixture.ts'
import {windowStockKey} from '../interiors/window-stock.ts'
import {view} from '../inventory/access.ts'

test('Окно до темноты: split panes, ресурсный спор, отмена, один набор досок, сломать/снять, restore',()=>{
 const {w,s,p,q}=ward(2,'window-boards'),f=windowFixture(w,scene),key=f.first.id
 Object.assign(p,f.a);Object.assign(q,f.other);change(w,key,{open:true,broken:true,cleaned:true})
 const tools=['p','q'].map(id=>({hammer:grant(w,id,'tools_01'),nails:grant(w,id,'build_06',8)}))
 const floor=ground(s,p,'Доски от мебели'),boards=[issue(s,floor,'build_01'),issue(s,floor,'build_01')]
 const option=(id:string,op:string)=>roomOptions(w,id).find(x=>x.subject===key&&x.op===op)!
 const start=(id:string,op:string)=>{const a=option(id,op);assert.ok(a,op);assert.equal(a.reason,undefined);assert.ok(useRoom(w,id,exactIntentOf(a)))}
 assert.ok(traversable(scene,w,f.a,f.b,'vision'));assert.ok(option('p','climb'))
 start('p','board-window');assert.ok(p.job);start('q','board-window');assert.equal(q.job,undefined,'same ground materials reserved by first job')
 workRoom(w,'p',true);assert.ok(boards.every(v=>s.items[v.id]));assert.equal(tools[0].nails.count,8)
 start('p','board-window');const revision=passageRevision(w);w.t=p.job!.until;assert.ok(workRoom(w,'p',false));assert.equal(windowBoardHealth(w,f.first),80);assert.equal(windowBoardHealth(w,f.second),80);assert.equal(windowBoardHealth(w,f.pier),0);assert.ok(passageRevision(w)>revision)
 assert.ok(boards.every(v=>s.items[v.id]===v&&v.parent===windowStockKey(key)));assert.deepEqual(s.roots[windowStockKey(key)].contents,boards.map(v=>v.id));assert.ok(boards.every(v=>!view(w,'p').items.some(x=>x.id===v.id)));assert.equal(tools[0].nails.count,4);assert.equal(tools[1].nails.count,8);assert.ok(!option('p','climb'));assert.ok(!traversable(scene,w,f.a,f.b,'vision'));assert.ok(!traversable(scene,w,f.a,f.b,'hand'))
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene);assert.equal(windowBoardHealth(restored,f.second),80);assert.ok(verify(restored.store!))
 start('p','remove-window-boards');w.t=p.job!.until;assert.ok(workRoom(w,'p',false));assert.equal(windowBoardHealth(w,f.first),0);assert.equal(w.geo!.changes[key].broken,true);assert.ok(traversable(scene,w,f.a,f.b,'vision'))
 const pierMid=pointOf(f.pier),n=leftNormal(axis(f.pier.a,f.pier.b)),pa={...offset(pierMid,n,.12),level:0},pb={...offset(pierMid,n,-.12),level:0}
 assert.ok(!traversable(scene,w,pa,pb,'vision'));assert.ok(!traversable(scene,w,pa,pb,'hand',key))
 // One salvaged board plus one new board, no recycled nails or second fortification stock.
 assert.equal(Object.values(s.items).filter(v=>v.definitionId==='build_01').length,1);assert.equal(s.items[boards[0].id],undefined);assert.equal(s.items[boards[1].id],boards[1]);assert.equal(s.roots[windowStockKey(key)],undefined)
 issue(s,floor,'build_01');refresh(w,'p');start('p','board-window');w.t=p.job!.until;assert.ok(workRoom(w,'p',false));assert.equal(windowBoardHealth(w,f.second),80)
 const mob={...f.b,hp:100,cool:0,heard:{...f.mid,level:0,seq:1,until:w.t+160,gate:key}};w.mobs=[mob]
 assert.ok(bashHeardDoor(w,mob));w.t+=20
 for(let i=0;i<8;i++){assert.ok(bashHeardDoor(w,mob));assert.equal(windowBoardHealth(w,f.first),70-i*10);w.t+=30}
 assert.equal(windowBoardHealth(w,f.second),0);assert.equal(w.geo!.changes[key].broken,true);assert.equal(s.roots[windowStockKey(key)],undefined);assert.equal(Object.values(s.items).filter(v=>v.definitionId==='build_01').length,0);assert.ok(!traversable(scene,w,pa,pb,'vision'));assert.ok(verify(s))
})
