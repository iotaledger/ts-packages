// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import type { IotaTransactionBlockResponse, ObjectOwner } from '@iota/iota-sdk/client';
import { normalizeIotaAddress } from '@iota/iota-sdk/utils';

export type TransactionAddressRole = 'sender' | 'recipient' | 'uninvolved';

/**
 * How an address relates to a transaction.
 *
 * `recipient` means the address did not send the transaction but owns a balance or object
 * change in it, so it genuinely received something. `uninvolved` means the transaction says
 * nothing about the address, which is the case for any digest that is merely looked up.
 *
 * Requires a transaction fetched with `showBalanceChanges` and `showObjectChanges`: without them
 * an address that did take part reads as `uninvolved`.
 *
 * Note: when the wallet supports smart accounts the sender is the smart account address while
 * the user signs with an attached key, so that case needs handling here for the active account
 * to be recognised as the sender. See `utils/smartAccount.ts`.
 */
export function getTransactionAddressRole(
    transaction: IotaTransactionBlockResponse,
    address: string | null | undefined,
): TransactionAddressRole {
    if (!address) return 'uninvolved';

    const normalizedAddress = normalizeIotaAddress(address);
    const sender = transaction.transaction?.data.sender;

    if (sender && normalizeIotaAddress(sender) === normalizedAddress) {
        return 'sender';
    }

    const isOwnedByAddress = (owner: ObjectOwner) =>
        typeof owner === 'object' &&
        'AddressOwner' in owner &&
        normalizeIotaAddress(owner.AddressOwner) === normalizedAddress;

    const ownsChange =
        transaction.balanceChanges?.some((change) => isOwnedByAddress(change.owner)) ||
        transaction.objectChanges?.some(
            (change) => 'owner' in change && isOwnedByAddress(change.owner),
        );

    return ownsChange ? 'recipient' : 'uninvolved';
}
