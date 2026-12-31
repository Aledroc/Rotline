import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {playtest} from './playtest.mjs'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {combine} from '../inventory/ledger.ts'
import {initialize} from '../inventory/state.ts'
import {grant,carrying,refresh} from '../inventory/actors.ts'
import {TRAINING} from '../worldgen/catalog.ts'

const scene=buildScene(TRAINING),world=district(TRAINING,scene)
const ground=floorOf(scene,scene.plans.get(world.sites[4].plan))
const trolley=ground.fixtures.find(v=>v.kind==='trolley')
const ids=[randomUUID(),randomUUID()]
world.mobs=[]
for(const [i,id] of ids.entries()){
 const actor=world.players[id]=spawnHero(world,i?'mechanic':'medic',i)
 Object.assign(actor,trolley.stand)
}
const store=initialize(world)
store.seed='inventory-regression'
const cup=grant(world,ids[0],'camp_06')
const bottle=carrying(store,ids[0],'drink_01')
const dressings=carrying(store,ids[0],'med_01')
assert.equal(dressings.count,2)
assert.equal(combine(store,grant(world,ids[0],'med_01'),dressings),'')
grant(world,ids[0],'melee_01')
grant(world,ids[0],'power_13')
grant(world,ids[1],'power_05')
const pack=carrying(store,ids[0],'carry_01')
refresh(world,ids[0])
await playtest({world,port:5244},async({open,read,restart})=>{
 const a=await open('inventory-a',ids[0]),b=await open('inventory-b',ids[1],{large:true})
 const key=a.page.keyboard,menu=a.page.locator('#kit')
 async function bag(v){
  await v.page.keyboard.press('i')
  await v.page.locator('#kitList .line').first().waitFor()
  await v.page.evaluate(async()=>{const image=new Image();image.src='/sheets/icon.png';await image.decode()})
  await v.page.waitForTimeout(140)
 }
 const checked=async v=>{
  const sizes=await v.page.locator('#kit .rail:visible, #kitDetail:visible, #kitList:visible').evaluateAll(nodes=>nodes.map(n=>[n.scrollWidth,n.clientWidth,n.clientHeight]))
  assert.ok(sizes.every(([actual,w,h])=>actual<=w+2&&h>85),JSON.stringify(sizes))
  assert.ok(await v.page.locator('#kit').isVisible())
 }
 const click=(v,label)=>v.page.locator('#kit button').filter({hasText:label}).first().click()
 const pick=(v,d)=>v.page.locator('#kit [data-id="'+d.id+'"]').click()
 async function command(v,label,ok='OK'){
  const n=v.receipts.length
  await click(v,label)
  await v.wait(()=>v.receipts.length>n,'результат '+label)
  const receipt=v.receipts.at(-1)
  assert.equal(receipt.code,ok,JSON.stringify(receipt))
  await v.wait(()=>v.inventory.rev>=receipt.state&&!v.inventory.work,'инвентарь '+label)
 }
 await bag(a);await bag(b)
 await checked(a);await checked(b)
 await pick(a,bottle)
 await a.shot('inventory-full')
 await b.shot('inventory-large')
 await a.page.locator('#kitPour').selectOption(cup.id)
 await a.page.locator('#kitMl').fill('300')
 await command(a,'Перелить')
 await a.wait(()=>a.inventory.items.some(v=>v.id===bottle.id&&v.fluid?.ml===200),'остаток')
 assert.equal(a.inventory.items.find(v=>v.id===cup.id).fluid.ml,300)
 await pick(a,dressings)
 await a.page.locator('#kitCount').fill('1')
 await command(a,'Разделить')
 assert.equal(a.inventory.items.filter(v=>v.definitionId==='med_01').length,2)
 await a.shot('inventory-separate')
 await command(a,'Объединить')
 assert.equal(a.inventory.items.find(v=>v.id===dressings.id).count,3)
 await pick(a,cup)
 await a.page.locator('#kitDest').selectOption(pack.id)
 await command(a,'Перенести')
 assert.equal(a.inventory.items.find(v=>v.id===cup.id).parent,pack.id)
 await pick(a,pack)
 await command(a,'На землю')
 await a.wait((p,w)=>!p.bag.carry_01&&w.drops.some(d=>d.definitionId==='carry_01'),'рюкзак на земле')
 await key.press('i')
 await a.page.waitForTimeout(460)
 await a.shot('inventory-ground')
 await bag(a)
 await key.press('x')
 await a.page.locator('#kit [data-id="'+pack.id+'"]').waitFor()
 await pick(a,pack)
 await command(a,'Забрать')
 assert.equal(a.inventory.items.find(v=>v.id===cup.id).parent,pack.id)
 await a.shot('inventory-search')
 await command(a,'Осмотреть · Перевязочная тележка · Полка')
 await a.wait(()=>a.inventory.roots.some(r=>r.object===trolley.id&&r.opened),'полка')
 await b.page.keyboard.press('x')
 const tray=()=>a.inventory.roots.find(r=>r.object===trolley.id&&r.opened)
 const item=tray().contents[0]
 await b.wait(()=>b.inventory.items.some(v=>v.id===item),'одна полка')
 await Promise.all([a,b].map(v=>pick(v,{id:item})))
 await b.shot('inventory-section-large')
 const before=a.receipts.length
 await Promise.all([a,b].map(v=>click(v,/^Забрать$/)))
 await a.wait(()=>a.receipts.length>before&&b.receipts.length>0,'конкуренция')
 assert.deepEqual([a,b].map(v=>v.receipts.at(-1).code).sort(),['OK','STALE_CONTAINER'])
 await a.wait(()=>a.inventory.rev>=a.receipts.at(-1).state&&!a.inventory.work,'финальная выдача')
 const original=read()
 assert.equal(Object.values(original.store.items).filter(v=>v.id===item).length,1)
 await a.shot('inventory-taken')
 await checked(a);await checked(b)
 await key.press('Escape')
 assert.ok(!await menu.isVisible())
 await Promise.all([a.page.goto('about:blank'),b.page.goto('about:blank')])
 await restart()
 await a.page.goto('http://127.0.0.1:5244/?profile=1&player=inventory-a')
 await a.page.locator('#enter').waitFor()
 await a.enter()
 await bag(a)
 await a.page.locator('#kit button[data-rail="0"]').click()
 await a.page.locator('#kitSearch').fill('Фляга')
 await a.page.locator('#kitList .line').filter({hasText:'Фляга'}).waitFor()
 assert.equal(a.inventory.items.find(v=>v.id===cup.id).fluid.ml,300)
 const t=a.me
 await a.page.setViewportSize({width:1920,height:1080});await a.shot('inventory-filter-hd')
 await checked(a)
 await a.page.setViewportSize({width:1366,height:768});await a.shot('inventory-filter')
 await checked(a)
 console.log('Два профиля • 300 + 200 мл, деление, слияние, вложенная фляга, рюкзак на земле, очередь, обыск, один результат и рестарт',t.carry.massG,'г')
})
