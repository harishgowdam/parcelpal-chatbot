'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const lambda = require('../src/index');
const { simulate } = require('../src/simulator');
const build = require('../build');
const sample = require('../examples/track-order.json');

function orderEvent(number) {
  const event = structuredClone(sample);
  if (number == null) event.sessionState.intent.slots.OrderNumber = null;
  else event.sessionState.intent.slots.OrderNumber.value.interpretedValue = number;
  return event;
}

for (const [id, expected] of [['1001', 'out for delivery'], ['1002', 'being packed'], ['1003', 'delivered yesterday']]) {
  test('Lookup ' + id, async () => {
    const response = await lambda.handler(orderEvent(id));
    assert.equal(response.sessionState.intent.state, 'Fulfilled');
    assert.equal(response.sessionState.dialogAction.type, 'Close');
    assert.equal(response.messages[0].contentType, 'PlainText');
    assert.ok(response.messages[0].content.includes(expected));
  });
}
test('A missing number triggers a specific question and keeps session attributes', async () => {
  const event = orderEvent(null);
  event.sessionState.sessionAttributes = { channel: 'demo' };
  const {sessionState, messages} = await lambda.handler(event);
  assert.deepEqual(sessionState.dialogAction, {type:'ElicitSlot',slotToElicit:'OrderNumber'});
  assert.equal(sessionState.intent.state, 'InProgress');
  assert.equal(sessionState.sessionAttributes.channel, 'demo');
  assert.equal(messages[0].content, lambda.promptForNumber);
});
test('Malformed, decimal and unrecognized numbers never return another order', async () => {
  for (const id of ['123', '9999', '-1001', '1001.5', '10012', '__proto__', '1001x']) {
    const response = await lambda.handler(orderEvent(id));
    assert.equal(response.sessionState.intent.state, 'Failed');
    assert.equal(response.sessionState.dialogAction.type, 'Close');
    assert.doesNotMatch(response.messages[0].content, /out for delivery/);
  }
});
test('Delegate dialog events so Lex can collect the slot', async () => {
  const result = await lambda.handler({...sample, invocationSource:'DialogCodeHook'});
  assert.equal(result.sessionState.dialogAction.type, 'Delegate');
});
test('Fallback supports a missing slot map and unexpected intents', async () => {
  for (const name of ['FallbackIntent','Other','constructor']) {
    const result = await lambda.handler({sessionState:{intent:{name}}});
    assert.equal(result.sessionState.intent.name,'FallbackIntent');
    assert.match(result.messages[0].content, /didn’t catch/);
  }
});
test('Offline two-turn conversation and direct request produce the same outcome', async () => {
  const prompt = await simulate('Track my order',false,lambda);
  assert.equal(prompt.action, 'ElicitSlot');
  assert.deepEqual(await simulate('1001',true,lambda),await simulate('Track order 1001',false,lambda));
});
test('Offline examples cover all other intents', async () => {
  for (const [text,name,word] of [
    ['Hi','Welcome','ParcelPal'],['Return policy','ReturnPolicy','14 days'],
    ['What are your support hours?','SupportHours','Saturday'],['Thanks','Thanks','welcome'],
    ['How long does delivery take?','DeliveryTimes','3–5'],['weather','FallbackIntent','didn’t catch']
  ]) {
    const result = await simulate(text,false,lambda);
    assert.equal(result.name,name);
    assert.ok(result.text.includes(word));
  }
});
test('Generated files match source and contain all seven hooks', () => {
  for (const [name, produce] of [['ParcelPal.yaml',build.template],['ParcelPal.html',build.page]]) {
    const file = fs.readFileSync(require.resolve('../' + name),'utf8').replace(/\r\n/g,'\n');
    assert.ok(file === produce(), 'Run node build.js after editing src/');
    assert.doesNotMatch(file,/@@[A-Z]+@@/);
  }
  assert.equal(build.template().match(/FulfillmentCodeHook:/g).length,7);
  assert.ok(build.template().includes(lambda.promptForNumber));
});
