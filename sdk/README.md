# Privacy-Shield Payments — SDK Examples

## TypeScript / Node.js

```typescript
import { PrivacyShieldClient } from '@privacy-shield/sdk';

const client = new PrivacyShieldClient({
  apiKey: 'ps_live_your_key_here',
  baseUrl: 'https://api.privacy-shield.xyz',
});

// Single private payment
const payment = await client.payments.send({
  from: 'GABC...SENDER',
  to:   'GXYZ...RECEIVER',
  amount: '250.00',
  memo: 'Invoice #1042',
  idempotencyKey: 'invoice-1042',
  webhookUrl: 'https://your-app.com/webhooks/payment',
});
console.log(payment.paymentId, payment.status);

// Wait for confirmation
const confirmed = await client.payments.waitForConfirmation(payment.paymentId);
console.log('Confirmed tx:', confirmed.txHash);

// Batch payments (up to 50)
const batch = await client.payments.batch({
  payments: [
    { from: 'GABC...', to: 'G111...', amount: '100.00' },
    { from: 'GABC...', to: 'G222...', amount: '200.00' },
    { from: 'GABC...', to: 'G333...', amount: '150.50' },
  ],
  webhookUrl: 'https://your-app.com/webhooks/batch',
});
console.log(`Batch ${batch.batchId}: ${batch.count} payments queued`);
```

## Python

```python
from privacy_shield import PrivacyShieldClient

client = PrivacyShieldClient(api_key="ps_live_your_key_here")

# Single private payment
payment = client.payments.send(
    from_address="GABC...SENDER",
    to_address="GXYZ...RECEIVER",
    amount="250.00",
    memo="Invoice #1042",
    idempotency_key="invoice-1042",
)
print(payment["paymentId"], payment["status"])

# Wait for confirmation (polls until done or 60s timeout)
confirmed = client.payments.wait_for_confirmation(payment["paymentId"])
print("Confirmed tx:", confirmed["txHash"])

# Batch payments
batch = client.payments.batch(payments=[
    {"from": "GABC...", "to": "G111...", "amount": "100.00"},
    {"from": "GABC...", "to": "G222...", "amount": "200.00"},
])
print(f"Batch {batch['batchId']}: {batch['count']} payments queued")
```

## Webhook payload (POST to your webhookUrl)

```json
{
  "paymentId": "pay_abc123def456",
  "status": "confirmed",
  "txHash": "tx_9f3a2c...",
  "timestamp": "2026-04-03T12:00:00.000Z"
}
```

Header: `X-Privacy-Shield-Event: payment.confirmed`

## API Key management

```typescript
// Create a key
const { key } = await client.keys.create('Production Key', 365);
console.log('Save this — shown only once:', key);

// List keys
const keys = await client.keys.list();

// Revoke a key
await client.keys.revoke(keys[0].id);
```
