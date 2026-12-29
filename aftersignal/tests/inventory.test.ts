import test from 'node:test'
import assert from 'node:assert/strict'
import {district,spawnHero,tick,action,interaction,target} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {floorOf} from '../interiors/layout.ts'
import {materialize} from '../interiors/supplies.ts'
import {view} from '../inventory/access.ts'
import {beginInventory,ref,validRequest,byCommand} from '../inventory/commands.ts'
import {market,quote,cost,caravan} from '../inventory/market.ts'
import {takeSite,initialize} from '../inventory/state.ts'
import {grant,personal,refresh,carrying,ground,owned,handover} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {bin,move,issue,verify,load,consume,children} from '../inventory/ledger.ts'
import {restore} from '../persistence.ts'
import type {Request,Revision,Operation} from '../inventory/model.ts'

const scene=buildScene('training')
const hospital=floorOf(scene,scene.plans.get(scene.map.places[4].plan!)!)!
const trolley=hospital.fixtures.find(v=>v.kind==='trolley')!
const stand=hospital.fixtures.find(v=>v.kind==='nightstand'&&!v.binding)!
const idle={x:0,y:0,run:false,slow:false}
let seq=0
function command(from:Revision,type:Operation,fields:Partial<Request>={}):Request{
 return {commandId:'p-'+(++seq),type,v:1,from:ref(from),inputSeq:seq,...fields}
}
function party(){
 const w=district('training',scene)
 const p=w.players.p=spawnHero(w,'medic'),q=w.players.q=spawnHero(w,'mechanic')
 Object.assign(p,trolley.stand);Object.assign(q,trolley.stand)
 w.mobs=[]
 const s=initialize(w)
 s.seed='scenario'
 const input=new Map([['p',idle],['q',idle]])
 const run=(n:number)=>{for(let i=0;i<n;i++)tick(w,input)}
 function doIt(id:string,c:Request){
  const r=beginInventory(w,id,c)
  if(r)return r
  let tries=1000
  while(w.players[id].packing&&tries--)run(1)
  const receipt=byCommand(s,id,c.commandId)
  assert.ok(receipt)
  return receipt
 }
 return {w,p,q,s,input,run,doIt}
}

