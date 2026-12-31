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
assert.ok(stairs&&tray)
const ids=[randomUUID(),randomUUID(),randomUUID()]
world.mobs=[]
for(const [i,id] of ids.entries()){
 const actor=world.players[id]=spawnHero(world,i===1?'medic':'mechanic',i)
 Object.assign(actor,i===2?stairs.stand:tray.stand)
}
await playtest({world,port:5257},async({open,read,restart})=>{
 const a=await open('context-a',ids[0]),b=await open('context-b',ids[1])
 // Mouse/touch-equivalent button opens exactly the same actions without a hold.
 await a.page.locator('#use .context-more').click()
 const old=a.page.locator('#actions button').filter({hasText:'Обыскать · Лотки'})
 await old.waitFor();await old.hover()
 assert.ok((await old.getAttribute('class')).includes('active'))
 await a.shot('context-menu-selection')
 const right=await b.hold()
 await right.filter({hasText:'Обыскать · Лотки'}).click()
 await b.wait(p=>p.job?.op==='take','начало обыска')
 await b.page.locator('#use .context-message').filter({hasText:'Обыск'}).waitFor()
 await b.shot('context-progress')
 await a.wait((_,w)=>w.geo.changes[tray.id]?.empty,'сосед обыскал лотки')
 await a.page.locator('#actions .context-feedback').filter({hasText:'Объект изменился'}).waitFor()
 assert.equal(await a.page.locator('#actions button.active').count(),0)
 const revision=a.world.geo.changes[tray.id].rev,before=a.world.t
 assert.equal(revision,1)
 await a.page.keyboard.press('Enter')
 await a.wait((p,w)=>!p.job&&w.t>=before+5,'нажатие Enter не меняет потерянную цель')
 assert.equal(a.world.geo.changes[tray.id].rev,revision)
 await a.shot('context-stale-selection')
 // Explicit keyboard navigation restores focus, rather than silently using
 // the action which inherited the old row number.
 await a.page.keyboard.press('ArrowDown')
 assert.equal(await a.page.locator('#actions button.active').count(),1)
 assert.equal(await a.page.locator('#actions button.active').evaluate(el=>el===document.activeElement),true)
 await a.page.setViewportSize({width:960,height:600})
 const box=await a.page.locator('#actions').boundingBox()
 assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=961&&box.y+box.height<=601)
 await a.shot('context-menu-960x600')
 await a.page.keyboard.press('Escape')
 assert.ok(!await a.page.locator('#actions').isVisible())
 // Cancel an E gesture before the hold threshold; release must not perform
 // any nearby action and no ghost menu may appear.
 const start=a.world.t
 await a.page.keyboard.down('e')
 await a.page.keyboard.press('Escape')
 await a.page.keyboard.up('e')
 await a.wait((p,w)=>!p.job&&w.t>=start+9,'отмена ожидания E')
 assert.ok(!await a.page.locator('#actions').isVisible())
 assert.equal(a.world.geo.changes[tray.id].rev,revision)
 // Actual timed action can be started by button, shows a phase, and an
 // accessible cancellation button performs the existing server cancel.
 const c=await open('context-stairs',ids[2])
 await c.page.locator('#use .context-primary').filter({hasText:'Подняться'}).click()
 await c.wait(p=>p.job?.op==='up','подъём кнопкой')
 await c.page.locator('#use .context-message').filter({hasText:'Подъём на этаж'}).waitFor()
 await c.shot('context-stair-progress')
 await c.page.locator('#use .context-stop').click()
 await c.wait(p=>!p.job&&p.notice?.text.includes('прервано'),'отмена подъёма кнопкой')
 assert.equal(c.me.level,0)
 await c.page.keyboard.press('e')
 await c.wait(p=>p.level===1,'повтор E')
 const deadline=Date.now()+10000
 while((read().players[ids[2]]?.level!==1||read().geo.changes[tray.id]?.rev!==1)&&Date.now()<deadline)
  await c.page.waitForTimeout(100)
 assert.equal(read().players[ids[2]].level,1)
 assert.equal(read().geo.changes[tray.id].rev,1)
 await restart()
 // The dev server reconnect can reload the page; open a fresh document on the new server deliberately.
 await c.page.reload()
 await c.page.locator('#enter').waitFor()
 await c.enter()
 assert.equal(c.me.level,1)
 assert.equal(c.world.geo.changes[tray.id].rev,1)
 assert.ok(!await c.page.locator('#actions').isVisible())
 await c.page.locator('#use .context-primary').filter({hasText:'Спуститься'}).waitFor()
 await c.shot('context-restart')
 console.log('Context E: button/hold, co-op revision invalidation, focus, pending cancel, timed action/cancel, restart')
})
