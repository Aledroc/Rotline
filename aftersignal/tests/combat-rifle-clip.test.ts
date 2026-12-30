import assert from 'node:assert/strict'
import test from 'node:test'
import {grant,handover,personal} from '../inventory/actors.ts'
import {beginInventory,byCommand,ref} from '../inventory/commands.ts'
import {bin,load,mass,move,verify} from '../inventory/ledger.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {emptyMagazine,fillMagazine} from '../inventory/magazine.ts'
import {magazineSpec} from '../inventory/magazine-spec.ts'
import {commonFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {action} from '../sim.ts'
import {collapse,expire,revive} from '../survival/lifecycle.ts'
import {scene,ward} from './ward.ts'

const total=(s:ReturnType<typeof ward>['s'])=>Object.values(s.items).reduce((n,v)=>
 n+(v.definitionId==='ammo_03'?v.count:0)+(magazineSpec(v.definitionId)?.round==='ammo_03'?v.magRounds??0:0),0)
function armed(count=1){
 const env=ward(count,'rifle-clip'),{w,p}=env
 Object.assign(p,{x:930,y:910})
 const gun=grant(w,'p','ranged_06');p.gunId=gun.id
 return {...env,gun}
}

test('Обойма R5 · собственные патроны, масса, вместимость и разрядка',()=>{
 const {w,p,s}=ward(1),clip=grant(w,'p','ammo_11')
 grant(w,'p','ammo_03',8)
 const before=total(s),weight=load(s,'p')
 assert.equal(fillMagazine(w,'p',clip),'');assert.equal(clip.magRounds,5)
 assert.equal(p.bag.ammo_03,3);assert.equal(mass(s,clip),70+5*22)
 assert.equal(load(s,'p'),weight);assert.equal(total(s),before)
 assert.equal(fillMagazine(w,'p',clip),'Обойма снаряжена')
 assert.equal(emptyMagazine(w,'p',clip),'');assert.equal(clip.magRounds,undefined)
 assert.equal(p.bag.ammo_03,8);assert.equal(load(s,'p'),weight);assert.equal(total(s),before)
 assert.ok(verify(s))
})

test('Обойма R5 · прерванное снаряжение не расходует патроны',()=>{
 const {w,p,s,inputs,run}=ward(1),clip=grant(w,'p','ammo_11')
 grant(w,'p','ammo_03',4)
 const before=total(s),command={v:1 as const,type:'UseItem' as const,commandId:'clip-cancel',inputSeq:1,
  from:ref(bin(s,clip.parent)!),itemId:clip.id,itemRev:clip.rev,option:'pack-magazine'}
 assert.equal(beginInventory(w,'p',command),undefined)
 inputs.get('p')!.x=1;run(1);inputs.get('p')!.x=0
 assert.equal(byCommand(s,'p',command.commandId)?.code,'INTERRUPTED')
 assert.equal(clip.magRounds,undefined);assert.equal(p.bag.ammo_03,4);assert.equal(total(s),before)
 assert.ok(verify(s))
})

test('Егерь · отдельные патроны загружаются по одному подтверждению',()=>{
 const {w,p,s,gun}=armed();grant(w,'p','ammo_03',7)
 const before=total(s)
 for(let n=1;n<=5;n++){
  assert.equal(loadWeapon(w,'p'),'');assert.equal(p.ammo,n);assert.equal(p.inserted,false)
 }
 assert.equal(loadWeapon(w,'p'),'Оружие заряжено');assert.equal(p.bag.ammo_03,2)
 assert.equal(p.gunId,gun.id);assert.equal(total(s),before);assert.ok(verify(s))
 const copy=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(copy.players.p.ammo,5);assert.equal(copy.players.p.inserted,false)
})

test('Егерь · частичная обойма сохраняет остаток и сам экземпляр',()=>{
 const {w,p,s}=armed(),clip=grant(w,'p','ammo_11')
 grant(w,'p','ammo_03',3)
 for(let n=0;n<3;n++)assert.equal(loadWeapon(w,'p'),'')
 grant(w,'p','ammo_03',4);assert.equal(fillMagazine(w,'p',clip),'')
 const before=total(s),source=clip.parent
 assert.equal(JSON.parse(commonFrame(w)+'}').players.p.weaponReserve,4)
 assert.equal(loadWeapon(w,'p',clip),'')
 assert.equal(p.ammo,5);assert.equal(clip.magRounds,2);assert.equal(clip.parent,source)
 assert.equal(p.inserted,false);assert.equal(p.magDef,undefined);assert.equal(total(s),before)
 assert.equal(JSON.parse(commonFrame(w)+'}').players.p.weaponReserve,2)
 const copy=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 assert.equal(copy.store!.items[clip.id].magRounds,2);assert.equal(copy.players.p.ammo,5)
 assert.ok(verify(s))
})

test('Егерь · R выбирает заряженную обойму, а пустая не расходует патроны',()=>{
 const {w,p,s,run}=armed(),clip=grant(w,'p','ammo_11')
 grant(w,'p','ammo_03',4);assert.equal(fillMagazine(w,'p',clip),'')
 const source=clip.parent,before=total(s)
 action(w,'p','KeyR',{x:1,y:0});assert.equal(p.ammo,0);run(18)
 assert.equal(p.ammo,4);assert.equal(clip.magRounds,undefined);assert.equal(clip.parent,source)
 assert.equal(p.inserted,false);assert.equal(total(s),before)
 assert.equal(loadWeapon(w,'p',clip),'Обойма пуста');assert.equal(p.ammo,4)
 assert.ok(verify(s))
})

test('Егерь · ручной цикл обязателен перед загрузкой обоймой',()=>{
 const {w,p,s,run}=armed(),clip=grant(w,'p','ammo_11')
 grant(w,'p','ammo_03',2)
 assert.equal(loadWeapon(w,'p'),'');assert.equal(loadWeapon(w,'p'),'')
 grant(w,'p','ammo_03',3);assert.equal(fillMagazine(w,'p',clip),'')
 const before=total(s)
 action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5);p.cool=0
 assert.equal(p.ammo,1);assert.equal(p.chamber,false)
 assert.equal(loadWeapon(w,'p',clip),'Требуется передёрнуть затвор · R')
 action(w,'p','KeyR',{x:1,y:0});run(12)
 assert.equal(p.chamber,true);assert.equal(loadWeapon(w,'p',clip),'')
 assert.equal(p.ammo,4);assert.equal(total(s),before-1);assert.ok(verify(s))
})

