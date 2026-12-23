import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evaluatePosture, trackHold } from '../src/lib/poseDetection.js'

const pose = coordinates => {
  const points=[]
  for (const [index,[x,y]] of Object.entries(coordinates)) points[index]={x,y,visibility:.95}
  return points
}
const chair={11:[.52,.32],13:[.59,.21],15:[.66,.08],23:[.40,.57],25:[.64,.64],27:[.58,.93]}
const mountain={11:[.4,.25],12:[.6,.25],23:[.43,.52],24:[.57,.52],25:[.43,.72],26:[.57,.72],27:[.43,.94],28:[.57,.94]}
const warrior={11:[.4,.28],12:[.6,.28],13:[.25,.28],14:[.75,.28],15:[.1,.28],16:[.9,.28],
  23:[.43,.55],24:[.57,.55],25:[.22,.57],26:[.72,.74],27:[.22,.94],28:[.87,.94]}

test('profile poses work with only one continuous visible side',()=>{
  assert.ok(evaluatePosture(pose(chair),'utkatasana').isReady)
  const right=pose(Object.fromEntries(Object.entries(chair).map(([i,pt])=>[Number(i)+1,pt])))
  assert.ok(evaluatePosture(right,'utkatasana').isReady)
  const cobra={11:[.72,.43],13:[.66,.61],15:[.73,.78],23:[.53,.71],25:[.32,.74],27:[.10,.78]}
  assert.ok(evaluatePosture(pose(cobra),'bhujangasana').isReady)
  delete right[16]
  assert.equal(evaluatePosture(right,'utkatasana').jointsInView,false)
})

test('front poses require visible landmarks on both sides',()=>{
  assert.ok(evaluatePosture(pose(mountain),'tadasana').isReady)
  const hidden=pose(mountain)
  hidden[28].presence=.12
  assert.equal(evaluatePosture(hidden,'tadasana').isReady,false)
  const tree={...mountain,13:[.32,.44],14:[.68,.44],15:[.48,.32],16:[.52,.32],26:[.79,.68],28:[.49,.70]}
  assert.ok(evaluatePosture(pose(tree),'vrikshasana').isReady)
  assert.equal(evaluatePosture(pose({...tree,16:[.9,.9]}),'vrikshasana').isReady,false)
  assert.ok(evaluatePosture(pose(warrior),'virabhadrasana').isReady)
  assert.equal(evaluatePosture(pose({...warrior,13:[.30,.47]}),'virabhadrasana').isReady,false)
})

test('settling, occlusion, stale frames and side changes earn no hold time',()=>{
  const ready={isReady:true,side:0}
  let hold
  for(let now=0;now<=700;now+=100) {
    hold=trackHold(hold,ready,now)
    assert.equal(hold.elapsed,0)
  }
  assert.equal(trackHold(hold,ready,800).elapsed,100)
  assert.equal(trackHold(hold,{...ready,side:1},800).elapsed,0)
  assert.equal(trackHold(hold,ready,1150).elapsed,0)
  assert.equal(trackHold(hold,ready,650).elapsed,0)
  hold=trackHold(hold,{isReady:false},800)
  assert.equal(hold.elapsed,0)
  assert.equal(trackHold(hold,ready,900).steady,false)
})
