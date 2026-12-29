import test from 'node:test';
import assert from 'node:assert/strict';
import { processOfflineConsultation as offline } from '../src/lib/offlineTriageEngine.js';
import { deriveContextualQuickReplies as replies } from '../src/lib/quickReplies.js';

for (const message of ['Hello Sanjeevani.', 'I am perfectly fine.', "I don't have fever or chest pain.",
  'What causes chest pain?', 'What should someone do if they have chest pain?',
  'I have a history of chest pain', 'My father had chest pain last year', 'Hindi mein baat karo.', 'I have a fever', 'Two days ago']) {
  test(message, () => {
    const r = offline(message, [], 'test', [{sender: 'user', text: 'cough'}]);
    assert.equal(r.tier, 'NOT_ASSESSED');
    assert.deepEqual(r.remedies, []);
    assert.deepEqual(replies({...r, text: r.reply_text}), []);
  });
}
for (const message of ['I cannot breathe and have a history of asthma',
  'I have severe chest pain and a history of asthma', 'I have a history of asthma and have chest pain',
  'Hello, I have chest pain', 'My mother cannot breathe properly',
  "I don't have fever but I can't breathe", 'I want to end my life', 'सांस नहीं आ रही',
  'What causes chest pain? My father cannot breathe.']) {
  test(message, () => {
    const r = offline(message);
    assert.equal(r.phase, 'EMERGENCY');
    assert.match(r.spoken_reply_text, /108/);
  });
}
test('answer chips and language', () => {
  assert.deepEqual(replies({conversation_mode: 'GENERAL', quick_replies:['What can you do?']}), ['What can you do?']);
  assert.match(offline('Diabetes kya hoti hai?').reply_text, /इंसुलिन/);
  assert.equal(offline('I have a fever', [], null, [], 0).tier, 'Red');
  assert.equal(offline('I have a fever', [], null, [], '').tier, 'NOT_ASSESSED');
  assert.equal(offline('taap', [], null, [], 0).tier, 'Red');
});

test('a fresh assertion ends negation', () => {
  assert.equal(offline("Not feeling well I have chest pain").tier, "Red");
  assert.equal(offline("She is not able to breathe").tier, "Red");
  assert.equal(offline("I have no chest pain").tier, "NOT_ASSESSED");
});
