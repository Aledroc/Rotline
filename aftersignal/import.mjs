import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const raw=readFileSync('../AfterSignal_Data.json','utf8')
const data=JSON.parse(raw)
const ids=new Set(data.items.map(i=>i.id))
assert.equal(ids.size,data.items.length)
assert.deepEqual(data.sites.map(s=>s.id),['laundry','van','garage','police','hospital'])
for(const s of data.sites){
 assert.ok(Number.isFinite(s.xM)&&Number.isFinite(s.yM))
 for(const g of s.guaranteed)assert.ok(ids.has(g.def)&&Number.isInteger(g.count)&&g.count>0)
}
writeFileSync('data.json',raw)
