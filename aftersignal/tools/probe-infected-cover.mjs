import assert from 'node:assert/strict'
import {coverFixture,actualCoverage} from '../tests/infected-cover-fixture.ts'
import {detect} from '../infected/perception.ts'
const f=coverFixture(['p']),{w,cover,body}=f,p=w.players.p;assert.equal(actualCoverage(w,body,p),1);let tick=0
for(let i=1;i<=60;i++){w.t++;if(detect(w,body)==='p'){tick=i;break}}
assert.ok(tick>0,'exact former boolean shoulder fallback really detected at 18m');console.log('ROTLINE_REAL_OLD_COVER '+JSON.stringify({plan:f.plan.id,distance:Math.hypot(p.x-body.x,p.y-body.y),shoulderOnly:true,acquiredTick:tick}))
