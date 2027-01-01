import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const old=JSON.parse(readFileSync(process.argv[2],'utf8')),next=JSON.parse(readFileSync(process.argv[3],'utf8'))
assert.equal(old.length,3);assert.equal(next.length,3)
for(const [i,a] of old.entries()){
 const b=next[i];assert.equal(a.label,b.label);assert.equal(a.view,b.view);assert.equal(a.expect,b.expect)
 if(a.expect){assert.ok(b.orange>=a.orange+12&&b.orange>=a.orange*1.2,`actual earlier foreground body color restored ${a.label}: ${a.orange}→${b.orange}`);assert.ok(b.maskCount>=20&&b.maxScratch<=1280*720)}
 else {assert.equal(b.maskCount,0);assert.ok(Math.abs(a.orange-b.orange)<=Math.max(14,a.orange*.25),`actual true behind must remain occluded ${a.orange}→${b.orange}`)}
 console.log('Actual same-runner old/new',a.label,'body pixels',a.orange,'→',b.orange,'draw p95',a.p95.toFixed(2),'→',b.p95.toFixed(2),'ms, masks',b.maskCount,'mask draw p95',b.maskP95.toFixed(2),'ms, scratch max',b.maxScratch,'pixels')
}
