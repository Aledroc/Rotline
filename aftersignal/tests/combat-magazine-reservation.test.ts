import assert from 'node:assert/strict'
import test from 'node:test'
import {grant,personal} from '../inventory/actors.ts'
import {beginInventory,ref} from '../inventory/commands.ts'
import {bin,children,rootOf,verify} from '../inventory/ledger.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {commonFrame} from '../inventory/public.ts'
import {restore} from '../persistence.ts'
import {action,tick} from '../sim.ts'
import {collapse,revive} from '../survival/lifecycle.ts'
import {scene,ward} from './ward.ts'

function prepared(spare=true){
 const env=ward(1,'magazine-reservation'),{w,p}=env
 Object.assign(p,{x:930,y:910})
 const gun=grant(w,'p','ranged_01'),old=grant(w,'p','ammo_08')
 grant(w,'p','ammo_01',3);assert.equal(loadWeapon(w,'p'),'')
 const next=spare?grant(w,'p','ammo_08'):undefined
 grant(w,'p','ammo_01',12)
 return {...env,gun,old,next}
}
const reload=(w:ReturnType<typeof ward>['w'])=>action(w,'p','KeyR',{x:0,y:0})
const mags=(env:ReturnType<typeof ward>)=>children(env.s,personal(env.s,'p','loaded')).filter(x=>x.definitionId==='ammo_08')

test('Магазин · без запасного нельзя начать смену текущего',()=>{
 const env=prepared(false),{w,p,old,s}=env
 reload(w)
 assert.equal(p.reloading,false);assert.equal(p.progress,0)
 assert.match(p.notice!.text,/Нужен/)
 assert.deepEqual(mags(env).map(x=>x.id),[old.id])
 assert.equal(p.ammo,3);assert.ok(verify(s))
})

test('Магазин · резерв и выбранный экземпляр сохраняются при паузе и перезапуске',()=>{
 const env=prepared(),{w,p,old,next,s,run}=env
 const rounds=Object.values(s.items).filter(x=>x.definitionId==='ammo_01').reduce((n,x)=>n+x.count,0)
 reload(w)
 assert.equal(p.reloadMag,next!.id);assert.equal(p.reloading,true)
 assert.equal('reloadMag' in JSON.parse(commonFrame(w)+'}').players.p,false)
 run(15)
 assert.equal(p.progress,750);assert.equal(rootOf(s,old).owner,'p')
 assert.notEqual(old.parent,personal(s,'p','loaded').id)
 reload(w)
 assert.equal(p.reloading,false);assert.equal(p.reloadMag,next!.id)
 const restored=restore(JSON.parse(JSON.stringify(w)),'training',scene)
 const rp=restored.players.p;rp.online=true
 assert.equal(rp.reloadMag,next!.id);assert.equal(rp.progress,750)
 reload(restored)
 const inputs=new Map([['p',{x:0,y:0,run:false,slow:false}]])
 for(let n=0;n<26;n++)tick(restored,inputs)
 assert.equal(rp.reloading,false);assert.equal(rp.reloadMag,undefined)
 assert.deepEqual(children(restored.store!,personal(restored.store!,'p','loaded')).filter(x=>x.definitionId==='ammo_08').map(x=>x.id),[next!.id])
 assert.notEqual(restored.store!.items[old.id].parent,personal(restored.store!,'p','loaded').id)
 assert.equal(Object.values(restored.store!.items).reduce((n,x)=>n+(x.definitionId==='ammo_01'?x.count:0)+(x.magRounds??0),0),rounds)
 assert.equal(restored.store!.items[old.id].magRounds,2)
 assert.ok(verify(restored.store!))
})

test('Магазин · отмена до извлечения освобождает резерв',()=>{
 const env=prepared(),{w,p,next,run}=env
 reload(w);run(8);assert.equal(p.progress,400)
 reload(w)
 assert.equal(p.reloading,false);assert.equal(p.progress,0);assert.equal(p.reloadMag,undefined)
 assert.equal(rootOf(env.s,next!).owner,'p')
})

test('Магазин · резерв возвращается после спасения упавшего игрока',()=>{
 const env=prepared(),{w,p,next,run}=env
 reload(w);run(15);assert.equal(p.reloadMag,next!.id)
 collapse(w,'p')
 assert.equal(p.reloadMag,undefined)
 assert.equal(revive(w,'p'),true)
 assert.equal(p.reloadMag,next!.id);assert.equal(p.progress,750);assert.equal(p.reloading,false)
 reload(w);run(26)
 assert.deepEqual(mags(env).map(x=>x.id),[next!.id]);assert.ok(verify(env.s))
})

test('Магазин · падение до извлечения освобождает резерв после спасения',()=>{
 const {w,p,next}=prepared()
 reload(w);assert.equal(p.reloadMag,next!.id);assert.equal(p.progress,0)
 collapse(w,'p');assert.equal(revive(w,'p'),true)
 assert.equal(p.reloadMag,undefined);assert.equal(p.progress,0);assert.equal(p.reloading,false)
 assert.doesNotThrow(()=>restore(JSON.parse(JSON.stringify(w)),'training',scene))
})

test('Магазин · повреждённая ссылка резерва не загружается',()=>{
 const {w,p}=prepared()
 reload(w)
 p.reloadMag='i-does-not-exist'
 assert.throws(()=>restore(JSON.parse(JSON.stringify(w)),'training',scene),/Некорректный резерв магазина/)
})

test('Магазин · зарезервированный экземпляр нельзя выбросить во время паузы',()=>{
 const {w,p,s,next,run}=prepared()
 reload(w);run(15);reload(w)
 assert.equal(p.reloading,false);assert.equal(p.reloadMag,next!.id)
 const result=beginInventory(w,'p',{v:1,type:'Drop',commandId:'drop-reserved',inputSeq:1,
  from:ref(bin(s,next!.parent)!),itemId:next!.id,itemRev:next!.rev,count:1})
 assert.equal(result?.code,'BUSY');assert.equal(rootOf(s,next!).owner,'p')
})
