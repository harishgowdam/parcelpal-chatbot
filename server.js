'use strict';

// Optional local-only bridge. The AWS SDK reads credentials on this machine.
// Do not publish this single-user teaching server on a network.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { LexRuntimeV2Client, RecognizeTextCommand } = require('@aws-sdk/client-lex-runtime-v2');

function createChatServer(client, botId) {
  const page = fs.readFileSync(path.join(__dirname, 'ParcelPal.html'), 'utf8')
    .replace('data-mode="offline"', 'data-mode="aws"');
  return http.createServer(async (req, res) => {
    const host = '127.0.0.1:' + req.socket.localPort;
    function send(status, data) {
      const html = typeof data === 'string';
      res.writeHead(status, {
        'Content-Type': (html ? 'text/html' : 'application/json') + '; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
      });
      res.end(html ? data : JSON.stringify(data));
    }
    if (req.headers.host !== host) return send(403, { error: 'Open the printed local address.' });
    if (req.method === 'GET' && req.url === '/') return send(200, page);
    if (req.method !== 'POST' || req.url !== '/chat') return send(404, { error: 'Unknown route.' });
    if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json') {
      return send(403, { error: 'Only the local chat page can send messages.' });
    }
    let input;
    try {
      let raw = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 8192) return send(413, { error: 'Please send a shorter message.' });
      }
      input = JSON.parse(raw);
    } catch {
      return send(400, { error: 'Invalid request.' });
    }
    const { text, sessionId } = input ?? {};
    if (typeof text !== 'string' || !text.trim() || text.length > 500 ||
        typeof sessionId !== 'string' || !/^[a-f0-9-]{36}$/.test(sessionId)) {
      return send(400, { error: 'Use a message up to 500 characters or start a new chat.' });
    }
    try {
      const result = await client.send(new RecognizeTextCommand({
        botId, botAliasId: 'TSTALIASID', localeId: 'en_US', sessionId, text: text.trim()
      }), { abortSignal: AbortSignal.timeout(20000) });
      const { intent, dialogAction } = result.sessionState ?? {};
      const reply = (result.messages ?? []).map(m => m.content).filter(Boolean).join('\n');
      if (!reply) return send(502, { error: 'No text came back. Check your Lex alias and fulfillment hook.' });
      return send(200, {
        text: reply, name: intent?.name, number: intent?.slots?.OrderNumber?.value?.interpretedValue ?? null,
        action: dialogAction?.type, state: intent?.state
      });
    } catch (err) {
      // No conversation transcript, AWS credentials or raw AWS errors go to the browser.
      console.error('Lex request failed:', err.name, err.$metadata?.requestId ?? '');
      const hint = {
        CredentialsProviderError: 'Sign in to your AWS profile and restart this server.',
        ExpiredTokenException: 'Renew your AWS session and restart this server.',
        AccessDeniedException: 'Check lex:RecognizeText permission on the test alias.',
        ResourceNotFoundException: 'Check the region and BotId against your stack outputs.',
        ThrottlingException: 'Wait a few seconds before trying the test alias again.',
        DependencyFailedException: 'Check the Lambda permission and alias settings in AWS.',
        AbortError: 'The request timed out. Check your connection and retry.'
      }[err.name];
      return send(502, { error: hint || 'Lex could not reply. Check the terminal and your bot build status.' });
    }
  });
}

if (require.main === module) {
  const { BOT_ID, AWS_REGION = 'ap-southeast-1' } = process.env;
  if (!/^[A-Za-z0-9]{10}$/.test(BOT_ID ?? '')) {
    console.error('Set BOT_ID to the 10-character BotId from CloudFormation Outputs. See README.md.');
    process.exit(1);
  }
  const client = new LexRuntimeV2Client({ region: AWS_REGION, maxAttempts: 1 });
  const server = createChatServer(client, BOT_ID);
  server.on('error', err => { console.error('Cannot start local server:', err.code); process.exitCode = 1; });
  server.listen(3000, '127.0.0.1', () => {
    console.log('Live Lex testing at http://127.0.0.1:3000 in ' + AWS_REGION + '. AWS charges may apply. Ctrl+C stops the server.');
  });
}
module.exports = { createChatServer };
