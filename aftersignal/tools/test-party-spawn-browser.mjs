import assert from 'node:assert/strict'
import {randomBytes,randomUUID} from 'node:crypto'
import {partyDangerFixture} from '../tests/party-spawn-fixture.ts'
import {partyFallbackRadius,partyThreatRadius} from '../network/party-spawn.ts'
import {proofDigest} from '../network/profile-auth.ts'
import {proofKey} from '../network/profile-proof.ts'
import {spawnHero,clear} from '../sim.ts'
import {initialize} from '../inventory/state.ts'
import {distance} from '../worldgen/spatial.ts'
import {playtest} from './playtest.mjs'
const ids=[randomUUID(),randomUUID(),randomUUID()],secrets=[randomBytes(32).toString('hex'),randomBytes(32).toString('hex')],{world,host:initial,infected}=partyDangerFixture(ids[0]);initial.online=false
 const old=spawnHero(world,'mechanic',2);Object.assign(old,{x:932,y:906,level:0,online:false});assert.ok(clear(world,old));world.players[ids[2]]=old;world.profileProofs={[ids[0]]:proofDigest(secrets[0]),[ids[2]]:proofDigest(secrets[1])};initialize(world)
 const prior={x:old.x,y:old.y,level:old.level};const local=(i,secret)=>async page=>page.addInitScript(({key,secret})=>localStorage.setItem(key,secret),{key:proofKey(ids[i]),secret})
 await playtest({world,port:5313,production:true},async({open,read})=>{
  const host=await open('danger-host',ids[0],{enter:false,beforeGoto:local(0,secrets[0])}),guest=await open('danger-guest',ids[1],{enter:false}),saved=await open('danger-saved',ids[2],{enter:false,beforeGoto:local(2,secrets[1])});const p=host.page,g=guest.page,h=saved.page
  await p.locator('#partyEntry').click();await p.locator('#partyCreate').click();await p.locator('#partyActive').waitFor();let code=await p.locator('#partyCode').inputValue();await p.locator('#partyClose').click()
  const accept=async(page,code)=>{await page.bringToFront();await page.locator('#partyEntry').click();await page.locator('#partyInput').fill(code);await page.locator('#partyJoin').click();await page.locator('#partyPreview').waitFor();await page.locator('#partyConfirm').click();await page.locator('#partyActive').waitFor();await page.locator('#partyClose').click()}
  await accept(g,code);assert.equal(read().players[ids[1]],undefined);await p.bringToFront();await host.enter();await host.wait((m,w)=>w.mobs.some(z=>z.hp>0&&(z.level??0)===m.level&&distance(z,m)<partyThreatRadius),'real infected threat around online friend')
  const dangerBefore=Math.min(...host.world.mobs.filter(z=>z.hp>0&&(z.level??0)===host.me.level).map(z=>distance(z,host.me)));await g.bringToFront();await guest.enter();await guest.wait(m=>m.notice?.text?.includes('Безопасная резервная точка'),'new actor receives actual server reserve warning');const actual=guest.me,anchor=guest.world.players[ids[0]],distanceToFriend=distance(actual,anchor),dangerAtSpawn=Math.min(...guest.world.mobs.filter(z=>z.hp>0&&(z.level??0)===actual.level).map(z=>distance(z,actual)));assert.ok(distanceToFriend>5&&distanceToFriend<=partyFallbackRadius);assert.ok(dangerAtSpawn>partyThreatRadius,'actual first received safe pose');assert.equal(actual.level,anchor.level);assert.match(actual.notice.text,/радиусе 20 м/);await g.locator('#taskInfo').filter({hasText:'Безопасная резервная точка'}).waitFor();await guest.shot('actual-party-safe-reserve')
  await p.bringToFront();await p.locator('#fieldNav button').last().click();await p.locator('#partyWindow').waitFor();await p.locator('#partyInviteTime').filter({hasText:'Код использован'}).waitFor();assert.doesNotMatch(await p.locator('#partyNotice').textContent(),/готов/);await p.locator('#partyRenew').click();await p.waitForFunction(()=>document.querySelector('#partyCode').value.length===11);code=await p.locator('#partyCode').inputValue();await p.locator('#partyClose').click()
  await accept(h,code);await saved.enter();assert.deepEqual({x:saved.me.x,y:saved.me.y,level:saved.me.level},prior);assert.notEqual(saved.me.notice?.text?.includes('Безопасная резервная точка'),true);await saved.shot('actual-party-saved-no-teleport');assert.deepEqual({x:read().players[ids[2]].x,y:read().players[ids[2]].y,level:read().players[ids[2]].level},prior)
  console.log('ROTLINE_PARTY_SPAWN_BROWSER '+JSON.stringify({actualRegion:world.region,nativeProfiles:3,dangerBefore,distanceToFriend,dangerAtSpawn,actualWarning:true,staleFooterCleared:true,savedUnchanged:true,fixtureInfected:infected}))
 })
