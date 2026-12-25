'use strict';

// Offline-only stand-in for Lex. It recognizes a small vocabulary, then calls
// the same fulfillment function that is embedded in the CloudFormation file.
function classify(text, waiting) {
  const words = text.trim().toLowerCase().replace(/[?!.,]+$/, '');
  const number = words.match(/(?:^|[\s#])(-?\d+(?:\.\d+)?)(?=$|\s)/)?.[1];
  let name;
  if (/\b(return|returns|refund|send .+ back)\b/.test(words)) name = 'ReturnPolicy';
  else if (/\b(hours|open|close|closed|customer service|speak to|support)\b/.test(words)) name = 'SupportHours';
  else if (/\b(express|standard|shipping times?|how long|how fast|delivery times?)\b/.test(words)) name = 'DeliveryTimes';
  else if (/\b(track|tracking|where is|status|when will)\b/.test(words) ||
           (number && (waiting || /\b(order|parcel|package)\b/.test(words) || /^#?\d+$/.test(words)))) name = 'TrackOrder';
  else if (/^(thank you|thanks|that was helpful|goodbye|bye)\b/.test(words)) name = 'Thanks';
  else if (/^(hi|hello|hey|help|what can you do)\b/.test(words)) name = 'Welcome';
  else name = waiting ? 'TrackOrder' : 'FallbackIntent';
  return { name, number: name === 'TrackOrder' ? number : undefined };
}

async function simulate(text, waiting, lambda) {
  const { name, number } = classify(text, waiting);
  if (name === 'TrackOrder' && !number) {
    // In AWS, the required slot prompt is sent by Lex before Lambda is called.
    return { text: lambda.promptForNumber, name, number: null, action: 'ElicitSlot', state: 'InProgress' };
  }
  const slots = name === 'TrackOrder'
    ? { OrderNumber: { value: { interpretedValue: number, originalValue: number } } }
    : {};
  const event = {
    invocationSource: 'FulfillmentCodeHook',
    sessionState: { intent: { name, slots, state: 'ReadyForFulfillment' } }
  };
  const result = await lambda.handler(event);
  return {
    text: result.messages[0].content, name, number: number ?? null,
    action: result.sessionState.dialogAction.type, state: result.sessionState.intent.state
  };
}
if (typeof module !== 'undefined') module.exports = { simulate };
