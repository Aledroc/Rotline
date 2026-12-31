import test from 'node:test'
import assert from 'node:assert/strict'
import {originOutfit} from '../infected/art.ts'
import type {Origin} from '../infected/origin.ts'
test('stable role look key preserves six distinct work/civilian outfits for live and corpse origins',()=>{
 const roles:Origin[]=['resident','shopper','visitor','medical','patient','technician','officer']
 assert.equal(new Set(roles.map(originOutfit)).size,roles.length)
 for(const origin of roles)assert.equal(originOutfit(JSON.parse(JSON.stringify({origin})).origin),originOutfit(origin))
 assert.equal(originOutfit(undefined),'civilian')
})
