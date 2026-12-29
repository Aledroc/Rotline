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
