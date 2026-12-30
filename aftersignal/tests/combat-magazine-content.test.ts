import assert from 'node:assert/strict'
import test from 'node:test'
import {grant,handover,personal} from '../inventory/actors.ts'
import {children,load,mass,move,verify} from '../inventory/ledger.ts'
import {loadWeapon,unload} from '../inventory/loadout.ts'
import {emptyMagazine,fillMagazine} from '../inventory/magazine.ts'
import {commonFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {action,interaction} from '../sim.ts'
import {expire} from '../survival/lifecycle.ts'
import {scene,ward} from './ward.ts'

const total=(s:ReturnType<typeof ward>['s'])=>Object.values(s.items).reduce((n,v)=>n+(v.definitionId==='ammo_01'?v.count:0)+(v.magRounds??0),0)
function armed(){
 const env=ward(1,'physical-magazine'),{w,p}=env
 Object.assign(p,{x:930,y:910})
 const gun=grant(w,'p','ranged_01'),old=grant(w,'p','ammo_08')
 grant(w,'p','ammo_01',3);assert.equal(loadWeapon(w,'p'),'')
 return {...env,gun,old}
}
const reload=(w:ReturnType<typeof ward>['w'])=>action(w,'p','KeyR',{x:0,y:0})

test('Магазин · снаряжение и разрядка сохраняют патроны и массу',()=>{
 const {w,s,p}=ward(1),mag=grant(w,'p','ammo_08')
 grant(w,'p','ammo_01',8)
 const before=total(s),weight=load(s,'p')
 assert.equal(fillMagazine(w,'p',mag),'')
 assert.equal(mag.magRounds,8);assert.equal(p.bag.ammo_01,0)
 assert.equal(mass(s,mag),110+8*12);assert.equal(load(s,'p'),weight);assert.equal(total(s),before)
 assert.equal(emptyMagazine(w,'p',mag),'')
 assert.equal(mag.magRounds,undefined);assert.equal(p.bag.ammo_01,8)
 assert.equal(load(s,'p'),weight);assert.equal(total(s),before);assert.ok(verify(s))
})

test('Магазин · частично заряженные экземпляры сохраняют содержимое при смене',()=>{
 const {w,p,s,old,run}=armed(),spare=grant(w,'p','ammo_08')
 grant(w,'p','ammo_01',4);assert.equal(fillMagazine(w,'p',spare),'')
 const before=total(s)
 assert.equal(p.bag.ammo_01,0);assert.equal(spare.magRounds,4)
 assert.equal(JSON.parse(commonFrame(w)+'}').players.p.weaponReserve,4)
 reload(w);run(41)
 assert.equal(old.magRounds,2);assert.equal(spare.magRounds,undefined)
 assert.equal(JSON.parse(commonFrame(w)+'}').players.p.weaponReserve,2)
 assert.equal(p.ammo,5);assert.equal(total(s),before)
 const next=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(next.store!.items[old.id].magRounds,2)
 action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5)
 p.cool=0;assert.equal(p.ammo,4)
 reload(w);run(41)
 assert.equal(spare.magRounds,3);assert.equal(p.ammo,3)
 assert.equal(old.parent,personal(s,'p','loaded').id)
 assert.equal(total(s),before-1);assert.ok(verify(s))
})

test('Магазин · разрядка оружия сохраняет патроны снятого магазина',()=>{
 const {w,p,s,old}=armed(),before=total(s)
 assert.equal(unload(w,'p'),'')
 assert.equal(old.magRounds,2);assert.equal(p.ammo,0)
 assert.equal(p.bag.ammo_01,1);assert.equal(total(s),before);assert.ok(verify(s))
 assert.equal(loadWeapon(w,'p',old),'')
 assert.equal(p.ammo,2);assert.equal(old.magRounds,undefined);assert.equal(total(s),before)
})

test('Магазин · первый быстрый заряд привязывает оружие и сохраняет патроны при разрядке',()=>{
 const {w,p,s,run}=ward(1),gun=grant(w,'p','ranged_01'),mag=grant(w,'p','ammo_08')
 grant(w,'p','ammo_01',3)
 reload(w);run(41)
 assert.equal(p.gunId,gun.id);assert.equal(p.ammo,3)
 assert.equal(unload(w,'p'),'');assert.equal(mag.magRounds,2)
 assert.equal(p.bag.ammo_01,1);assert.ok(verify(s))
})

