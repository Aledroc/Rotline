import test from 'node:test'
import assert from 'node:assert/strict'
import {PeerMotion} from '../peer-motion.ts'
import {district,spawnHero} from '../sim.ts'
import {buildScene} from '../worldgen/loader.ts'

test('Напарник · буфер 100 мс, без экстраполяции и записи в состояние мира',()=>{
 const motion=new PeerMotion(),p=spawnHero(district('training',buildScene('training')),'medic',0)
 p.x=0
 motion.receive('a',p,1,100)
 p.x=.2
 motion.receive('a',p,2,150)
 assert.equal(motion.at('a',225)?.x,.1)
 assert.equal(p.x,.2)
 assert.ok(motion.moving(225))
 assert.equal(motion.at('a',450)?.x,.2)
 assert.ok(!motion.moving(450))
 p.x=4
 motion.receive('a',p,3,200)
 assert.equal(motion.at('a',201)?.x,4)
 p.level=1
 p.x=4.2
 motion.receive('a',p,4,250)
 assert.equal(motion.at('a',251)?.x,4.2)
 motion.retain(new Set())
 assert.equal(motion.at('a',300),undefined)
})
