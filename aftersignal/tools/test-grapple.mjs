import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district,spawnHero} from '../sim.ts'
import {beginGrasp} from '../infected/grapple.ts'
import {initialize} from '../inventory/state.ts'
import {buildScene} from '../worldgen/loader.ts'
import {playtest} from './playtest.mjs'

for(const automatic of [false,true]){
 const world=district('training',buildScene('training')),id=randomUUID()
 const p=world.players[id]=spawnHero(world,'mechanic')
 Object.assign(p,{x:930,y:910})
 const mob={x:929.25,y:910,hp:100,cool:0,form:'ordinary'}
 world.mobs=[mob]
 initialize(world)
 assert.ok(beginGrasp(world,mob,id))
 await playtest({world,port:5256},async({open,read})=>{
  const view=await open(automatic?'auto':'manual',id,{enter:false,large:true})
  if(automatic)await view.page.evaluate(()=>localStorage.setItem('autoResist','true'))
  await view.enter()
  await view.wait((p,w)=>w.mobs[0]?.grab?.locked===true,'захват')
  if(!automatic)await view.page.keyboard.down('Space')
  await view.wait((p,w)=>!w.mobs[0]?.grab,'освобождение')
  if(!automatic)await view.page.keyboard.up('Space')
  const saved=read()
  assert.equal(saved.players[id].vital.exposures.filter(e=>e.kind==='bite').length,0)
  assert.ok(saved.players[id].energy<100)
  await view.page.keyboard.press('h')
  await view.page.locator('#health[open]').waitFor()
  assert.equal(await view.page.locator('#autoResist').getAttribute('aria-pressed'),String(automatic))
  await view.shot(automatic?'grapple-auto':'grapple-manual')
  console.log(automatic?'Автоматическое сопротивление':'Удержание пробела', '· освобождение, энергия и настройка на панели')
 })
}