test('Секции · видимость, повторный вход, доступ через стену и этаж, частичный обыск и сохранение',()=>{
 const {w,s,p,run,doIt}=party()
 const before=view(w,'p'),contact=before.contacts.find(v=>v.id===trolley.id&&v.section===0)!
 assert.ok(contact)
 const search=command(contact,'Search',{option:'0'})
 assert.equal(beginInventory(w,'p',search),undefined)
 run(23)
 assert.ok(!s.searched[trolley.id]&&!view(w,'p').items.some(v=>v.parent.includes(trolley.id)))
 run(1)
 const bins=materialize(w,hospital,trolley)
 assert.equal(bins.length,2)
 const frame=view(w,'p')
 assert.ok(frame.roots.some(b=>b.id===bins[0].id))
 assert.ok(!frame.roots.some(b=>b.id===bins[1].id))
 assert.ok(!JSON.stringify(frame).includes('scenario'))
 const other=frame.contacts.find(v=>v.id===trolley.id&&v.section===1)!
 const deeper=command(other,'Search',{option:'1'})
 beginInventory(w,'p',deeper);run(20);action(w,'p','Escape',p);run(30)
 assert.equal(byCommand(s,'p',deeper.commandId)!.code,'INTERRUPTED')
 assert.equal(bins[1].opened,false)
 const after=restore(JSON.parse(JSON.stringify(w)),'training',scene);after.players.p.online=true
 assert.ok(view(after,'p').roots.some(b=>b.id===bins[0].id))
 assert.equal(doIt('p',command(other,'Search',{option:'1'})).code,'OK')
 const intent=()=>command(bins[0],'Retrieve',{itemId:bins[0].contents[0]})
 p.level=1
 assert.equal(doIt('p',intent()).code,'NO_ACCESS')
 p.level=0;p.x=1070
 assert.equal(doIt('p',intent()).code,'NO_ACCESS')
 assert.ok(verify(s))
})
test('LOOT-02 · последний предмет, одинаковое начало, две ревизии, повтор команды после перезапуска',()=>{
 const {w,s,run,doIt}=party()
 const contact=view(w,'p').contacts.find(v=>v.id===trolley.id&&v.section===0)!
 doIt('p',command(contact,'Search'))
 const front=materialize(w,hospital,trolley)[0]
 const a=personal(s,'p','pocket'),b=personal(s,'q','pocket')
 const itemId=front.contents[0]
 const left=command(front,'MoveItem',{itemId,count:1,to:ref(a)})
 const right=command(front,'MoveItem',{itemId,count:1,to:ref(b)})
 const v0=front.rev,v1=a.rev
 beginInventory(w,'p',left);beginInventory(w,'q',right);beginInventory(w,'p',left)
 run(9)
 assert.equal(front.rev,v0+1);assert.equal(a.rev,v1+1)
 const won=byCommand(s,'p',left.commandId)!
 assert.equal(won.code,'OK')
 assert.equal(won.from?.rev,front.rev)
 assert.equal(won.to?.rev,a.rev)
 assert.equal(byCommand(s,'q',right.commandId)?.code,'STALE_CONTAINER')
 assert.equal(s.items[itemId].parent,a.id)
 const snapshot=JSON.parse(JSON.stringify(w))
 const restored=restore(snapshot,'training',scene)
 restored.players.p.online=true
 assert.deepEqual(beginInventory(restored,'p',left),JSON.parse(JSON.stringify(won)))
 assert.deepEqual(restored.store!.items,snapshot.store.items)
 assert.ok(verify(s))
})
test('Очередь · сначала отмеченное, затем лёгкое, движение и ранение отменяют остаток',()=>{
 const {w,p,s,input,run,doIt}=party()
 const floor=ground(s,p),c=issue(s,floor,'paper_06'),a=issue(s,floor,'drink_02'),b=issue(s,floor,'tools_02')
 const picked=command(floor,'Pin',{itemId:a.id})
 doIt('p',picked)
 const take=command(floor,'TakeAll')
 beginInventory(w,'p',take)
 run(8)
 assert.equal(a.parent===floor.id,false)
 assert.equal(b.parent,floor.id);assert.equal(c.parent,floor.id)
 run(8)
 assert.equal(c.parent===floor.id,false)
 input.set('p',{...idle,y:1});run(1)
 assert.equal(b.parent,floor.id)
 assert.equal(byCommand(s,'p',take.commandId)?.moved,2)
 input.set('p',idle)
 const last=command(floor,'TakeAll')
 beginInventory(w,'p',last);run(5);p.hp-=4;run(5)
 assert.equal(byCommand(s,'p',last.commandId)?.code,'INTERRUPTED')
 assert.equal(b.parent,floor.id);assert.equal(floor.contents.length,1)
 assert.ok(verify(s))
})
test('QUEST-01 · получить до заказа, разобрать пустую тумбу, повторить запрос и сдать оригинал',()=>{
 const {w,s,p,doIt}=party()
 Object.assign(p,stand.stand)
 for(const v of owned(s,'p','drink_01'))consume(s,v)
 const front=materialize(w,hospital,stand)[0]
 for(const v of children(s,front))consume(s,v)
 const original=issue(s,front,'drink_01')
 refresh(w,'p')
 assert.equal(p.bag.drink_01,0)
 const cabinet=view(w,'p').contacts.find(c=>c.id===stand.id)!
 assert.equal(doIt('p',command(cabinet,'Search')).code,'OK')
 const take=command(front,'Retrieve',{itemId:original.id})
 assert.equal(doIt('p',take).code,'OK')
 assert.equal(p.bag.drink_01,1)
 const disassemble=view(w,'p').contacts.find(c=>c.break&&c.id===stand.id)!
 assert.ok(disassemble)
 const demolition=command(disassemble,'Dismantle',{option:'spill'})
 assert.equal(doIt('p',demolition).code,'OK')
 assert.ok(w.geo!.changes[stand.id].broken)
 assert.ok(w.drops.some(d=>d.definitionId==='build_01'))
 assert.equal(doIt('p',take).code,'OK')
 assert.equal(carrying(s,'p','drink_01')?.id,original.id)
 assert.equal(doIt('p',command(disassemble,'Dismantle',{option:'spill'})).code,'STALE_CONTAINER')
 Object.assign(w,{power:true,radio:true,charge:500,sent:true,stored:true})
 w.sites.forEach(site=>{site.empty=true;site.open=true})
 w.campaign.antenna=true
 Object.assign(p,{x:w.sites[2].x,y:w.sites[2].y})
 assert.match(interaction(w,'p')!.label,/Передать воду/)
 action(w,'p','KeyE',p)
 assert.ok(!s.items[original.id])
 assert.equal(w.campaign.supplies,1)
 assert.equal(p.bag.drink_01,0)
 const back=restore(w,'training',scene)
 assert.ok(back.geo!.changes[stand.id].broken)
 assert.equal(back.campaign.supplies,1)
 assert.ok(!back.store!.items[original.id]&&verify(back.store!))
})
test('Состояние и длительность · один глоток 100 мл, одна перевязка, 4 дозы, износ и заряд',()=>{
 const {w,p,s,doIt,run}=party()
 const water=carrying(s,'p','drink_01')!,before=load(s,'p')
 p.water=50
 const use=(v:typeof water)=>command(bin(s,v.parent)!,'UseItem',{itemId:v.id})
 beginInventory(w,'p',use(water))
 const ticks=p.packing!.until-w.t
 assert.ok([16+5,16+9,16+24].includes(ticks))
 run(ticks-1)
 assert.equal(water.fluid?.ml,500)
 run(1)
 assert.equal(water.fluid?.ml,400)
 assert.equal(load(s,'p'),before-100)
 assert.ok(p.water>53.9&&p.water<=54)
 const wound=p.body[1],dress=carrying(s,'p','med_01')!
 Object.assign(wound,{pain:45,trauma:50,loss:.18})
 beginInventory(w,'p',use(dress))
 run(47)
 assert.equal(wound.loss,.18)
 run(26)
 assert.ok(wound.bandaged&&!wound.loss)
 const gel=grant(w,'p','med_05')
 for(let i=3;i>=0;i--){
  assert.equal(doIt('p',use(gel)).code,'OK')
  assert.equal(s.items[gel.id]?.charge??0,i)
 }
 const light=grant(w,'p','power_13')
 const cell=grant(w,'p','power_01')
 assert.equal(doIt('p',use(light)).code,'NO_CHARGE')
 assert.equal(doIt('p',use(cell)).code,'OK')
 assert.equal(doIt('p',use(light)).code,'OK')
 assert.ok(p.light&&cell.charge<100&&cell.parent===light.id)
 assert.ok(verify(s))
})
test('Караван · цена всей партии, ограниченный выкуп, последняя вещь, реальное списание, одна смена в день',()=>{
 const {w,p,q,s,doIt}=party()
 assert.equal(cost(Array.from({length:3},()=>({value:3,condition:.5,scarcity:1,relation:1,count:1}))),5)
 const pos=w.sites[2]
 for(const a of [p,q])Object.assign(a,{x:pos.x,y:pos.y,marketCredit:100})
 const counter=s.roots[market],stock=counter.contents.slice(),v=s.items[stock[0]]
 const buy=command(counter,'Trade',{itemId:v.id,option:String(quote(s,v).value)}),other={...buy,commandId:'q'}
 assert.equal(doIt('p',command(counter,'Retrieve',{itemId:v.id})).code,'NO_ACCESS')
 assert.equal(doIt('p',buy).code,'OK')
 assert.equal(doIt('q',other).code,'STALE_CONTAINER')
 const sale=command(bin(s,v.parent)!,'Trade',{itemId:v.id,option:String(quote(s,v).value),to:ref(counter)})
 assert.ok(Number(sale.option)<=Number(buy.option)*.65)
 assert.equal(doIt('p',sale).code,'OK')
 assert.ok(p.marketCredit!<100&&counter.contents.includes(v.id))
 const serial=s.serial
 caravan(w);assert.equal(s.serial,serial)
 w.t+=72000;caravan(w)
 assert.ok(s.serial>serial)
 const after=s.serial
 caravan(w);assert.equal(s.serial,after)
 assert.ok(verify(s))
})
test('Команды · неверные количества, недоступная чужая сумка и ложное назначение',()=>{
 const {s,doIt}=party()
 const water=carrying(s,'p','drink_01')!,from=bin(s,water.parent)!
 for(const n of [0,-5,2.4,1e20,NaN])assert.ok(!validRequest(command(from,'MoveItem',{count:n,itemId:water.id,to:ref(from)})))
 assert.equal(doIt('p',command(from,'MoveItem',{count:1,itemId:water.id,to:ref(personal(s,'q','hands'))})).code,'NO_ACCESS')
 assert.equal(doIt('p',command(from,'MoveItem',{count:1,itemId:water.id,to:{id:'__proto__',rev:0}})).code,'NO_ACCESS')
 assert.equal(water.parent,from.id)
})

