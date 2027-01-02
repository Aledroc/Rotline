import test from 'node:test'
import assert from 'node:assert/strict'
import {sanitationFixture} from './rest-sanitation-fixture.ts'
import {beginSleep,district,spawnHero,visible,canSleep} from '../sim.ts'
import {restSanitation,sampleSanitation,restSanitationHint} from '../survival/rest-sanitation.ts'
import {metabolism} from '../survival/conditions.ts'
import {worldFrame,commonState} from '../inventory/public.ts'
import {healthView,startAid,advanceAid} from '../survival/aid.ts'
import {attach,releaseDrag} from '../survival/lifecycle.ts'
import {move,rootOf,verify} from '../inventory/ledger.ts'
import {grant,ground,personal,refresh,rollDrops,stow,limit} from '../inventory/actors.ts'
import {hour,recoveryBoost} from '../characters/growth.ts'
import {restore} from '../persistence.ts'
import {buildScene} from '../worldgen/loader.ts'
import {readyActor} from '../inventory/state.ts'
import {deployBed} from '../inventory/bedding.ts'
import {bedAt,bedComfort} from '../inventory/bedding-shape.ts'
import {deployTent,tentPlacement} from '../inventory/tent.ts'
import {tentAt} from '../inventory/tent-shape.ts'
import {distance} from '../worldgen/spatial.ts'

test('Actual Vaduz same-room sanitation: real loose waste/body, no double penalty, physical removal, same private hint and exact recovery',()=>{
 const f=sanitationFixture(['owner','peer','dead']),{w,scene,body,root,contents,waste,source,nested,otherWaste,outside,sleepAt}=f,a=w.players.owner,b=w.players.peer,s=w.store!
 const rate=11*recoveryBoost(a)/hour
 function steps(n:number){const before=a.alertness;for(let i=0;i<n;i++){w.t++;metabolism(w,'owner',false,false)}return (a.alertness-before)/n}
 const check=(v:number,expected:number)=>assert.ok(Math.abs(v-expected)<1e-10,JSON.stringify({v,expected}))
 assert.ok(visible(w,a,outside,false)&&distance(a,outside)<4);assert.equal(sampleSanitation(w,a),'both');assert.equal(restSanitationHint(a),undefined);assert.ok(beginSleep(w,'owner'))
 assert.match(restSanitationHint(a)!,/тело и испорченная еда/);assert.match(JSON.parse(worldFrame(w,'owner')).insights.rest,/−25%/);assert.equal(JSON.parse(worldFrame(w,'peer')).insights.rest,undefined);assert.equal(JSON.stringify(commonState(w)).includes('Отдых −25%'),false)
 const both=steps(40);check(both,rate*.75)
 assert.equal(stow(s,'peer',waste,1,limit(b),false,b).code,'');refresh(w,'peer');rollDrops(w)
 assert.equal(sampleSanitation(w,a),'body');assert.equal(restSanitation(w,a),'both','cached until next actual one-second boundary')
 steps(20);assert.equal(restSanitation(w,a),'body');assert.match(restSanitationHint(a)!,/тело рядом/);const corpse=steps(40);check(corpse,rate*.75)
 // Existing timed H action, real corpse identity remains. Relocation uses
 // the validated actual adjacent room in this isolated focus; native group
 // subsequently drives the same physical move through the door with keys.
 const h=healthView(w,'peer'),drag=h.actions.find(v=>v.op==='drag'&&!v.reason);assert.ok(drag);assert.equal(startAid(w,'peer','peer',h.zone,drag.key),true);w.t=b.vital.job!.until;advanceAid(w,'peer',false);assert.equal(b.vital.drag,root.id)
 Object.assign(b,outside);attach(w,body,b);releaseDrag(w,b)
 assert.deepEqual(root.contents,contents);assert.equal(body.root,root.id);assert.equal(sampleSanitation(w,a),undefined);steps(20);assert.equal(restSanitationHint(a),undefined);const clean=steps(40);check(clean,rate)
 assert.equal(move(s,waste,ground(s,outside,'Вынесенная порция')).code,'');rollDrops(w);assert.equal(sampleSanitation(w,a),undefined)
 // Same edible solid back on the actual room floor; neither permanently
 // open adjacent door nor nested actual stock causes false penalties.
 assert.equal(move(s,waste,source).code,'');rollDrops(w);assert.equal(sampleSanitation(w,a),'waste');steps(20);assert.match(restSanitationHint(a)!,/испорченная еда на полу/);const food=steps(40);check(food,rate*.75)
 const saved=restore(structuredClone(w),w.region,scene);assert.equal(restSanitationHint(saved.players.owner),undefined);assert.equal(sampleSanitation(saved,saved.players.owner),'waste')
 assert.equal(move(s,waste,ground(s,outside,'Испорченные продукты вне комнаты')).code,'');rollDrops(w);steps(20);assert.equal(restSanitationHint(a),undefined);assert.equal(s.items[nested.id].parent,f.bag.id);assert.ok(s.items[otherWaste.id]);assert.ok(verify(s));assert.equal(sampleSanitation(w,{...a,wake:0}),undefined)
 a.wake=0;assert.equal(restSanitation(w,a),undefined);assert.equal(restSanitationHint(a),undefined)
 console.log('ROTLINE_ACTUAL_REST_SANITATION_FOCUS '+JSON.stringify({both,body:corpse,waste:food,clean,ratio:both/clean,adjacentVisible:true,actualIds:[body.root,waste.id,otherWaste.id,nested.id],sameRoot:true,private:true,cacheBound:20,exactRestore:true}))
})
test('Clean actual portable bedding and tent keep exact original recovery multipliers',()=>{
 const scene=buildScene('training'),w=district('training',scene);w.mobs=[];w.settlement.day={tempC:20,rain:0}
 const p=w.players.p=spawnHero(w,'mechanic');Object.assign(p,{x:900,y:908,level:0,alertness:40,energy:65});readyActor(w,'p')
 const base=grant(w,'p','camp_02');assert.equal(deployBed(w,'p',base),'');const bed=bedAt(w,p);assert.ok(bed);Object.assign(p,{x:bed.x,y:bed.y,level:0});assert.ok(canSleep(w,p))
 const rate=11*recoveryBoost(p)/hour
 const measured=()=>{const before=p.alertness;for(let n=0;n<40;n++){w.t++;metabolism(w,'p',false,false)}return (p.alertness-before)/40}
 assert.ok(beginSleep(w,'p'));assert.ok(Math.abs(measured()-rate*bedComfort(bed.bedding))<1e-10);assert.equal(restSanitationHint(p),undefined)
 p.wake=0;let spot=false;for(const x of [906,904,896,894,900]){Object.assign(p,{x,y:908,level:0});if(tentPlacement(w,'p')){spot=true;break}}assert.ok(spot);const tent=grant(w,'p','camp_01');assert.equal(deployTent(w,'p',tent),'');const q=rootOf(w.store!,tent).where!;Object.assign(p,q);assert.ok(tentAt(w,p)&&!bedAt(w,p)&&canSleep(w,p));assert.ok(beginSleep(w,'p'));assert.ok(Math.abs(measured()-rate*.75)<1e-10);assert.equal(restSanitationHint(p),undefined)
})
