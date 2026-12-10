import assert from 'node:assert/strict';
import { calculateAngle, evaluatePosture } from '../src/lib/poseDetection.js';

const points = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.2, visibility: 1 }));
for (const [left, right, y] of [[11, 12, 0.2], [23, 24, 0.5], [25, 26, 0.7], [27, 28, 0.9]]) {
  points[left] = { x: 0.4, y, visibility: 1 };
  points[right] = { x: 0.6, y, visibility: 1 };
}
assert.equal(evaluatePosture(points, 'tadasana').isReady, true);
assert.equal(evaluatePosture(points, 'bhujangasana').isReady, false);
assert.equal(evaluatePosture(points.map(p => ({ ...p, y: 1 - p.y })), 'tadasana').isReady, false);
points[27].visibility = 0.1;
assert.deepEqual(evaluatePosture(points, 'tadasana').checks, []);
assert.equal(evaluatePosture(null, 'tadasana').isReady, false);
assert.equal(calculateAngle({x: 0.5, y: 0}, {x: 0, y: 0}, {x: 0.5, y: 1}, 2), 45);
