import assert from 'node:assert/strict'
import {vector} from './draw-items.mjs'
import {sheet} from './item-sheets.mjs'
import {readFileSync} from 'node:fs'
import {catalog} from '../inventory/catalog.ts'

const meta=JSON.parse(readFileSync('assets/svg/items.json'))
assert.deepEqual(Object.keys(meta.sprites),[...catalog.keys()])
for(const pose of ['icon','floor']){
 for(const d of catalog.values())assert.equal(readFileSync(meta.sprites[d.id][pose],'utf8'),vector(d,pose)+'\n',d.id)
 await sheet(pose,true)
}
