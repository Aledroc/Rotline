import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {playtest} from './playtest.mjs'
import {buildScene} from '../worldgen/loader.ts'
import {district,spawnHero} from '../sim.ts'
import {floorOf} from '../interiors/layout.ts'
import {TRAINING} from '../worldgen/catalog.ts'

const scene=buildScene(TRAINING),world=district(TRAINING,scene)
const ground=floorOf(scene,scene.plans.get(world.sites[4].plan))
const stairs=ground.fixtures.find(v=>v.link)
const tray=ground.fixtures.find(v=>v.kind==='tray')
const ids=[randomUUID(),randomUUID(),randomUUID()]
world.mobs=[]
for(const [i,id] of ids.entries()){
 const actor=world.players[id]=spawnHero(world,i===1?'medic':'mechanic',i)
 Object.assign(actor,i===0?stairs.stand:tray.stand)
}
await playtest({world,port:5243},async({open,read})=>{
 const a=await open('floor',ids[0],{large:true})
 const key=a.page.keyboard
 await a.page.locator('#use').filter({hasText:'Подняться'}).waitFor()
 await key.down('Alt')
 await a.shot('clinic-standing')
 await key.up('Alt')
 const acts=await a.hold()
 await acts.filter({hasText:'Подняться'}).waitFor()
 await a.shot('clinic-actions')
 await key.press('Enter')
 await a.wait(p=>p.job?.op==='up','начало подъёма')
 await a.shot('clinic-progress')
 await key.press('Escape')
 await a.wait(p=>!p.job&&p.notice?.text.includes('прервано'),'прерывание')
 assert.equal(a.me.level,0)
 await key.press('e')
 await a.wait(p=>p.level===1,'второй этаж')
 await a.page.locator('#task .place').filter({hasText:'Этаж 2'}).waitFor()
 await key.press('m')
 await a.shot('clinic-district')
 await key.press('Tab')
 await a.shot('clinic-map')
 await key.press('m')
 for(let i=0;i<4;i++){await key.press('x');await a.page.waitForTimeout(120);await a.shot('clinic-angle-'+i)}
 const b=await open('stock-a',ids[1]),d=await open('stock-b',ids[2])
 await b.wait((_,w)=>w.players[ids[0]].level===1&&w.players[ids[2]].online,'три героя')
 const [left,right]=await Promise.all([b.hold(),d.hold()])
 await b.shot('clinic-choice')
 await Promise.all([left,right].map(v=>v.filter({hasText:'Обыскать · Лотки'}).click()))
 await Promise.all([b,d].map(v=>v.wait((p,w)=>!p.job&&w.geo.changes[tray.id]?.empty,'общая ёмкость')))
 assert.equal(b.world.geo.changes[tray.id].rev,1)
 assert.equal(d.world.geo.changes[tray.id].rev,1)
 const winners=[b,d].filter(v=>v.me.notice?.text.match(/(Взято|Пусто)/))
 assert.equal(winners.length,1)
 const loser=b===winners[0]?d:b
 assert.ok(loser.me.notice?.text.includes('изменился')||loser.conflicts.includes('room'))
 await a.page.reload()
 await a.enter()
 assert.equal(a.me.level,1)
 await a.page.locator('#use').filter({hasText:'Спуститься'}).waitFor()
 await key.press('e')
 await a.wait(p=>p.level===0,'спуск на первый этаж')
 const landed=a.world.t
 await a.wait((_,w)=>w.t>=landed+4,'запись спуска')
 const fresh=await open('first')
 assert.equal(fresh.world.region,TRAINING)
 await fresh.page.locator('#clock').filter({hasText:'Игроков: 4'}).waitFor()
 const door=fresh.world.sites[0].door
 assert.ok(fresh.me.y-door.y>1.4)
 assert.ok(!await fresh.page.locator('#use').isVisible())
 const walk=fresh.page.keyboard
 await walk.down('c');await walk.down('a');await walk.down('s')
 await fresh.wait(p=>p.y-door.y<1.17,'четвёртый участник дошёл до двери')
 await walk.up('s');await walk.up('a');await walk.up('c')
 await fresh.page.locator('#use').filter({hasText:'Открыть дверь'}).waitFor()
 assert.equal(fresh.me.level,0)
 await fresh.shot('clinic-intro')
 await fresh.page.keyboard.press('e')
 await a.wait((p,w)=>w.sites[0].open,'четвёртый участник открыл прачечную')
 const restored=read()
 assert.equal(restored.geo.changes[tray.id].rev,1)
 assert.equal(restored.players[ids[0]].level,0)
 console.log('Больница • действие с отменой и повтором, этажи 1 → 2 → вход → 1, две карты, 4 ракурса, одно получение лотков, четвёртый профиль в прачечной')
})
