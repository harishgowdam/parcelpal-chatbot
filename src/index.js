'use strict';

// Fictional data only. Never expose real orders based on an order number alone.
const orders = {
  '1001': 'Order 1001 is out for delivery. Your parcel should arrive by 6 PM today.',
  '1002': 'Order 1002 is being packed. It should leave our warehouse tomorrow.',
  '1003': 'Order 1003 was delivered yesterday at 2 PM. Check the front desk if you haven’t seen it.'
};

const replies = {
  Welcome: 'Hi! I’m ParcelPal. I can track a sample order or answer questions about delivery, returns and support hours.',
  DeliveryTimes: 'Standard delivery takes 3–5 business days after dispatch. Express delivery takes 1–2 business days.',
  ReturnPolicy: 'You can return unused items within 14 days of delivery. Keep the original packaging and select “Start return” in your order history.',
  SupportHours: 'Our support team is available Monday to Saturday, 9 AM to 6 PM India time. We’re closed on Sundays.',
  Thanks: 'You’re welcome! I’m here if you need to check another order.',
  FallbackIntent: 'I didn’t catch that. Try “Track order 1001”, “How long does delivery take?” or “What is your return policy?”'
};

const promptForNumber = 'What’s your four-digit order number? Try 1001, 1002 or 1003.';

// This is the Lex V2 fulfillment hook. Lex normally collects all required slots first.
async function handler(event) {
  const session = event?.sessionState ?? {};
  const intent = session.intent ?? {};
  const attributes = session.sessionAttributes ?? {};

  if (event?.invocationSource === 'DialogCodeHook' && intent.name) {
    return { sessionState: { dialogAction: { type: 'Delegate' }, sessionAttributes: attributes } };
  }

  const name = intent.name === 'TrackOrder' || Object.hasOwn(replies, intent.name)
    ? intent.name : 'FallbackIntent';
  const slots = intent.slots ?? {};
  let message = replies[name];
  let state = 'Fulfilled';
  let action = { type: 'Close' };
  let outputSlots = slots;

  if (name === 'TrackOrder') {
    const value = slots.OrderNumber?.value;
    const number = String(value?.interpretedValue ?? value?.originalValue ?? '').trim();
    if (!number) {
      // Useful for a direct Lambda test with a missing slot.
      state = 'InProgress';
      action = { type: 'ElicitSlot', slotToElicit: 'OrderNumber' };
      outputSlots = { ...slots, OrderNumber: null };
      message = promptForNumber;
    } else if (!/^[0-9]{4}$/.test(number)) {
      state = 'Failed';
      message = 'Order numbers have four digits. Try “Track order 1001”.';
    } else if (!Object.hasOwn(orders, number)) {
      state = 'Failed';
      message = 'I couldn’t find that sample order. Try “Track order 1001”, “Track order 1002” or “Track order 1003”.';
    } else {
      message = orders[number];
    }
  }

  return {
    sessionState: {
      dialogAction: action,
      intent: { name, state, slots: outputSlots },
      sessionAttributes: attributes
    },
    messages: [{ contentType: 'PlainText', content: message }]
  };
}

module.exports = { handler, promptForNumber };
