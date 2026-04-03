export const TREE_DEPTH = 20;
export const USDC_DECIMALS = 7;

export const PHASE = {
  current: 1,
  features: {
    deposit: true,
    transfer: false,   // Phase 3
    withdraw: false,   // Phase 3
    compliance: false, // Phase 4
    api: false,        // Phase 5
  },
} as const;

export const ROUTES = {
  home: '/',
  send: '/send',
  receive: '/receive',
  audit: '/audit',
} as const;

export const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';
