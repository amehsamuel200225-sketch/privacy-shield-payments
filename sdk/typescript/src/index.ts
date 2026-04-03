/**
 * Privacy-Shield Payments — TypeScript SDK
 * Phase 5: Enterprise API client
 *
 * Install: npm install @privacy-shield/sdk
 * (Published to npm in Phase 5 mainnet launch)
 *
 * Usage:
 *   import { PrivacyShieldClient } from '@privacy-shield/sdk';
 *   const client = new PrivacyShieldClient({ apiKey: 'ps_live_...' });
 *   const payment = await client.payments.send({ from, to, amount: '100.00' });
 */

const DEFAULT_BASE_URL = 'https://api.privacy-shield.xyz';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ClientConfig {
  apiKey: string;
  baseUrl?: string;
  timeout?: number;
}

export interface PaymentRequest {
  from: string;
  to: string;
  amount: string;               // USDC amount e.g. "100.00"
  idempotencyKey?: string;
  webhookUrl?: string;
  memo?: string;
}

export interface BatchPaymentRequest {
  payments: PaymentRequest[];
  webhookUrl?: string;
}

export interface Payment {
  paymentId: string;
  status: 'pending' | 'confirmed' | 'failed';
  from: string;
  to: string;
  amount: string;
  txHash?: string;
  createdAt: string;
  memo?: string;
}

export interface BatchResult {
  batchId: string;
  payments: Array<{ index: number; paymentId: string; status: string }>;
  count: number;
}

export interface ApiKey {
  id: number;
  name: string;
  createdAt: string;
  expiresAt: string | null;
  isActive: boolean;
}

// ── SDK Client ────────────────────────────────────────────────────────────────

export class PrivacyShieldClient {
  private config: Required<ClientConfig>;
  public payments: PaymentsAPI;
  public keys: KeysAPI;

  constructor(config: ClientConfig) {
    this.config = {
      baseUrl: config.baseUrl ?? DEFAULT_BASE_URL,
      timeout: config.timeout ?? 30_000,
      apiKey: config.apiKey,
    };

    this.payments = new PaymentsAPI(this.config);
    this.keys     = new KeysAPI(this.config);
  }

  async healthCheck(): Promise<{ status: string; version: string }> {
    return this._fetch('/api/health');
  }

  async _fetch<T>(path: string, options: RequestInit = {}): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeout);

    try {
      const res = await fetch(`${this.config.baseUrl}${path}`, {
        ...options,
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.config.apiKey}`,
          'User-Agent': 'privacy-shield-sdk/0.1.0',
          ...(options.headers ?? {}),
        },
      });

      const data = await res.json();
      if (!res.ok) {
        throw new PrivacyShieldError(data.error ?? 'API error', res.status, data);
      }
      return data as T;
    } finally {
      clearTimeout(timer);
    }
  }
}

// ── Payments API ──────────────────────────────────────────────────────────────

class PaymentsAPI {
  constructor(private config: Required<ClientConfig>) {}

  private get client() {
    return new PrivacyShieldClient(this.config);
  }

  /**
   * Send a single private payment.
   */
  async send(request: PaymentRequest): Promise<Payment> {
    return this.client._fetch<Payment>('/v1/payments', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  /**
   * Send up to 50 payments in a batch.
   */
  async batch(request: BatchPaymentRequest): Promise<BatchResult> {
    return this.client._fetch<BatchResult>('/v1/payments/batch', {
      method: 'POST',
      body: JSON.stringify(request),
    });
  }

  /**
   * Get payment status by ID.
   */
  async get(paymentId: string): Promise<Payment> {
    return this.client._fetch<Payment>(`/v1/payments/${paymentId}`);
  }

  /**
   * Poll a payment until confirmed or failed (max 60s).
   */
  async waitForConfirmation(
    paymentId: string,
    timeoutMs = 60_000,
  ): Promise<Payment> {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const payment = await this.get(paymentId);
      if (payment.status === 'confirmed' || payment.status === 'failed') {
        return payment;
      }
      await new Promise(r => setTimeout(r, 2000));
    }
    throw new PrivacyShieldError(`Payment ${paymentId} not confirmed within ${timeoutMs}ms`, 408);
  }
}

// ── Keys API ──────────────────────────────────────────────────────────────────

class KeysAPI {
  constructor(private config: Required<ClientConfig>) {}

  private get client() {
    return new PrivacyShieldClient(this.config);
  }

  async list(): Promise<ApiKey[]> {
    const res = await this.client._fetch<{ keys: ApiKey[] }>('/v1/keys');
    return res.keys;
  }

  async create(name: string, expiresInDays?: number): Promise<{ key: string; name: string }> {
    return this.client._fetch('/v1/keys', {
      method: 'POST',
      body: JSON.stringify({ name, expiresInDays }),
    });
  }

  async revoke(id: number): Promise<void> {
    await this.client._fetch(`/v1/keys/${id}`, { method: 'DELETE' });
  }
}

// ── Error class ───────────────────────────────────────────────────────────────

export class PrivacyShieldError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
    public readonly data?: unknown,
  ) {
    super(message);
    this.name = 'PrivacyShieldError';
  }
}

// ── Convenience export ────────────────────────────────────────────────────────

export default PrivacyShieldClient;
