import test from 'node:test'
import assert from 'node:assert/strict'
import {declineKey,patientInterrupted,patientPose,needWarning} from '../survival/care-session.ts'

test('Patient snapshot: ordinary status loss does not interrupt, new event and exact pose/life do',()=>{
 const p={x:1,y:2,level:0,body:Array.from({length:12},()=>({episode:0})),vital:{life:1}}
 const j={patientPose:patientPose(p),victimLife:1,downAt:undefined}
 assert.equal(patientInterrupted(j,p),'')
 p.x+=.1;assert.equal(patientInterrupted(j,p),'')
 p.x+=.1;assert.match(patientInterrupted(j,p),/сдвинулся/)
 p.x=1;p.level=1;assert.match(patientInterrupted(j,p),/сдвинулся/)
 p.level=0;p.body[9].episode++
 assert.match(patientInterrupted(j,p),/новую травму/)
 p.body[9].episode--;p.vital.life++
 assert.match(patientInterrupted(j,p),/состояние/i)
 const request={life:1,victimLife:1,revision:0,start:60,op:'treat' as const,zone:2}
 const key=declineKey('p','q',request)
 assert.notEqual(key,declineKey('r','q',request))
 assert.notEqual(key,declineKey('p','q',{...request,revision:1}))
 assert.notEqual(key,declineKey('p','q',{...request,start:61}))
 assert.notEqual(key,declineKey('p','q',{...request,victimLife:2}))
})
test('Existing gameplay conditions: H indicator prioritizes one actionable need, no new health values',()=>{
 const p={water:100,food:100,alertness:100,energy:100,vital:{cold:0,wet:0}}
 assert.equal(needWarning(p),'')
 p.water=29;assert.equal(needWarning(p),'Жажда')
 p.food=0;assert.equal(needWarning(p),'Нет еды')
 p.water=0;assert.equal(needWarning(p),'Нет воды')
 p.water=100;p.food=100;p.vital.cold=86;assert.equal(needWarning(p),'Сильный холод')
 p.vital.cold=0;p.energy=19;assert.equal(needWarning(p),'Нет сил')
 p.energy=80;p.alertness=24;assert.equal(needWarning(p),'Недосып')
 p.alertness=65;p.vital.wet=61;assert.equal(needWarning(p),'Промокание')
})
