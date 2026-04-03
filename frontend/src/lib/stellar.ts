import * as StellarSdk from '@stellar/stellar-sdk';

const NETWORKS = {
  testnet: {
    rpcUrl: process.env.NEXT_PUBLIC_SOROBAN_RPC_URL || 'https://soroban-testnet.stellar.org',
    horizonUrl: process.env.NEXT_PUBLIC_HORIZON_URL || 'https://horizon-testnet.stellar.org',
    networkPassphrase: StellarSdk.Networks.TESTNET,
  },
  mainnet: {
    rpcUrl: 'https://soroban-mainnet.stellar.org',
    horizonUrl: 'https://horizon.stellar.org',
    networkPassphrase: StellarSdk.Networks.PUBLIC,
  },
};

export function getStellarNetwork(network: 'testnet' | 'mainnet' = 'testnet') {
  return NETWORKS[network];
}

export function getSorobanServer(network: 'testnet' | 'mainnet' = 'testnet') {
  const { rpcUrl } = NETWORKS[network];
  return new StellarSdk.SorobanRpc.Server(rpcUrl);
}

export function truncateAddress(address: string, chars = 6): string {
  if (!address || address.length <= chars * 2) return address;
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

export function formatUsdc(amount: bigint | number, decimals = 7): string {
  const value = typeof amount === 'bigint' ? Number(amount) : amount;
  return (value / Math.pow(10, decimals)).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export const CONTRACT_ID = process.env.NEXT_PUBLIC_CONTRACT_ID || '';
