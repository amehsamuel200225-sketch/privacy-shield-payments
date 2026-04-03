/**
 * StellarService — Phase 2 Soroban contract interaction layer
 *
 * Handles:
 *   - Watching contract events (deposits, transfers, withdrawals)
 *   - Syncing commitment tree from on-chain events
 *   - Submitting transactions
 */

import * as StellarSdk from '@stellar/stellar-sdk';
import { db } from '../db/client.js';

const NETWORK = process.env.STELLAR_NETWORK ?? 'testnet';
const SOROBAN_RPC = process.env.SOROBAN_RPC_URL ?? 'https://soroban-testnet.stellar.org';
const HORIZON_URL = process.env.HORIZON_URL ?? 'https://horizon-testnet.stellar.org';
const CONTRACT_ID = process.env.CONTRACT_ID ?? '';

const NETWORK_PASSPHRASE = NETWORK === 'mainnet'
  ? StellarSdk.Networks.PUBLIC
  : StellarSdk.Networks.TESTNET;

export class StellarService {
  private server: StellarSdk.SorobanRpc.Server;
  private horizon: StellarSdk.Horizon.Server;
  private lastSyncedLedger = 0;
  private syncInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.server  = new StellarSdk.SorobanRpc.Server(SOROBAN_RPC);
    this.horizon = new StellarSdk.Horizon.Server(HORIZON_URL);
  }

  async initialize(): Promise<void> {
    if (!CONTRACT_ID) {
      console.warn('[StellarService] CONTRACT_ID not set — event sync disabled');
      return;
    }

    // Restore last synced ledger from DB
    const result = await db.query<{ value: string }>(
      `SELECT value FROM sync_state WHERE key = 'last_ledger' LIMIT 1`
    ).catch(() => ({ rows: [] as { value: string }[] }));

    this.lastSyncedLedger = parseInt(result.rows[0]?.value ?? '0', 10);
    console.log(`[StellarService] Starting event sync from ledger ${this.lastSyncedLedger}`);

    // Start polling for new events every 6 seconds (1 Stellar ledger)
    this.syncInterval = setInterval(() => this.syncEvents(), 6000);
    await this.syncEvents();
  }

  async stop(): Promise<void> {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
  }

  /**
   * Get the current ledger number.
   */
  async getLatestLedger(): Promise<number> {
    const ledger = await this.server.getLatestLedger();
    return ledger.sequence;
  }

  /**
   * Get USDC balance of an address.
   */
  async getBalance(_address: string): Promise<string> {
    // Phase 2: query token contract balance
    // For now return placeholder
    return '0';
  }

  // ── Private ───────────────────────────────────────────────────────────────

  private async syncEvents(): Promise<void> {
    if (!CONTRACT_ID) return;

    try {
      const latestLedger = await this.getLatestLedger();
      if (latestLedger <= this.lastSyncedLedger) return;

      // Fetch contract events from last synced ledger
      const events = await this.server.getEvents({
        startLedger: this.lastSyncedLedger + 1,
        filters: [{
          type: 'contract',
          contractIds: [CONTRACT_ID],
        }],
        limit: 100,
      }).catch(() => ({ events: [] }));

      for (const event of (events as any).events ?? []) {
        await this.processEvent(event);
      }

      this.lastSyncedLedger = latestLedger;

      // Persist sync state
      await db.query(
        `INSERT INTO sync_state (key, value) VALUES ('last_ledger', $1)
         ON CONFLICT (key) DO UPDATE SET value = $1`,
        [String(latestLedger)],
      ).catch(() => {}); // Ignore if table doesn't exist yet

    } catch (err) {
      console.error('[StellarService] Sync error:', err);
    }
  }

  private async processEvent(event: any): Promise<void> {
    const topics = event.topic ?? [];
    const eventName = topics[1] ?? '';

    if (eventName === 'Deposit') {
      await this.handleDepositEvent(event);
    } else if (eventName === 'Transfer') {
      await this.handleTransferEvent(event);
    } else if (eventName === 'Withdraw') {
      await this.handleWithdrawEvent(event);
    }
  }

  private async handleDepositEvent(event: any): Promise<void> {
    try {
      const data = event.value ?? {};
      const commitment = data.commitment ?? '';
      const treeIndex  = data.tree_index ?? 0;

      if (!commitment) return;

      await db.query(
        `INSERT INTO commitments (tree_index, commitment, tx_hash, block_height)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (commitment) DO NOTHING`,
        [treeIndex, commitment, event.txHash, event.ledger],
      );

      console.log(`[StellarService] Deposit synced: commitment=${commitment.slice(0,8)}… index=${treeIndex}`);
    } catch (err) {
      console.error('[StellarService] handleDepositEvent error:', err);
    }
  }

  private async handleTransferEvent(event: any): Promise<void> {
    try {
      const data = event.value ?? {};
      const nullifier     = data.nullifier ?? '';
      const commitmentNew = data.commitment_new ?? '';

      if (nullifier) {
        await db.query(
          `INSERT INTO nullifiers (nullifier, tx_hash, block_height)
           VALUES ($1, $2, $3)
           ON CONFLICT (nullifier) DO NOTHING`,
          [nullifier, event.txHash, event.ledger],
        );
      }

      if (commitmentNew) {
        const size = await db.query<{ count: string }>('SELECT COUNT(*) AS count FROM commitments');
        const nextIndex = parseInt(size.rows[0]?.count ?? '0', 10);

        await db.query(
          `INSERT INTO commitments (tree_index, commitment, tx_hash, block_height)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (commitment) DO NOTHING`,
          [nextIndex, commitmentNew, event.txHash, event.ledger],
        );
      }

      console.log(`[StellarService] Transfer synced: null=${nullifier.slice(0,8)}…`);
    } catch (err) {
      console.error('[StellarService] handleTransferEvent error:', err);
    }
  }

  private async handleWithdrawEvent(event: any): Promise<void> {
    try {
      const nullifier = event.value?.nullifier ?? '';
      if (!nullifier) return;

      await db.query(
        `INSERT INTO nullifiers (nullifier, tx_hash, block_height)
         VALUES ($1, $2, $3)
         ON CONFLICT (nullifier) DO NOTHING`,
        [nullifier, event.txHash, event.ledger],
      );

      console.log(`[StellarService] Withdraw synced: null=${nullifier.slice(0,8)}…`);
    } catch (err) {
      console.error('[StellarService] handleWithdrawEvent error:', err);
    }
  }
}

export const stellarService = new StellarService();
