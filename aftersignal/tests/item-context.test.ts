import {test} from 'node:test'
import assert from 'node:assert/strict'
import {itemContextFixture} from './item-context-fixture.ts'
import {itemContextToken,sameItemContext,itemUsePolicy,contextChoiceIdentity} from '../inventory/item-context.ts'
import {view} from '../inventory/access.ts'
import {rootOf,verify} from '../inventory/ledger.ts'
import {beginInventory,advanceInventory} from '../inventory/commands.ts'
test('right-click token and capability derive from actual projection; exact resource action and stale rejection',()=>{
 const {world:w,owner,partner,shared,dirty,clean}=itemContextFixture(['owner','partner']),s=w.store!
 const a=view(w,owner),b=view(w,partner),cleanToken=itemContextToken(a,clean.id)!,sharedToken=itemContextToken(a,shared.id)!
 assert.ok(cleanToken&&sharedToken)
 assert.equal(itemContextToken(b,clean.id),undefined)
 assert.equal(itemUsePolicy(dirty,rootOf(s,dirty),a).reason,'Техническая вода · нужна очистка')
 assert.equal(itemUsePolicy(clean,rootOf(s,clean),a).configure,false)
 assert.equal(itemUsePolicy(clean,rootOf(s,clean),a).reason,undefined)
 assert.equal(s.items[clean.id].fluid?.ml,500)
 const c={v:1 as const,type:'UseItem' as const,commandId:'popup-drink',inputSeq:1,from:{id:cleanToken.parent,rev:cleanToken.parentRev},itemId:cleanToken.id,itemRev:cleanToken.rev}
 beginInventory(w,owner,c);w.t=w.players[owner].packing!.until
 assert.equal(advanceInventory(w,owner,false)?.code,'OK');assert.equal(s.items[clean.id].fluid?.ml,400)
 assert.equal(s.items[dirty.id].fluid?.ml,500)
 assert.equal(sameItemContext(cleanToken,itemContextToken(view(w,owner),clean.id)),false)
 const t=itemContextToken(view(w,partner),shared.id)!
 beginInventory(w,partner,{v:1,type:'Retrieve',commandId:'take-one',inputSeq:1,from:{id:t.parent,rev:t.parentRev},itemId:t.id,itemRev:t.rev,count:1})
 w.t=w.players[partner].packing!.until;assert.equal(advanceInventory(w,partner,false)?.code,'OK')
 assert.equal(rootOf(s,shared).owner,partner);assert.equal(sameItemContext(sharedToken,itemContextToken(view(w,owner),shared.id)),false)
 const stale=beginInventory(w,owner,{v:1,type:'Retrieve',commandId:'stale',inputSeq:2,from:{id:sharedToken.parent,rev:sharedToken.parentRev},itemId:shared.id,itemRev:sharedToken.rev,count:1})
 assert.ok(stale&&stale.code!=='OK')
 assert.notEqual(contextChoiceIdentity({id:'move',label:'Перенести',configure:true}),contextChoiceIdentity({id:'move',label:'Перенести',configure:true,reason:'Недоступно'}))
 assert.ok(verify(s))
})
