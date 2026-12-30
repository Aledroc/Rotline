import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {baseProfile} from '../characters/creation.ts'
import {initialize} from '../inventory/state.ts'
import {grant,owned} from '../inventory/actors.ts'
import {collapse,expire} from '../survival/lifecycle.ts'
import {wound} from '../survival/trauma.ts'
import {playtest} from './playtest.mjs'

const world=district('training',buildScene('training'))
world.mobs=[]
const one=randomUUID(),two=randomUUID(),three=randomUUID()
for(const [i,id] of [one,two,three].entries()){
 const profile=baseProfile(i===1?'medic':'mechanic',i)
 const p=world.players[id]=spawnHero(world,profile.role,0,profile)
 p.x+=i*.36
}
const s=initialize(world,'care')
const kit=grant(world,two,'clinic_07')
const oldItems=owned(s,one).map(v=>v.id)
wound(world,one,1,21,'deep')
collapse(world,one)
wound(world,two,3,7,'cut')
expire(world,three)
async function check(page){
 const bounds=await page.locator('#health[open]').evaluate(el=>[el,el.querySelector('main'),...el.querySelectorAll('main>div,.bar,header,nav')]
  .map(node=>[node.id||node.tagName,node.clientWidth,node.scrollWidth,node.clientHeight]))
 assert.ok(bounds.every(([,w,s,h])=>w>120&&s<=w+2&&h>40),JSON.stringify(bounds))
}
const panel=async page=>{
 await page.keyboard.press('h')
 await page.locator('#health[open] #bodyZone').waitFor()
 await check(page)
}
await playtest({world,port:5249},async({open,read,restart})=>{
 const a=await open('down',one,{enter:false})
 const b=await open('medic',two,{enter:false,large:true})
 await a.page.locator('#survivalRules').click()
 assert.equal(await a.page.locator('#infectionMode').isDisabled(),true)
 await a.shot('health-rules')
 await a.page.locator('#acceptRules').click()
 await a.shot('health-start')
 await a.enter()
 await b.enter()
 const hero=a.page,medic=b.page
 await a.shot('fallen')
 await panel(hero)
 await hero.locator('[data-op=signal]').click()
 await b.wait(p=>p.mark?.label.includes('Нужна помощь'),'сигнал')
 await a.shot('health-sos')
 await panel(medic)
 assert.equal(await medic.locator('#bodyArt g').count(),12)
 await medic.locator('#autoResist').click()
 assert.equal(await medic.locator('#autoResist').getAttribute('aria-pressed'),'true')
 assert.equal(await medic.evaluate(()=>localStorage.getItem('autoResist')),'true')
 await check(medic)
 await b.shot('health-large')
 await medic.locator('[data-patient="'+one+'"]').click()
 await medic.locator('[data-op=help]').click()
 await b.wait(p=>p.vital.job,'стабилизация')
 await b.shot('health-rescue')
 await a.wait(p=>p.hp===20,'возвращение после помощи',12000)
 assert.equal(a.me.body[1].bandaged,true)
 assert.equal(read().store.items[kit.id],undefined)
 assert.deepEqual(owned(read().store,one).map(v=>v.id),oldItems)
 await b.wait(p=>!p.vital.job,'окончание работы')
 await medic.locator('[data-patient="'+two+'"]').click()
 await medic.locator('[data-op=treat]').filter({hasText:'Бинт'}).first().click()
 await b.wait(p=>p.body[3].bandaged,'повязка на руке')
 await check(medic)
 await hero.locator('#bodyArt g[data-zone="1"]').click()
 await hero.locator('#localCare h3',{hasText:'Торс'}).waitFor()
 await hero.keyboard.press('x')
 await hero.locator('#localCare h3',{hasText:'Левое предплечье'}).waitFor()
 await hero.keyboard.press('q')
 await hero.locator('#localCare h3',{hasText:'Торс'}).waitFor()
 await hero.locator('#gore').click()
 assert.equal(await hero.locator('#gore').getAttribute('aria-pressed'),'true')
 await a.shot('health-bandaged')
 await hero.keyboard.press('Escape')
 await hero.locator('#health').waitFor({state:'hidden'})
 const c=await open('heir',three)
 const heir=c.page
 await heir.locator('#nextLife').waitFor()
 await c.shot('health-journal')
 await heir.locator('#nextLife').click()
 await heir.locator('#hero-name').fill('Лев Антонов')
 await heir.locator('#hero-call').fill('Ветер')
 await heir.locator('#saveBuild').click()
 await c.wait(p=>p.vital.life===2,'новый герой')
 assert.equal(c.me.profile.call,'Ветер')
 assert.equal(c.me.hp,100)
 await heir.locator('#health').waitFor({state:'hidden'})
 await Promise.all([hero.goto('about:blank'),medic.goto('about:blank'),heir.goto('about:blank')])
 await restart()
 await heir.goto('http://127.0.0.1:5249/?profile=1&player=heir')
 await c.enter()
 assert.equal(c.me.profile.call,'Ветер')
 assert.equal(c.world.players[one].hp,20)
 assert.equal(c.world.players[two].body[3].bandaged,true)
 await panel(heir)
 assert.ok(await heir.locator('#memories .entry').count())
 await heir.setViewportSize({width:1920,height:1080})
 await check(heir)
 await c.shot('health-1080')
 console.log('SOS, стабилизация, повязка, 12 зон, смена героя и перезапуск · 1280 × 720, 1920 × 1080, 100 / 160%')
})
await playtest({port:5249},async({open,restart})=>{
 const a=await open('new',undefined,{enter:false})
 const page=a.page
 await page.locator('#survivalRules').click()
 assert.equal(await page.locator('#infectionMode').isDisabled(),false)
 await page.locator('#infectionMode').selectOption('strict')
 await page.locator('#worldMode').selectOption('silence')
 assert.match(await page.locator('#infectionHint').textContent(),/24–48/)
 await page.locator('#acceptRules').click()
 await a.enter()
 assert.deepEqual(a.world.rules,{mode:'silence',spread:'strict'})
 await page.goto('about:blank')
 await restart()
 await page.goto('http://127.0.0.1:5249/?profile=1&player=new')
 await page.locator('#survivalRules').click()
 assert.equal(await page.locator('#infectionMode').isDisabled(),true)
 assert.equal(await page.locator('#infectionMode').inputValue(),'strict')
 console.log('Выбор строгого режима до создания · повторный вход только по правилам сохранения')
})
