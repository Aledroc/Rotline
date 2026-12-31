import test from 'node:test'
import assert from 'node:assert/strict'
import {TapHold,choiceKey,chooseAt,emptySelection,exactChoice,reconcileSelection,selectedIndex,samePrimary,type Choice,type PrimaryTicket} from '../interiors/context.ts'

test('E context · captured tap/hold, stable row identity, revision and disabled-state invalidation',()=>{
 const task:Choice={subject:'locker-a',op:'take',rev:1,label:'Обыскать',object:'Шкаф',seconds:1.2,noise:2,hands:1}
 const other:Choice={...task,subject:'locker-b'}
 const intent={subject:task.subject,op:task.op,rev:task.rev}
 const ticket:PrimaryTicket={context:choiceKey(task),label:task.label,intent}
 const callbacks=new Map<number,()=>void>();let serial=0,opened=0
 const hold=new TapHold<PrimaryTicket|undefined>({
  schedule:fn=>{callbacks.set(++serial,fn);return serial},
  cancel:id=>callbacks.delete(id as number)
 })
 hold.begin(ticket,()=>opened++)
 const oldTimer=callbacks.get(serial)!
 assert.equal(hold.release()!.value,ticket)
 oldTimer() // even a queued canceled timer cannot open the menu
 assert.equal(opened,0)
 hold.begin(ticket,()=>opened++)
 callbacks.get(serial)!()
 assert.equal(opened,1);assert.equal(hold.release(),undefined)
 hold.begin(ticket,()=>opened++);const canceled=callbacks.get(serial)!
 hold.cancel();canceled()
 assert.equal(opened,1);assert.equal(hold.release(),undefined)
 hold.begin(undefined,()=>opened++)
 assert.deepEqual(hold.release(),{value:undefined})
 let select=reconcileSelection(emptySelection(),[other,task],{intent,key:choiceKey(task)})
 assert.equal(selectedIndex(select,[other,task]),1)
 select=reconcileSelection(select,[task,other])
 assert.equal(selectedIndex(select,[task,other]),0)
 assert.equal(exactChoice([task,other],select.key),task)
 // Same title elsewhere is NOT the same action. Co-op revision/availability
 // changes require fresh arrows/mouse; Enter cannot silently pick neighbor.
 const changed={...task,rev:2}
 select=reconcileSelection(select,[other,changed])
 assert.equal(select.stale,true);assert.equal(selectedIndex(select,[other,changed]),-1)
 assert.equal(exactChoice([other,changed],select.key),undefined)
 select=reconcileSelection(select,[task,other]) // even if the old row returns
 assert.equal(select.stale,true);assert.equal(select.key,undefined)
 select=chooseAt([other,changed],1)
 assert.equal(exactChoice([other,changed],select.key),changed)
 const blocked={...changed,reason:'Проход занят'}
 select=reconcileSelection(select,[blocked,other])
 assert.equal(select.stale,true)
 assert.equal(exactChoice([blocked,other],choiceKey(blocked)),undefined)
 // A held gesture whose original preferred revision vanished before the
 // menu opened must not choose an unrelated new item.
 const late=reconcileSelection(emptySelection(),[other,changed],{intent,key:choiceKey(task)})
 assert.equal(late.stale,true);assert.equal(late.key,undefined)
 assert.equal(samePrimary(ticket,{...ticket}),true)
 assert.equal(samePrimary(ticket,{...ticket,context:choiceKey(other)}),false)
 assert.equal(samePrimary(ticket,{...ticket,reason:'Сломано'}),false)
})
