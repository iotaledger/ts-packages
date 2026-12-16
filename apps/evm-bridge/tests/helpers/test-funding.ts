// Copyright (c) 2025 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { Ed25519Keypair } from '@iota/iota-sdk/keypairs/ed25519';
import { fundL2AddressWithIscClient } from './transactions';

/**
 * Shared funding state configuration
 * Centralized place to manage funding amounts for tests
 */
export const FUNDING_AMOUNTS = {
    // SendMaxIota test funding
    sendMaxIota: {
        l2Iota: 11, // IOTA to fund L2 address, above the 10 IOTA withdrawal minimum
    },
};

/**
 * Calculate and return the total funding amounts across all tests
 * @returns Object with total IOTA and TOOL usage
 */
export function getTotalFundingUsage(): { totalIota: number; totalTool: number } {
    let totalIota = 0;
    let totalTool = 0;

    // Loop through all test configurations
    Object.values(FUNDING_AMOUNTS).forEach((testConfig) => {
        // Add all properties that contain "Iota" in the name
        Object.entries(testConfig).forEach(([key, value]) => {
            if (key.toLowerCase().includes('iota')) {
                totalIota += Number(value);
            } else if (key.toLowerCase().includes('tool')) {
                totalTool += Number(value);
            }
        });
    });

    return { totalIota, totalTool };
}

export async function fundSendMaxIotaTestWallets(
    globalAddress: string,
    globalKeypair: Ed25519Keypair,
    addressL2: string,
): Promise<void> {
    console.log('📝 Funding sendMaxIota test wallets...');
    const { l2Iota } = FUNDING_AMOUNTS.sendMaxIota;

    // Fund L2 address with IOTA
    await fundL2AddressWithIscClient(globalAddress, globalKeypair, addressL2, l2Iota);

    console.log('✅ sendMaxIota test wallets funded successfully');
}
