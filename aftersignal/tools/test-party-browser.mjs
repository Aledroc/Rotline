import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
const world=district('training',buildScene('training'));world.mobs=[]
await playtest({world,port:5312,production:true},async({open})=>{
 const host=await open('party-host',randomUUID(),{enter:false}),p=host.page
 await p.locator('#partyEntry').press('Enter')
 assert.equal(await p.evaluate(()=>document.activeElement.id),'partyCreate')
 await p.keyboard.press('Enter')
 await p.locator('#partyActive').waitFor();const code=await p.locator('#partyCode').inputValue()
 assert.equal(await p.evaluate(()=>document.activeElement.id),'partyCode')
 assert.match(code,/^[A-Z2-9]{5}-[A-Z2-9]{5}$/)
 await host.shot('group-invite')
 await p.keyboard.press('Escape')
 assert.equal(await p.evaluate(()=>document.activeElement.id),'partyEntry')
 await host.enter()
 const guest=await open('party-guest',randomUUID(),{enter:false}),g=guest.page
 await g.setViewportSize({width:800,height:600});await g.keyboard.press('F2')
 await g.locator('#partyEntry').click();await g.locator('#partyInput').fill(code)
 await g.keyboard.press('Enter');await g.locator('#partyActive').waitFor()
 assert.equal(await g.evaluate(()=>document.activeElement.id),'partyCode')
 await guest.shot('group-compact')
 assert.equal(await g.locator('#partyCode').inputValue(),code)
 await g.locator('#partyClose').click();await guest.enter()
 await guest.wait(m=>distance(m,host.me)<5.1,'рядом с другом')
 const openGroup=async(v)=>{await v.page.locator('#fieldNav button').last().click();await v.page.locator('#partyWindow').waitFor()}
 await openGroup(host)
 await p.locator('#partyMembers .party-member[data-online=true]').nth(1).waitFor()
 await host.shot('group-live')
 await openGroup(guest);await g.locator('#partyLeave').click();await g.locator('#partyEmpty').waitFor()
 assert.equal(await g.evaluate(()=>document.activeElement.id),'partyCreate')
 await p.locator('#partyMembers .party-member').nth(1).waitFor({state:'detached'})
 const before=guest.frames
 await g.locator('#partyClose').click()
 await g.locator('#task').waitFor()
 await guest.wait(()=>guest.frames>before,'гость остаётся в мире')
 console.log('Real party UI: create before entry, code resolves in independent browser, new friend arrives within 5 m, roster online and explicit leave retains live world')
})
