'use client';

import { useState, useEffect, useCallback } from 'react';

export type WalletStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

export interface WalletState {
  status: WalletStatus;
  address: string | null;
  network: string | null;
  error: string | null;
}

/**
 * useWallet — Freighter wallet integration hook.
 *
 * Manages the full lifecycle of connecting to the Freighter browser extension:
 *  - Detecting if Freighter is installed
 *  - Requesting wallet access
 *  - Monitoring network (must be Testnet for Phase 1)
 *  - Providing address + signing functions
 */
export function useWallet() {
  const [state, setState] = useState<WalletState>({
    status: 'disconnected',
    address: null,
    network: null,
    error: null,
  });

  const isFreighterInstalled = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined') return false;
    try {
      // Freighter injects window.freighter
      const { isConnected } = await import('@stellar/freighter-api');
      return await isConnected();
    } catch {
      return false;
    }
  }, []);

  const connect = useCallback(async () => {
    setState(prev => ({ ...prev, status: 'connecting', error: null }));

    try {
      const installed = await isFreighterInstalled();
      if (!installed) {
        setState({
          status: 'error',
          address: null,
          network: null,
          error: 'Freighter wallet not installed. Please install the Freighter browser extension.',
        });
        return;
      }

      const { requestAccess, getPublicKey, getNetworkDetails } = await import('@stellar/freighter-api');

      // Request user to grant access
      const accessResult = await requestAccess();
      if (accessResult.error) {
        setState({
          status: 'error',
          address: null,
          network: null,
          error: accessResult.error,
        });
        return;
      }

      // Get public key
      const pkResult = await getPublicKey();
      if (pkResult.error) {
        setState({
          status: 'error',
          address: null,
          network: null,
          error: pkResult.error,
        });
        return;
      }

      // Get network details
      const networkResult = await getNetworkDetails();
      const networkName = networkResult.error
        ? 'unknown'
        : networkResult.networkPassphrase?.includes('Test')
        ? 'testnet'
        : 'mainnet';

      setState({
        status: 'connected',
        address: pkResult.publicKey,
        network: networkName,
        error: null,
      });
    } catch (err) {
      setState({
        status: 'error',
        address: null,
        network: null,
        error: err instanceof Error ? err.message : 'Failed to connect wallet',
      });
    }
  }, [isFreighterInstalled]);

  const disconnect = useCallback(() => {
    setState({ status: 'disconnected', address: null, network: null, error: null });
  }, []);

  // Auto-reconnect if previously connected
  useEffect(() => {
    const checkExistingConnection = async () => {
      const installed = await isFreighterInstalled();
      if (!installed) return;

      try {
        const { isConnected, getPublicKey, getNetworkDetails } = await import('@stellar/freighter-api');
        const connected = await isConnected();
        if (connected) {
          const pkResult = await getPublicKey();
          const networkResult = await getNetworkDetails();

          if (!pkResult.error && pkResult.publicKey) {
            setState({
              status: 'connected',
              address: pkResult.publicKey,
              network: networkResult.error ? 'unknown' :
                networkResult.networkPassphrase?.includes('Test') ? 'testnet' : 'mainnet',
              error: null,
            });
          }
        }
      } catch {
        // Silent fail on auto-reconnect
      }
    };

    checkExistingConnection();
  }, [isFreighterInstalled]);

  return {
    ...state,
    connect,
    disconnect,
    isConnected: state.status === 'connected',
  };
}
