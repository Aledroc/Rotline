import assert from 'node:assert/strict'
import test from 'node:test'
import {grant,handover,personal} from '../inventory/actors.ts'
import {load,mass,move,used,verify} from '../inventory/ledger.ts'
import {loadWeapon,unload} from '../inventory/loadout.ts'
import {emptyMagazine,fillMagazine} from '../inventory/magazine.ts'
import {magazineSpec} from '../inventory/magazine-spec.ts'
import {commonFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {action,interaction} from '../sim.ts'
import {expire} from '../survival/lifecycle.ts'
import {scene,ward} from './ward.ts'

const total=(s:ReturnType<typeof ward>['s'],round:string)=>Object.values(s.items).reduce((n,v)=>
 n+(v.definitionId===round?v.count:0)+(magazineSpec(v.definitionId)?.round===round?v.magRounds??0:0),0)
const models=[['ranged_05','ammo_09','ammo_01',24],['ranged_07','ammo_10','ammo_05',20],['ranged_08','ammo_10','ammo_05',20]] as const
function armed(model:typeof models[number]){
 const env=ward(1,'long-mag-'+model[0]),{w,p}=env
 Object.assign(p,{x:930,y:910})
 const gun=grant(w,'p',model[0]),old=grant(w,'p',model[1]);p.gunId=gun.id
 grant(w,'p',model[2],3);assert.equal(loadWeapon(w,'p'),'')
 return {...env,gun,old}
}
for(const model of models){
 const [gunType,magType,round,capacity]=model
 test('Магазин длинного оружия · смена, патронник и перезапуск '+gunType,()=>{
  const {w,p,s,old,run}=armed(model),spare=grant(w,'p',magType)
  grant(w,'p',round,4);assert.equal(fillMagazine(w,'p',spare),'')
  const before=total(s,round),oldMass=mass(s,spare),carried=load(s,'p')
  assert.equal(p.bag[round],0)
  assert.equal(JSON.parse(commonFrame(w)+'}').players.p.weaponReserve,4)
  action(w,'p','KeyR',{x:1,y:0});assert.equal(p.ammo,3);run(41)
  assert.equal(p.ammo,5);assert.equal(p.chamber,true);assert.equal(old.magRounds,2)
  assert.equal(spare.parent,personal(s,'p','loaded').id)
  assert.equal(total(s,round),before);assert.equal(load(s,'p'),carried);assert.equal(mass(s,spare),oldMass-4*(round==='ammo_01'?12:14))
  assert.equal(JSON.parse(commonFrame(w)+'}').players.p.weaponReserve,2)
  const copy=restore(JSON.parse(JSON.stringify(w)),'training',scene)
  assert.equal(copy.store!.items[old.id].magRounds,2);assert.equal(copy.players.p.ammo,5)
  action(w,'p','hit',{x:1,y:0},false,undefined,()=>.5);p.cool=0
  action(w,'p','KeyR',{x:1,y:0});run(41)
  assert.equal(p.ammo,3);assert.equal(spare.magRounds,3);assert.equal(old.parent,personal(s,'p','loaded').id)
  assert.equal(total(s,round),before-1);assert.ok(verify(s))
 })
 test('Магазин длинного оружия · вместимость и разрядка '+magType+' '+gunType,()=>{
  const {w,p,s,old}=armed(model),spare=grant(w,'p',magType)
  grant(w,'p',round,capacity+3);assert.equal(fillMagazine(w,'p',spare),'')
  assert.equal(spare.magRounds,capacity);assert.equal(fillMagazine(w,'p',spare),'Магазин заряжен')
  assert.equal(emptyMagazine(w,'p',spare),'');assert.equal(spare.magRounds,undefined)
  assert.equal(unload(w,'p'),'');assert.equal(old.magRounds,2);assert.equal(p.ammo,0)
  assert.ok(verify(s))
 })
 test('Магазин длинного оружия · отказ при недостатке места атомарен '+gunType,()=>{
  const {w,p,s,old}=armed(model),spare=grant(w,'p',magType)
  grant(w,'p',round,4);assert.equal(fillMagazine(w,'p',spare),'')
  const loaded=personal(s,'p','loaded'),before=total(s,round),original=spare.parent
  loaded.capacityMl=used(s,loaded)
  assert.equal(loadWeapon(w,'p',spare),'NO_VOLUME')
  assert.equal(p.ammo,3);assert.equal(old.parent,loaded.id);assert.equal(spare.parent,original)
  assert.equal(spare.magRounds,4);assert.equal(total(s,round),before);assert.ok(verify(s))
 })
 test('Магазин длинного оружия · смерть сохраняет магазин '+gunType,()=>{
  const {w,s,old}=armed(model),before=total(s,round)
  expire(w,'p')
  assert.equal(old.magRounds,2);assert.equal(total(s,round),before);assert.ok(verify(s))
 })
}

test('Магазины · несовместимые калибры не смешиваются, передача сохраняет заряд',()=>{
 const {w,s}=ward(2),mag=grant(w,'p','ammo_10')
 grant(w,'p','ammo_01',4);assert.equal(fillMagazine(w,'p',mag),'Нет подходящих боеприпасов')
 grant(w,'p','ammo_05',4);assert.equal(fillMagazine(w,'p',mag),'')
 const before=total(s,'ammo_05'),weight=mass(s,mag)
 assert.equal(handover(w,'p','q','ammo_10',false,mag.id),true)
 assert.equal(mag.magRounds,4);assert.equal(mass(s,mag),weight);assert.equal(total(s,'ammo_05'),before)
 assert.ok(verify(s))
})

test('Магазин · содержимое сохраняется при сборе вещей отключившегося',()=>{
 const {w,p,q,s}=ward(2),gun=grant(w,'p','ranged_07'),mag=grant(w,'p','ammo_10')
 Object.assign(p,{x:930,y:910,gunId:gun.id});Object.assign(q,{x:930,y:911})
 grant(w,'p','ammo_05',3);assert.equal(loadWeapon(w,'p'),'')
 const before=total(s,'ammo_05');p.online=false
 const prompt=interaction(w,'q');assert.match(prompt!.label,/ушедшего героя/);prompt!.run()
 assert.equal(mag.magRounds,2);assert.equal(total(s,'ammo_05'),before);assert.ok(verify(s))
})

test('Магазины · заполненный L20 устанавливается без свободных патронов',()=>{
 const {w,p,s}=ward(1),gun=grant(w,'p','ranged_07'),mag=grant(w,'p','ammo_10')
 p.gunId=gun.id;grant(w,'p','ammo_05',4);assert.equal(fillMagazine(w,'p',mag),'')
 assert.equal(p.bag.ammo_05,0);assert.equal(loadWeapon(w,'p',mag),'')
 assert.equal(p.ammo,4);assert.equal(p.chamber,true);assert.equal(mag.magRounds,undefined)
 assert.ok(verify(s))
})

test('Магазины · отказ начальной установки возвращает полный магазин на место',()=>{
 const {w,p,s}=ward(1),gun=grant(w,'p','ranged_07'),mag=grant(w,'p','ammo_10')
 p.gunId=gun.id;grant(w,'p','ammo_05',4);assert.equal(fillMagazine(w,'p',mag),'')
 const loaded=personal(s,'p','loaded'),source=mag.parent,before=total(s,'ammo_05')
 loaded.capacityMl=355
 assert.equal(loadWeapon(w,'p',mag),'NO_VOLUME')
 assert.equal(mag.parent,source);assert.equal(mag.magRounds,4);assert.equal(p.ammo,0)
 assert.equal(total(s,'ammo_05'),before);assert.ok(verify(s))
})

test('Магазины · чужой тип и неверная вместимость отклоняются',()=>{
 const {w,p,s}=ward(1),gun=grant(w,'p','ranged_07'),wrong=grant(w,'p','ammo_09')
 p.gunId=gun.id;grant(w,'p','ammo_01',4);assert.equal(fillMagazine(w,'p',wrong),'')
 assert.equal(loadWeapon(w,'p',wrong),'INCOMPATIBLE');assert.equal(wrong.magRounds,4);assert.equal(p.ammo,0)
 wrong.magRounds=25;assert.throws(()=>verify(s),/Патроны в магазине/)
})

test('Магазины · закрытая сумка не отдаёт запасной магазин',()=>{
 const {w,p,s}=armed(models[1]),spare=grant(w,'p','ammo_10'),bag=grant(w,'p','carry_01')
 grant(w,'p','ammo_05',4);assert.equal(fillMagazine(w,'p',spare),'')
 assert.equal(move(s,spare,bag).code,'');bag.sealed=true
 assert.equal(loadWeapon(w,'p',spare),'SEALED');assert.equal(p.ammo,3);assert.equal(spare.magRounds,4)
})

for(const model of [models[0],models[1]])test('Магазин · можно заменить полный установленный '+model[1],()=>{
 const {w,p,s,old,run}=armed(model)
 grant(w,'p',model[2],model[3]-2);assert.equal(loadWeapon(w,'p'),'')
 assert.equal(p.ammo,model[3]+1)
 const spare=grant(w,'p',model[1]);grant(w,'p',model[2],4);assert.equal(fillMagazine(w,'p',spare),'')
 const before=total(s,model[2]);action(w,'p','KeyR',{x:1,y:0});run(41)
 assert.equal(old.magRounds,model[3]);assert.equal(p.ammo,5);assert.equal(total(s,model[2]),before)
 assert.ok(verify(s))
})
