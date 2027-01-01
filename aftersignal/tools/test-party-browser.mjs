import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {district} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
const world=district('training',buildScene('training'));world.mobs=[]
await playtest({world,port:5312,production:true,expectedHttpFailures:[{path:'/party',status:409},{path:'/party',status:404}]},async({open,read})=>{
 const host=await open('party-host',randomUUID(),{enter:false}),p=host.page
 await p.locator('#partyEntry').press('Enter');assert.equal(await p.evaluate(()=>document.activeElement.id),'partyCreate');await p.keyboard.press('Enter')
 await p.locator('#partyActive').waitFor();let code=await p.locator('#partyCode').inputValue();assert.match(code,/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);assert.match(await p.locator('#partyInviteTime').textContent(),/1[45]:\d\d/);await host.shot('actual-party-code-15m')
 await p.keyboard.press('Escape');await host.enter()
 const guest=await open('party-guest',randomUUID(),{enter:false}),g=guest.page;await g.setViewportSize({width:800,height:600});await g.locator('#partyEntry').click();await g.locator('#partyInput').fill(code);await g.keyboard.press('Enter');await g.locator('#partyPreview').waitFor();assert.ok(await g.locator('#partyActive').isHidden());assert.match(await g.locator('#partyAcceptTime').textContent(),/0:59|1:00|0:58/);assert.equal(await g.locator('#partyPreviewMembers .party-member').count(),1);await guest.shot('actual-party-confirm-60s-compact')
 // Actual cancel does not join. A different independent player can preview
 // the same still-unused code; while reserved it cannot be claimed twice.
 await g.locator('#partyCancel').click();await g.locator('#partyEmpty').waitFor();assert.equal(read().players[guest.id],undefined)
 await g.locator('#partyInput').fill(code);await g.locator('#partyJoin').click();await g.locator('#partyPreview').waitFor()
 const third=await open('party-third',randomUUID(),{enter:false}),h=third.page;await h.locator('#partyEntry').click();await h.locator('#partyInput').fill(code);await h.locator('#partyJoin').click();await h.locator('#partyNotice').filter({hasText:'Другой игрок подтверждает'}).waitFor();assert.ok(await h.locator('#partyPreview').isHidden());assert.ok(await h.locator('#partyActive').isHidden())
 await g.bringToFront();await g.locator('#partyConfirm').click();await g.locator('#partyActive').waitFor();assert.ok(await g.locator('#partyInviteBlock').isHidden());assert.equal(await g.locator('#partyMembers .party-member').count(),2);await guest.shot('actual-party-accepted-compact');await g.locator('#partyClose').click();await guest.enter();await guest.wait(m=>distance(m,host.me)<5.1,'actual new hero within five metres of real friend');const firstDistance=distance(guest.me,host.me)
 await h.bringToFront();await h.locator('#partyInput').fill(code);await h.locator('#partyJoin').click();await h.locator('#partyNotice').filter({hasText:'уже использовано'}).waitFor();assert.ok(await h.locator('#partyActive').isHidden());await third.shot('actual-party-used-code-denied')
 const openGroup=async(v)=>{await v.page.bringToFront();await v.page.locator('#fieldNav button').last().click();await v.page.locator('#partyWindow').waitFor()}
 await openGroup(host);await p.locator('#partyMembers .party-member[data-online=true]').nth(1).waitFor();await p.locator('#partyInviteTime').filter({hasText:'Код использован'}).waitFor();const previous=code;await p.locator('#partyRenew:enabled').click();await p.waitForFunction(()=>document.querySelector('#partyCode').value.length===11);code=await p.locator('#partyCode').inputValue();assert.notEqual(code,previous);await host.shot('actual-party-leader-renewal')
 await h.bringToFront();await h.locator('#partyInput').fill(code);await h.locator('#partyJoin').click();await h.locator('#partyPreview').waitFor();await h.locator('#partyConfirm').click();await h.locator('#partyActive').waitFor();await h.locator('#partyClose').click();await third.enter();await third.wait(m=>Math.min(distance(m,host.me),distance(m,guest.me))<5.1,'actual second friend admitted via new code');const secondDistance=distance(third.me,host.me);await p.locator('#partyMembers .party-member[data-online=true]').nth(2).waitFor();await host.shot('actual-party-three-online')
 await openGroup(guest);await g.locator('#partyLeave').click();await g.locator('#partyEmpty').waitFor();await p.locator('#partyMembers .party-member').nth(2).waitFor({state:'detached'});const before=guest.frames;await g.locator('#partyClose').click();await guest.wait(()=>guest.frames>before,'guest retained actual world after group leave')
 console.log('ROTLINE_PARTY_INVITE_BROWSER '+JSON.stringify({actualRegion:world.region,nativeProfiles:3,previewNotMembership:true,explicitConfirm:true,cancel:true,concurrentDenied:true,consumedDenied:true,renew:true,firstDistance,secondDistance,leaveRetained:true}))
})
