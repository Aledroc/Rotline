import test from 'node:test'
import assert from 'node:assert/strict'
import {predictionBackoff,predictionBudget,predictionDeadline} from '../network/prediction-budget.ts'
test('Optional prediction is withheld under load and restored automatically, not a player or tick cap',()=>{
 assert.equal(predictionDeadline(100,105,0),100+predictionBudget.deadlineMs)
 assert.equal(predictionDeadline(100,124,0),undefined)
 const until=predictionBackoff(100,142,0)
 assert.equal(until,142+predictionBudget.backoffMs)
 assert.equal(predictionDeadline(200,201,until),undefined)
 assert.equal(predictionBackoff(200,203,until),until)
 assert.equal(predictionDeadline(until,until+1,until),until+predictionBudget.deadlineMs)
})
