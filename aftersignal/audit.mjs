import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const spec=readFileSync('../AfterSignal_Prompt.md','utf8')
const report=readFileSync('AUDIT.md','utf8')
const section=spec.split('# 23. План реализации и приёмки')[1].split('## Состав первой поставки')[0]
const headings=[...spec.matchAll(/^# (\d\d\. .+)$/gm)].map(m=>m[1].trim())
assert.equal(headings.length,24)
assert.deepEqual([...report.matchAll(/^\*\*(\d\d\. .+?)\*\*/gm)].map(m=>m[1]),headings)
const rows=s=>s.split(/\r?\n/).filter(l=>/^\| (?:[0-8]\. |[A-Z]+-\d\d )/.test(l))
const entries=rows(report)
assert.deepEqual(entries.map(row=>row.split('|').slice(1,4)),rows(section).map(row=>row.split('|').slice(1,4)))
const checks=entries.slice(9)
assert.equal(checks.length,36)
const counts=['✅','◐','○'].map(mark=>checks.filter(line=>line.split('|')[4].trim().startsWith(mark)).length)
assert.equal(counts.reduce((a,b)=>a+b),checks.length)
console.log('Сверены 24 главы, 9 этапов и 36 критериев. Пройдено, частично, открыто',counts)

const trace=readFileSync('docs/GDD_MATRIX.md','utf8').split(/\r?\n/)
const coverage=new Set(),ids=new Set()
const source=spec.split(/\r?\n/)
const states=['TODO','IN_PROGRESS','PARTIAL','IMPLEMENTED','VERIFIED','BLOCKED']
for(const line of trace.filter(l=>l.startsWith('| R')&&/^\| R\d/.test(l))){
 const [,id,span,batch,status,condition,module,proof]=line.split('|').map(s=>s.trim())
 const [first,end]=span.split('–').map(Number)
 assert.ok(!ids.has(id)&&batch&&condition&&module&&proof&&states.includes(status),line)
 assert.equal(id.slice(1,3),source.slice(0,first).findLast(l=>/^# \d\d\./.test(l))?.slice(2,4),id)
 assert.ok(first<=end&&end<=source.length,span)
 ids.add(id)
 for(let n=first;n<=end;n++)coverage.add(n)
}
for(let n=19;n<=source.length;n++)if(source[n-1].trim())assert.ok(coverage.has(n),'Нет трассировки строки GDD '+n)
const criteria=trace.filter(l=>/^\| [A-Z]+-\d\d /.test(l)).map(l=>l.split('|').map(s=>s.trim()))
assert.deepEqual(criteria.map(r=>r[1]),checks.map(l=>l.split('|')[1].trim()))
for(const [,key,ref,status,proof] of criteria){
 assert.ok(ids.has(ref)&&states.includes(status)&&proof,key)
 const mark=checks.find(l=>l.startsWith('| '+key+' ')).split('|')[4].trim()
 assert.equal(status==='VERIFIED',mark.startsWith('✅'),key+' расходится с AUDIT')
}
console.log('Группы требований с привязкой к исходным строкам GDD:',ids.size)

const amendment=readFileSync('docs/GDD_AMENDMENT_01.md','utf8')
const decisions=[...amendment.matchAll(/^### (\d\d)\s+/gm)].map(m=>'A'+m[1])
const revision=trace.filter(l=>/^\| A\d\d /.test(l)).map(l=>l.split('|').map(s=>s.trim()))
assert.deepEqual(revision.map(r=>r[1]),decisions)
for(const [,key,order,status,condition,proof] of revision){
 assert.ok(states.includes(status)&&order&&condition&&proof,key)
 if(key==='A11')assert.equal(order,'v11')
}
console.log('Поправка № 1, строки с проверками',revision.length)
