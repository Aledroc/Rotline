import assert from 'node:assert/strict'
import test from 'node:test'
import {ward,scene} from './ward.ts'
import {buildingDoors} from './building-skill-fixture.ts'
import {windowFixture} from './window-reinforce-fixture.ts'
import {grant,ground,refresh} from '../inventory/actors.ts'
import {issue,verify,touch} from '../inventory/ledger.ts'
import {change,windowBoardHealth,type Piece,type Position} from '../worldgen/scene.ts'
import {roomOptions,useRoom,workRoom,exactIntentOf} from '../interiors/actions.ts'
import {windowStockKey,validateWindowStocks} from '../interiors/window-stock.ts'
import {bashHeardDoor} from '../infected/barrier.ts'
import {restore} from '../persistence.ts'
import {view} from '../inventory/access.ts'
import type {World,Mob} from '../sim.ts'
function work(w:World,id:string,subject:string,op:string){const a=roomOptions(w,id).find(x=>x.subject===subject&&x.op===op)!;assert.ok(a,op);assert.equal(a.reason,undefined);assert.ok(useRoom(w,id,exactIntentOf(a)));assert.ok(w.players[id].job,op);w.t=w.players[id].job!.until;assert.ok(workRoom(w,id,false));return a}
function damage(w:World,piece:Piece,opposite:Position,mid:Position,hits:number){
 const m:Mob={...opposite,hp:100,cool:0,heard:{...mid,level:0,seq:1,until:w.t+1000,gate:piece.id}};w.mobs=[m];assert.ok(bashHeardDoor(w,m));w.t+=20
 for(let n=0;n<hits;n++){assert.ok(bashHeardDoor(w,m));w.t+=30}w.mobs=[]
}
function boltSupplies(w:World,id:string,n:number){grant(w,id,'tools_02');grant(w,id,'salvage_11',n);grant(w,id,'build_07',n*4);for(let i=0;i<n;i++)grant(w,id,'build_09')}
test('Native construction skill2/3: actual doors +60/+80, same real ingredients, physical bash and exact maximum120',()=>{
 const {w,s,p,q}=ward(2,'building-doors');p.skills.building.level=2;q.skills.building.level=3;boltSupplies(w,'p',1);boltSupplies(w,'q',3)
 const [a,b]=buildingDoors(w,scene,['p','q']);const novice=work(w,'p',a.door.id,'install-door-bolt'),expert=work(w,'q',b.door.id,'install-door-bolt');assert.match(novice.tool??'',/\+60 HP/);assert.match(expert.tool??'',/\+80 HP/)
 assert.equal(w.geo!.changes[a.door.id].strength,60);assert.equal(w.geo!.changes[b.door.id].strength,80);assert.equal(p.bag.build_09??0,0);assert.equal(q.bag.build_09,2);assert.equal(q.bag.build_07,8)
 damage(w,a.door,a.opposite,a.mid,6);damage(w,b.door,b.opposite,b.mid,6);assert.equal(w.geo!.changes[a.door.id].strength,0);assert.equal(w.geo!.changes[b.door.id].strength,20);assert.equal(w.geo!.changes[a.door.id].doorDamage,0);assert.equal(w.geo!.changes[b.door.id].doorDamage,0)
 work(w,'q',b.door.id,'install-door-bolt');assert.equal(w.geo!.changes[b.door.id].strength,100);const last=work(w,'q',b.door.id,'install-door-bolt');assert.match(last.tool??'',/\+20 HP/);assert.equal(w.geo!.changes[b.door.id].strength,120);assert.equal(q.bag.build_09??0,0);assert.match(roomOptions(w,'q').find(x=>x.subject===b.door.id&&x.op==='install-door-bolt')!.reason??'',/120 HP/)
 change(w,b.door.id,{strength:135});const before=w.geo!.changes[b.door.id].strength;assert.equal(roomOptions(w,'q').find(x=>x.subject===b.door.id&&x.op==='install-door-bolt')!.reason,'Крепления уже усилены · предел 120 HP');assert.equal(w.geo!.changes[b.door.id].strength,before)
 assert.ok(verify(s));console.log('ROTLINE_ACTUAL_BUILDING_DOOR '+JSON.stringify({novice:60,expert:80,afterSixRealBashes:[0,20],capped:120,oldUnchanged:135,doors:[a.door.id,b.door.id]}))
})
test('Physical new window modules: same mounted IDs, skill7 recovers two condition-aware boards, novice one, destroyed none, old scalar safe',()=>{
 const {w,s,p,q}=ward(2,'building-window-stock');p.skills.building.level=2;q.skills.building.level=7;const f=windowFixture(w,scene),key=f.first.id,rootKey=windowStockKey(key);Object.assign(p,f.a);Object.assign(q,f.other);change(w,key,{open:true,broken:true,cleaned:true})
 grant(w,'p','tools_01');grant(w,'q','tools_01');grant(w,'p','build_06',12);const floor=ground(s,p,'Доски от мебели'),boards=[issue(s,floor,'build_01'),issue(s,floor,'build_01')];boards[0].durability=80;boards[1].durability=90;touch(s,...boards)
 work(w,'p',key,'board-window');assert.equal(windowBoardHealth(w,f.first),80);assert.equal(w.geo!.changes[key].windowMounted,true);assert.deepEqual(s.roots[rootKey].contents,boards.map(v=>v.id));assert.ok(boards.every(v=>s.items[v.id]===v&&v.parent===rootKey));assert.ok(boards.every(v=>!view(w,'p').items.some(x=>x.id===v.id)));validateWindowStocks(w)
 const snapshot=JSON.parse(JSON.stringify(w)),r=restore(snapshot,'training',scene);assert.deepEqual(r.store!.roots[rootKey].contents,boards.map(v=>v.id));assert.deepEqual(boards.map(v=>r.store!.items[v.id].durability),[80,90]);validateWindowStocks(r)
 damage(w,f.first,f.b,f.mid,2);assert.equal(windowBoardHealth(w,f.second),60);const expertXp=q.skills.building.xp,expert=work(w,'q',key,'remove-window-boards');assert.match(expert.tool??'',/возврат 2 из 2/);assert.equal(q.skills.building.xp,expertXp);assert.equal(windowBoardHealth(w,f.first),0);assert.equal(w.geo!.changes[key].windowMounted,false);assert.equal(s.roots[rootKey],undefined);assert.deepEqual(boards.map(v=>s.items[v.id].durability),[40,90]);assert.ok(boards.every(v=>s.items[v.id]===v&&s.roots[v.parent].kind==='ground'))
 const firstXp=p.skills.building.xp;work(w,'p',key,'board-window');const secondXp=p.skills.building.xp;assert.ok(secondXp>firstXp&&secondXp-firstXp<firstXp);const novice=work(w,'p',key,'remove-window-boards');assert.match(novice.tool??'',/возврат 1 из 2/);assert.equal(p.skills.building.xp,secondXp);assert.equal(s.items[boards[0].id],undefined);assert.equal(s.items[boards[1].id],boards[1]);assert.equal(s.roots[rootKey],undefined)
 const fresh=issue(s,floor,'build_01');refresh(w,'p');work(w,'p',key,'board-window');assert.equal(p.skills.building.xp,secondXp,'third same useful action within hour yields no XP');damage(w,f.first,f.b,f.mid,8);assert.equal(windowBoardHealth(w,f.first),0);assert.equal(w.geo!.changes[key].windowMounted,false);assert.equal(s.items[fresh.id],undefined);assert.equal(s.items[boards[1].id],undefined);assert.equal(s.roots[rootKey],undefined);assert.ok(verify(s));validateWindowStocks(w)
 // A previously saved scalar-only layer is not assigned invented board IDs.
 const old=ward(1,'scalar-window'),oldF=windowFixture(old.w,scene);old.p.skills.building.level=7;Object.assign(old.p,oldF.a);grant(old.w,'p','tools_01');change(old.w,oldF.first.id,{windowBoards:80,broken:true,open:true});const oldSave=restore(JSON.parse(JSON.stringify(old.w)),'training',scene);assert.equal(oldSave.geo!.changes[oldF.first.id].windowMounted,undefined);assert.equal(oldSave.store!.roots[windowStockKey(oldF.first.id)],undefined);work(old.w,'p',oldF.first.id,'remove-window-boards');assert.equal(Object.values(old.s.items).filter(v=>v.definitionId==='build_01').length,1);assert.equal(old.w.geo!.changes[oldF.first.id].windowMounted,undefined)
 console.log('ROTLINE_PHYSICAL_WINDOW_SKILL '+JSON.stringify({window:key,expertHealth:60,original:[80,90],returned:[40,90],physicalIds:boards.map(v=>v.id),noviceOne:true,destructionNone:true,oldScalarOne:true,noRemovalXP:true,thirdXP:0}))
})