test('Магазин · после смерти содержимое остаётся у соответствующего экземпляра',()=>{
 const {w,s,old}=armed(),before=total(s)
 expire(w,'p')
 assert.equal(old.magRounds,2);assert.equal(total(s),before)
 const root=s.roots[w.dead[0].root!]
 assert.ok(children(s,root).some(v=>v.id===old.id));assert.ok(verify(s))
})

test('Магазин · смерть в разные фазы сохраняет все патроны по экземплярам',()=>{
 for(const ticks of [0,8,9,15,20,27,34,41]){
  const {w,s,old,run}=armed(),spare=grant(w,'p','ammo_08')
  grant(w,'p','ammo_01',4);assert.equal(fillMagazine(w,'p',spare),'')
  const before=total(s)
  reload(w);run(ticks);expire(w,'p')
  assert.equal(total(s),before,'фаза '+ticks)
  assert.equal(old.magRounds,2,'старый магазин '+ticks)
  assert.equal(spare.magRounds,4,'запасной магазин '+ticks)
  assert.ok(verify(s))
 }
})

test('Магазин · некорректная ёмкость или предмет отклоняются',()=>{
 const {s,w}=ward(1),mag=grant(w,'p','ammo_08')
 mag.magRounds=13;assert.throws(()=>verify(s),/Патроны в магазине/)
 mag.magRounds=undefined
 const other=grant(w,'p','tools_02');other.magRounds=1
 assert.throws(()=>verify(s),/Патроны в магазине/)
})

test('Магазин · сломанный нельзя снарядить, но можно разрядить',()=>{
 const {w,s}=ward(1),mag=grant(w,'p','ammo_08')
 grant(w,'p','ammo_01',4);assert.equal(fillMagazine(w,'p',mag),'')
 mag.durability=0;assert.equal(fillMagazine(w,'p',mag),'BROKEN')
 assert.equal(emptyMagazine(w,'p',mag),'');assert.equal(mag.magRounds,undefined)
 assert.ok(verify(s))
})

test('Магазин · напарник получает содержимое при сборе вещей отключившегося',()=>{
 const {w,p,s,q}=ward(2),gun=grant(w,'p','ranged_01'),mag=grant(w,'p','ammo_08')
 Object.assign(p,{x:930,y:910});Object.assign(q,{x:930,y:911})
 grant(w,'p','ammo_01',3);assert.equal(loadWeapon(w,'p'),'')
 const before=total(s);p.online=false
 const prompt=interaction(w,'q');assert.match(prompt!.label,/ушедшего героя/)
 prompt!.run()
 assert.equal(mag.magRounds,2);assert.equal(total(s),before)
 assert.equal(p.ammo,0);assert.ok(s.items[gun.id]);assert.ok(verify(s))
})

test('Магазин · заряженный запасной выбирается раньше пустого',()=>{
 const {w,p,run}=armed(),empty=grant(w,'p','ammo_08'),full=grant(w,'p','ammo_08')
 grant(w,'p','ammo_01',4);assert.equal(fillMagazine(w,'p',full),'')
 reload(w);assert.equal(p.reloadMag,full.id);run(41)
 assert.equal(p.ammo,5);assert.equal(empty.magRounds,undefined)
})

test('Магазин · патроны в закрытом контейнере недоступны',()=>{
 const {w,p,s}=ward(1),gun=grant(w,'p','ranged_01'),mag=grant(w,'p','ammo_08'),bag=grant(w,'p','carry_01')
 const rounds=grant(w,'p','ammo_01',4)
 assert.equal(move(s,rounds,bag).code,'');bag.sealed=true;p.gunId=gun.id
 assert.equal(fillMagazine(w,'p',mag),'Нет подходящих боеприпасов')
 reload(w)
 assert.equal(p.reloading,false);assert.equal(rounds.count,4);assert.equal(mag.magRounds,undefined)
 assert.match(p.notice!.text,/Нет подходящих/)
})

test('Магазин · передача напарнику сохраняет патроны и массу',()=>{
 const {w,s}=ward(2),mag=grant(w,'p','ammo_08')
 grant(w,'p','ammo_01',4);assert.equal(fillMagazine(w,'p',mag),'')
 const before=total(s),weight=mass(s,mag)
 assert.equal(handover(w,'p','q','ammo_08',false,mag.id),true)
 assert.equal(mag.magRounds,4);assert.equal(mass(s,mag),weight)
 assert.equal(total(s),before);assert.ok(verify(s))
})
