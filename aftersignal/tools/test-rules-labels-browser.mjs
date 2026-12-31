import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'
const scene=buildScene('training'),world=district('training',scene),id=randomUUID();world.players[id]=spawnHero(world,'mechanic');world.mobs=[]
await playtest({world,port:5306,production:true},async({open})=>{
 const v=await open('rules-labels',id,{enter:false}),p=v.page
 await p.locator('#enter').waitFor();await p.locator('#survivalRules').click();await p.locator('#rulesWindow[open]').waitFor()
 const options=async id=>p.locator(id+' option').evaluateAll(nodes=>nodes.map(el=>[el.value,el.textContent]))
 assert.deepEqual(await options('#worldMode'),[['first','Помощь соседей (обучение)'],['common','Обычное спасение'],['silence','Одна стабилизация']])
 assert.deepEqual(await options('#infectionMode'),[['normal','Вероятностное заражение'],['strict','Заражение от каждого укуса'],['none','Без заражения']])
 assert.match(await p.locator('#rulesWindow').textContent(),/Правила спасения после падения/)
 assert.match(await p.locator('#modeHint').textContent(),/Учебный режим/)
 await v.shot('clear-world-rules')
 await p.locator('#closeRules').click();await p.locator('#rulesWindow').waitFor({state:'hidden'})
 await v.enter();assert.equal(v.world.rules.mode,'first');assert.equal(v.world.rules.spread,'normal')
 console.log('Actual setup rules: explanatory labels, existing saved IDs and unchanged game entry.')
})
