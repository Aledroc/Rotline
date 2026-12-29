import test from 'node:test'
import assert from 'node:assert/strict'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero,action} from '../sim.ts'
import {baseProfile} from '../characters/creation.ts'
import {type Role} from '../characters/catalog.ts'
import {recordTrace,fieldInsights,itemInsight} from '../characters/expertise.ts'
import {hour,pickBonus} from '../characters/growth.ts'
import {initialize} from '../inventory/state.ts'
import {applyItem} from '../inventory/use.ts'
import {issue} from '../inventory/ledger.ts'
import {carrying,ground,onFoot} from '../inventory/actors.ts'
import {worldFrame} from '../inventory/public.ts'
import {roomOptions} from '../interiors/actions.ts'

const key='55.79,49.12~city',scene=buildScene(key)
function start(role:Role){
 const w=district(key,scene)
 const p=w.players.x=spawnHero(w,role,0,baseProfile(role))
 const s=initialize(w)
 const at=(i:number)=>Object.assign(p,onFoot(w.sites[i]))
 const see=()=>fieldInsights(w,'x').hints.join()
 const info=(d:string)=>itemInsight(w,'x',issue(s,ground(s,p),d,1,w.t)).join()
 return {p,w,s,at,see,info}
}
test('Профессии • знание улиц, почвы, линии, износа, классов шин, ткани и хранения',()=>{
 const {p,w,see,at,info}=start('mechanic')
 assert.doesNotMatch(see(),/шины|Фургон/)
 assert.match(info('auto_15'),/класса M/)
 at(1)
 assert.match(see(),/Фургон/)
 assert.doesNotMatch(see(),/Диагностика/)
 assert.ok(pickBonus(p,'mechanics',2,0))
 assert.match(see(),/Диагностика/)
 assert.doesNotMatch(info('auto_01'),/Установлено/)
 p.skills.mechanics.level=3
 assert.match(info('auto_01'),/Установлено/)
 assert.doesNotMatch(info('wear_02'),/лоскуты/)
 assert.doesNotMatch(info('fresh_10'),/ещё около/)
 const q=w.players.q=spawnHero(w,'courier')
 assert.equal(new Set(q.book.streets).size,2)
 const a=JSON.parse(worldFrame(w,'x')),b=JSON.parse(worldFrame(w,'q'))
 assert.deepEqual(b.insights.streets,q.book.streets)
 assert.equal(a.insights.streets,undefined)
 assert.equal(a.players.q.book,undefined)
 assert.equal(b.players.x.skills,undefined)
 w.power=true;w.radio=true;w.charge=100
 assert.doesNotMatch(see(),/Линия/)
 const elec=start('electrician')
 Object.assign(elec.w,{power:true,radio:true,charge:100})
 assert.match(elec.see(),/8 Вт · запас 90/)
 assert.match(start('tailor').info('wear_02'),/лоскуты/)
 assert.match(start('cook').info('fresh_10'),/ещё около 360 ч/)
 const farm=start('grower')
 farm.s.plots=[{...onFoot(farm.p),water:65,nutrients:50,stage:0,last:0}]
 assert.match(farm.see(),/Влажность почвы 65%/)
 farm.p.level++
 assert.doesNotMatch(farm.see(),/Влажность/)
})
test('Обстановка • плотник и смотритель видят разные сведения об одной двери',()=>{
 const work=start('carpenter'),hall=start('keeper')
 for(const {w,p} of [work,hall]){
  Object.assign(p,onFoot(w.sites[0].outside!))
  const door=w.sites[0].door!
  const d=Math.hypot(p.x-door.x,p.y-door.y)
  p.x=door.x+(p.x-door.x)*.85/d
  p.y=door.y+(p.y-door.y)*.85/d
 }
 const list=roomOptions(work.w,'x').find(a=>a.op==='open')!
 assert.match(list.tool!,/крепление/)
 const option=roomOptions(hall.w,'x').find(a=>a.subject===list.subject)!
 assert.match(option.tool!,/м$/)
 assert.ok(option.noise>1)
 hall.p.skills.stealth.level=3
 option.execute()
 const close=roomOptions(hall.w,'x').find(a=>a.op==='close')!
 assert.equal(close.noise,1)
})
test('Следы • близость, уровень, часы, опыт за первую проверку, число следов',()=>{
 const scout=start('ranger'),{w,p,see}=scout
 const mob={...onFoot(p),hp:100,cool:0}
 w.mobs=[mob,{...mob}]
 recordTrace(w,mob);recordTrace(w,mob)
 assert.equal(w.traces.length,1)
 assert.match(see(),/свежие/)
 p.level++
 action(w,'x','KeyL',p)
 assert.equal(p.skills.sight.xp,0)
 p.level--
 w.t+=hour
 assert.match(see(),/меньше двух часов/)
 action(w,'x','KeyL',p);action(w,'x','KeyL',p)
 assert.equal(p.skills.sight.xp,3)
 p.skills.sight.level=7
 assert.match(see(),/небольшая группа/)
 w.t+=hour
 assert.match(see(),/старые/)
 w.t+=hour
 assert.doesNotMatch(see(),/следы/i)
})
test('Связь • повторный сигнал распознан диспетчером, опыт за новый источник',()=>{
 const {p,w,s}=start('dispatcher')
 const rx=carrying(s,'x','signal_01')!
 const hear=()=>applyItem(w,'x',rx,undefined,{v:1,type:'UseItem',commandId:'signal',inputSeq:1,from:{id:rx.parent,rev:1}})
 assert.equal(hear().code,'')
 assert.equal(p.skills.radio.xp,3)
 assert.match(itemInsight(w,'x',rx).join(),/уже слышали/)
 assert.equal(hear().code,'')
 assert.equal(p.skills.radio.xp,3)
 assert.match(p.notes!.join(),/Повтор передачи/)
 w.sent=true
 assert.equal(hear().code,'')
 assert.equal(p.skills.radio.xp,6)
})
