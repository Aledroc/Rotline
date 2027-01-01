import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cityAutoIdleMs,cityAutoZoom,settledCity} from '../worldgen/city-auto.ts'
import type {CityView} from '../worldgen/city-tiles.ts'
import {previewRequests} from '../worldgen/preview-request.ts'
test('only the latest actual settled high-zoom city interaction selects a district',()=>{
 let now=0,id=0;const queue=new Map<number,{fn:()=>void,until:number}>(),result:CityView[]=[]
 const clock={set:(fn:()=>void,ms:number)=>{const key=++id;queue.set(key,{fn,until:now+ms});return key},clear:(key:number)=>{queue.delete(key)}}
 const tick=(ms:number)=>{now+=ms;for(const [k,q] of queue)if(q.until<=now){queue.delete(k);q.fn()}}
 const auto=settledCity(v=>result.push(v),cityAutoIdleMs,clock),base:CityView={point:[38.98,45.04],zoom:12},near={...base,zoom:cityAutoZoom}
 auto.change(base);tick(1000);assert.deepEqual(result,[]);assert.equal(queue.size,0)
 auto.change(near);tick(400);const next:CityView={point:[39.01,45.05],zoom:17};auto.change(next);tick(cityAutoIdleMs-1);assert.deepEqual(result,[]);tick(1);assert.deepEqual(result,[next]);tick(10000);assert.equal(result.length,1,'no timed repeat')
 auto.change(near);auto.cancel();tick(1000);assert.equal(result.length,1,'back/close cancels without automatic repeat')
 auto.change(near);auto.change(base);tick(1000);assert.equal(result.length,1,'zoom-out cancels prior selection')
 auto.change(near);near.point=[40,46];tick(cityAutoIdleMs);assert.deepEqual(result[1],{point:[38.98,45.04],zoom:16},'exact immutable settled view')
 const previews=previewRequests(10000),prior=previews.begin('old')!,live=previews.begin('new')!;assert.equal(prior.signal.aborted,true);assert.equal(previews.current(prior),false);assert.equal(previews.current(live),true);previews.cancel();assert.equal(live.signal.aborted,true)
 console.log('ROTLINE_CITY_AUTO '+JSON.stringify({threshold:cityAutoZoom,idleMs:cityAutoIdleMs,lowZoomNever:true,latestOnly:true,cancel:true,noRepeat:true,immutable:true,staleBrowserRequestAborted:true}))
})