test('Егерь · зарядка пустого оружия снимает оставшееся требование цикла',()=>{
 const {w,p,s,gun}=armed(),clip=grant(w,'p','ammo_11')
 gun.needsCycle=true;grant(w,'p','ammo_03',3);assert.equal(fillMagazine(w,'p',clip),'')
 assert.equal(loadWeapon(w,'p',clip),'')
 assert.equal(gun.needsCycle,undefined);assert.equal(p.ammo,3);assert.equal(p.chamber,true)
 assert.ok(verify(s))
})

test('Обойма · сломанная не используется, исправная выбирается автоматически',()=>{
 const {w,p,s,run}=armed(),broken=grant(w,'p','ammo_11'),ready=grant(w,'p','ammo_11')
 grant(w,'p','ammo_03',3);assert.equal(fillMagazine(w,'p',broken),'');broken.durability=0
 grant(w,'p','ammo_03',2);assert.equal(fillMagazine(w,'p',ready),'')
 assert.equal(loadWeapon(w,'p',broken),'BROKEN');assert.equal(broken.magRounds,3);assert.equal(p.ammo,0)
 action(w,'p','KeyR',{x:1,y:0});assert.equal(p.ammo,0);run(18)
 assert.equal(p.ammo,2);assert.equal(ready.magRounds,undefined);assert.equal(broken.magRounds,3)
 assert.ok(verify(s))
})

test('Обойма · нехватка места и закрытая сумка не меняют заряд',()=>{
 const {w,p,s}=armed(),clip=grant(w,'p','ammo_11')
 grant(w,'p','ammo_03',4);assert.equal(fillMagazine(w,'p',clip),'')
 const loaded=personal(s,'p','loaded'),before=total(s),source=clip.parent
 loaded.capacityMl=24
 assert.equal(loadWeapon(w,'p',clip),'NO_VOLUME')
 assert.equal(p.ammo,0);assert.equal(clip.magRounds,4);assert.equal(clip.parent,source);assert.equal(total(s),before)
 loaded.capacityMl=5000
 const bag=grant(w,'p','carry_01');assert.equal(move(s,clip,bag).code,'');bag.sealed=true
 assert.equal(loadWeapon(w,'p',clip),'SEALED');assert.equal(clip.magRounds,4);assert.equal(p.ammo,0)
 assert.ok(verify(s))
})

test('Обойма · ограничения массы и длины не расходуют патроны',()=>{
 const {w,p,s}=armed(),clip=grant(w,'p','ammo_11')
 grant(w,'p','ammo_03',4);assert.equal(fillMagazine(w,'p',clip),'')
 const loaded=personal(s,'p','loaded'),before=total(s)
 loaded.maxLoadG=66
 assert.equal(loadWeapon(w,'p',clip),'TOO_HEAVY');assert.equal(clip.magRounds,4);assert.equal(p.ammo,0)
 loaded.maxLoadG=1_000_000_000;loaded.lengthMm=70
 assert.equal(loadWeapon(w,'p',clip),'TOO_LONG');assert.equal(clip.magRounds,4);assert.equal(p.ammo,0)
 assert.equal(total(s),before);assert.ok(verify(s))
})

test('Обойма · совместимость, передача, смерть и неверный размер',()=>{
 const {w,p,s}=armed(2),clip=grant(w,'p','ammo_11')
 grant(w,'p','ammo_01',3);assert.equal(fillMagazine(w,'p',clip),'Нет подходящих боеприпасов')
 grant(w,'p','ammo_03',4);assert.equal(fillMagazine(w,'p',clip),'')
 const before=total(s),weight=mass(s,clip)
 assert.equal(handover(w,'p','q','ammo_11',false,clip.id),true)
 assert.equal(clip.magRounds,4);assert.equal(mass(s,clip),weight);assert.equal(total(s),before)
 p.hp=0;expire(w,'p');assert.equal(clip.magRounds,4);assert.equal(total(s),before);assert.ok(verify(s))
 clip.magRounds=6;assert.throws(()=>verify(s),/Патроны в магазине/)
})

test('Егерь и обойма · заряд сохраняется при спасении и смерти',()=>{
 const {w,p,s}=armed(),clip=grant(w,'p','ammo_11')
 grant(w,'p','ammo_03',2)
 assert.equal(loadWeapon(w,'p'),'');assert.equal(loadWeapon(w,'p'),'')
 grant(w,'p','ammo_03',3);assert.equal(fillMagazine(w,'p',clip),'')
 const before=total(s)
 collapse(w,'p');assert.equal(revive(w,'p'),true)
 assert.equal(p.ammo,2);assert.equal(clip.magRounds,3);assert.equal(total(s),before)
 expire(w,'p')
 assert.equal(clip.magRounds,3);assert.equal(total(s),before);assert.ok(verify(s))
})
