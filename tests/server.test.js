'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { RecognizeTextCommand } = require('@aws-sdk/client-lex-runtime-v2');
const { createChatServer } = require('../server');

async function fixture(t, send) {
  const server = createChatServer({send},'ABCD123456');
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(() => server.close());
  const url = 'http://127.0.0.1:' + server.address().port;
  const sessionId = randomUUID();
  function post(text, origin = url) {
    return fetch(url+'/chat',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},
      body:JSON.stringify({text,sessionId})});
  }
  return {url,post,sessionId};
}
test('Local server serves AWS mode and keeps one session across turns', async t => {
  const requests = [];
  const {url,post,sessionId} = await fixture(t,async command => {
    assert.ok(command instanceof RecognizeTextCommand);
    requests.push(command.input);
    const filled = requests.length === 2;
    return {
      messages: [{content:filled?'Out for delivery':'Order number?'}],
      sessionState:{dialogAction:{type:filled?'Close':'ElicitSlot'},
        intent:{name:'TrackOrder',state:filled?'Fulfilled':'InProgress',
          slots:{OrderNumber:filled?{value:{interpretedValue:'1001'}}:null}}}
    };
  });
  assert.match(await (await fetch(url)).text(), /data-mode="aws"/);
  assert.equal((await (await post('Track my order')).json()).action,'ElicitSlot');
  const result = await (await post('1001')).json();
  assert.equal(result.text,'Out for delivery');
  assert.equal(result.number,'1001');
  assert.deepEqual(requests,['Track my order','1001'].map(text=>({
    botId:'ABCD123456',botAliasId:'TSTALIASID',localeId:'en_US',sessionId,text
  })));
});
test('Wrong origin, empty or oversized messages never reach the SDK', async t => {
  let calls = 0;
  const {post} = await fixture(t, async () => { calls++; });
  assert.equal((await post('hi','https://example.invalid')).status,403);
  assert.equal((await post(' ')).status,400);
  assert.equal((await post('a'.repeat(501))).status,400);
  assert.equal((await post('b'.repeat(8200))).status,413);
  assert.equal(calls,0);
});
test('No AWS data leaks in an error response', async t => {
  const {post} = await fixture(t, async () => { throw Object.assign(new Error('PRIVATE'),{name:'AccessDeniedException'}); });
  const res = await post('hello');
  assert.equal(res.status,502);
  const body = await res.text();
  assert.match(body,/lex:RecognizeText/);
  assert.doesNotMatch(body,/PRIVATE/);
});
