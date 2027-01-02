import assert from 'node:assert/strict'
import {createCanvas,Path2D} from '@napi-rs/canvas'
import {paintRooms} from '../interiors/render.ts'
import {paintRooms as before} from '../interiors/render-baseline-table.ts'
import {tableFixture} from '../tests/table-tip-fixture.ts'
import {camera} from '../tests/exterior-foot-section-fixture.ts'
import {roomOptions,useRoom,exactIntentOf,workRoom} from '../interiors/actions.ts'
import {search} from '../inventory/access.ts'
globalThis.Path2D=Path2D;globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}};globalThis.document={createElement:()=>createCanvas(1280,720)}
const {w,plan,f,table,owner,s}=tableFixture(['owner','peer']),k=35,W=1280,H=720
function draw(api,q){const c=createCanvas(W,H).getContext('2d'),xy=camera(w.players[owner],k,q),queued=[];c.fillStyle='#41504a';c.fillRect(0,0,W,H);performance.clearMarks('rotline.tableTip');api(w,owner,plan,f,{c,xy,k,rad:30,queue:(p,paint)=>queued.push({y:xy(p.x,p.y)[1],paint}),box:()=>{},glow:()=>{},label:()=>{},profile:true},()=>{});queued.sort((a,b)=>a.y-b.y);for(const q of queued)q.paint();return {rgba:Buffer.from(c.getImageData(0,0,W,H).data),mark:performance.getEntriesByName('rotline.tableTip').find(e=>e.detail.fixture===table.id)?.detail}}
const exact=(a,b)=>assert.deepEqual(a.rgba,b.rgba)
const changed=(a,b)=>{let n=0;for(let i=0;i<a.rgba.length;i+=4)if(!a.rgba.subarray(i,i+4).equals(b.rgba.subarray(i,i+4)))n++;return n}
const four=[0,1,2,3],closed=()=>four.forEach(q=>{const old=draw(before,q),next=draw(paintRooms,q);exact(old,next);assert(next.mark&&!next.mark.tipped)})
closed();assert.equal(search(w,owner,{v:1,type:'Search',commandId:'surface',inputSeq:1,from:{id:table.id,rev:w.geo.changes[table.id]?.rev??0},option:'0'}),'')
closed();const finish=op=>{const o=roomOptions(w,owner).find(o=>o.subject===table.id&&o.op===op);assert(o&&!o.reason&&useRoom(w,owner,exactIntentOf(o)));w.t=w.players[owner].job.until;workRoom(w,owner,false)}
finish('table-overturn');assert(w.geo.changes[table.id].tableTipped);const ledger=JSON.stringify(s),views=four.map(q=>{const old=draw(before,q),next=draw(paintRooms,q),repeat=draw(paintRooms,q),n=changed(old,next);exact(next,repeat);assert(next.mark?.tipped&&n>70);return {q,shape:next.mark.shape,changed:n}});assert.equal(JSON.stringify(s),ledger)
finish('table-right');closed();console.log('ROTLINE_ACTUAL_TABLE_RASTER '+JSON.stringify({table:table.id,exactUpright:12,tipped:views}))
