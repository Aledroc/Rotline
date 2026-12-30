import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {shotClear} from '../combat/raycast.ts'
import {grant} from '../inventory/actors.ts'
import {loadWeapon} from '../inventory/loadout.ts'
import {initialize} from '../inventory/state.ts'
import {clear,district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'
import {doorFixture} from '../tests/glass-fixture.ts'
import {playtest} from './playtest.mjs'

const scene=buildScene('training'),world=district('training',scene),id=randomUUID()
const f=doorFixture(world,scene),mid={x:(f.piece.a.x+f.piece.b.x)/2,y:(f.piece.a.y+f.piece.b.y)/2}
const p=world.players[id]=spawnHero(world,'mechanic')
Object.assign(p,{x:mid.x+(f.from.x-mid.x)*.4,y:mid.y+(f.from.y-mid.y)*.4,level:f.from.level})
const dx=mid.x-p.x,dy=mid.y-p.y,len=Math.hypot(dx,dy),yaw=Math.atan2(dy,dx)
p.weaponYaw=p.aimYaw=p.motion.yaw=yaw
const muzzle={x:p.x+dx/len*.85,y:p.y+dy/len*.85,level:p.level}
assert.ok(clear(world,p));assert.equal(shotClear(world,p,muzzle),false)
world.mobs=[];initialize(world,'browser-turning')
grant(world,id,'ranged_01');grant(world,id,'ammo_08');grant(world,id,'ammo_01',2)
assert.equal(loadWeapon(world,id),'')
await playtest({world,port:5281},async({open})=>{
 const view=await open('turning',id),page=view.page
 const x=640+42*(dx/len+dy/len),y=360+21*(dx/len-dy/len)
 await page.mouse.move(x,y);await page.mouse.down({button:'right'})
 await view.wait(p=>p.aiming&&Math.abs(Math.atan2(Math.sin(p.aimYaw-p.weaponYaw),Math.cos(p.aimYaw-p.weaponYaw)))<.03,'ствол у двери')
 await page.locator('#task').filter({hasText:'Ствол упёрся · выстрел заблокирован'}).waitFor()
 await view.shot('blocked-muzzle')
 const frame=view.frames
 await page.mouse.click(x,y)
 await view.wait(()=>view.frames>=frame+5,'после нажатия спуска')
 assert.equal(view.me.ammo,2)
 assert.ok(!view.world.events.some(e=>e.type==='shot'))
 await page.mouse.up({button:'right'})
 console.log('Дуло у закрытой двери показывает блокировку и не расходует патрон')
})