test('Питание • извлечение из горящего фонаря, повторная установка без нового заряда',()=>{
 const {w,p,s,doIt}=party()
 const light=grant(w,'p','power_13'),cell=grant(w,'p','power_01')
 const use=(v:typeof light)=>doIt('p',command(bin(s,v.parent)!,'UseItem',{itemId:v.id}))
 assert.equal(use(cell).code,'OK')
 assert.equal(use(light).code,'OK')
 const before=cell.charge
 assert.equal(light.charge,before)
 assert.equal(doIt('p',command(light,'MoveItem',{itemId:cell.id,count:1,to:ref(personal(s,'p','belt'))})).code,'OK')
 assert.ok(!p.light&&!light.active)
 assert.equal(light.charge,0)
 assert.equal(cell.charge,before)
 assert.equal(use(light).code,'NO_CHARGE')
 assert.equal(use(cell).code,'OK')
 assert.equal(light.charge,before)
 assert.ok(verify(s))
})
test('Оружие • заряженный пистолет в сумке, перенос только после разрядки',()=>{
 const {w,p,s,doIt}=party()
 const bag=carrying(s,'p','carry_01')!,gun=grant(w,'p','ranged_01')
 if(gun.parent!==bag.id)assert.equal(move(s,gun,bag).code,'')
 grant(w,'p','ammo_08');grant(w,'p','ammo_01',8)
 assert.equal(loadWeapon(w,'p'),'')
 assert.equal(p.ammo,8)
 const drop=()=>doIt('p',command(bin(s,bag.parent)!,'Drop',{itemId:bag.id}))
 assert.equal(drop().code,'BUSY')
 assert.equal(handover(w,'p','q','carry_01'),false)
 assert.equal(doIt('p',command(bag,'UseItem',{itemId:gun.id,option:'empty'})).code,'OK')
 assert.equal(drop().code,'OK')
 assert.equal(gun.parent,bag.id)
 assert.equal(p.ammo,0)
 assert.ok(!p.gunId)
 assert.ok(verify(s))
})
test('Цепочка холода • открытый кейс, сброс в комнате, возврат после загрузки без копий',()=>{
 const {w,p,s,doIt,run}=party()
 assert.ok(takeSite(w,'p',4,true))
 for(const site of w.sites)site.empty=true
 w.fixed=w.power=true;w.charge=100
 const box=carrying(s,'p','clinic_05')!,sample=carrying(s,'p','clinic_12')!
 const toggle=()=>doIt('p',command(bin(s,box.parent)!,'Unseal',{itemId:box.id}))
 assert.equal(toggle().code,'OK')
 const start=w.cold
 run(20)
 assert.equal(w.cold,start-120)
 assert.equal(toggle().code,'OK')
 const ready=w.cold
 run(20)
 assert.equal(w.cold,ready-20)
 assert.equal(doIt('p',command(bin(s,box.parent)!,'Drop',{itemId:box.id})).code,'OK')
 assert.equal(w.lost.clinic_12.x,p.x)
 assert.match(target(w,'p').text,/Забрать/)
 const copy=restore(w,'training',scene)
 assert.deepEqual(copy.lost,w.lost)
 assert.equal(copy.store!.items[sample.id].parent,box.id)
 assert.equal(doIt('p',command(bin(s,box.parent)!,'Retrieve',{itemId:box.id})).code,'OK')
 assert.ok(!w.lost.clinic_12)
 assert.equal(carrying(s,'p','clinic_12')!.id,sample.id)
 assert.equal(Object.values(s.items).filter(v=>v.bound==='lamp/sample').length,1)
 assert.ok(verify(s))
})
