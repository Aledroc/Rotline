import test from 'node:test'
import assert from 'node:assert/strict'
import {addRoot,children,issue,ledger,limits,mass,used,verify} from '../inventory/ledger.ts'
import {definition} from '../inventory/catalog.ts'
import {draw,profileOf,profiles,usableTable,type Profile} from '../inventory/profiles.ts'
import {fillCargo,type Cargo} from '../inventory/cargo.ts'
import {sectionState} from '../inventory/fixture-stock.ts'
import type {Fixture,Interior} from '../interiors/model.ts'

const role=(building:string,room:string,kind:string)=>{
 const f={program:{kind:building},zones:[{id:'room',kind:room}]} as Interior
 return profileOf(f,{kind,room:'room'} as Fixture)
}
test('Freight roles: actual shop use and finite role-specific material, no combat items',()=>{
 const examples=[
  ['convenience','counter','till','shop_counter'],
  ['pharmacy','dispensing','till','pharmacy_counter'],
  ['post_office','mail','till','dispatch_counter'],
  ['supermarket','loading','pallet','provisions_bulk'],
  ['warehouse','warehouse','pallet','warehouse_bulk'],
  ['hardware','parts','parts','hardware_bulk'],
  ['post_office','sorting','pack','postal_parcel'],
  ['garage','garage','pallet','garage_bulk'],
  ['abandoned','warehouse','pallet','neutral']
 ]
 for(const [building,room,kind,expected] of examples)assert.equal(role(building,room,kind),expected)
 for(const name of ['shop_counter','pharmacy_counter','dispatch_counter','provisions_bulk','warehouse_bulk','hardware_bulk','postal_parcel'] as Profile[]){
  assert.ok(usableTable(profiles[name]),name)
  let items=0
  for(let i=0;i<64;i++){
   const where={training:true,volume:180000,maxMass:150000,maxLength:1550}
   const a=draw('one',name+i,name,where)
   assert.deepEqual(a,draw('one',name+i,name,where))
   for(const thing of a)if(thing){
    items++
    assert.ok(!['ranged','ammo','melee'].includes(definition(thing.id).tag),thing.id)
    assert.ok(thing.count<=definition(thing.id).stack)
   }
  }
  assert.ok(items>0,name)
 }
})
test('Physical cargo: same independent roll despite allocation of unrelated objects; every stack, size and mass valid; section truth',()=>{
 const examples:[Cargo,string][]=[['food','home_05'],['hardware','carry_09'],['general','carry_10'],['post','carry_06'],['travel','carry_04']]
 for(const [mode,boxDefinition] of examples){
  let loaded=0
  for(let i=0;i<48;i++){
   const mk=(offset:number)=>{
    const s=ledger('freight-'+i),extra=addRoot(s,'extra','ground','Unrelated')
    for(let n=0;n<offset;n++)issue(s,extra,'paper_06')
    const root=addRoot(s,'sec/stock/0','furniture','Depot',{capacityMl:180000,maxLoadG:150000,lengthMm:1550,object:'stock'})
    const box=issue(s,root,boxDefinition)
    fillCargo(s,[root],'stock',mode,{})
    const parts=children(s,box)
    assert.equal(limits(s,root),'');assert.equal(limits(s,box),'')
    assert.ok(mass(s,root)<=root.maxLoadG&&used(s,root)<=root.capacityMl&&verify(s))
    for(const child of parts){
     assert.equal(child.parent,box.id);assert.equal(child.source,root.id)
     assert.ok(!child.contents.length&&child.count<=definition(child.definitionId).stack)
    }
    const before=JSON.stringify(s)
    if(parts.length)fillCargo(s,[root],'stock',mode,{})
    assert.equal(JSON.stringify(s),before)
    return parts.map(({definitionId,count})=>[definitionId,count])
   }
   const a=mk(0);assert.deepEqual(a,mk(5))
   if(a.length)loaded++
  }
  assert.ok(loaded>20,mode+' '+loaded)
 }
 const s=ledger('sections'),first=addRoot(s,'one','furniture','Top',{opened:true}),second=addRoot(s,'two','furniture','Drawer',{opened:false})
 assert.deepEqual(sectionState([first,second]),{empty:false,stockSection:1})
 second.opened=true
 assert.deepEqual(sectionState([first,second]),{empty:true,stockSection:0})
 issue(s,second,'paper_06')
 assert.deepEqual(sectionState([first,second]),{empty:false,stockSection:1})
 second.unavailable=true
 assert.deepEqual(sectionState([first,second]),{empty:true,stockSection:0})
})
