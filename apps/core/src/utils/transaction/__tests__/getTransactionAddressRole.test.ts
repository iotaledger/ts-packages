// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import type { IotaTransactionBlockResponse } from '@iota/iota-sdk/client';
import { describe, expect, it } from 'vitest';
import { getTransactionAddressRole } from '../getTransactionAddressRole';

const ACTIVE = '0x000000000000000000000000000000000000000000000000000000000000000a';
const OTHER = '0x000000000000000000000000000000000000000000000000000000000000000b';

function transaction(
    overrides: Partial<IotaTransactionBlockResponse> = {},
): IotaTransactionBlockResponse {
    return {
        digest: 'digest',
        transaction: { data: { sender: OTHER } },
        ...overrides,
    } as IotaTransactionBlockResponse;
}

describe('getTransactionAddressRole', () => {
    it('is the sender when it sent the transaction', () => {
        const txn = transaction({
            transaction: { data: { sender: ACTIVE } },
        } as Partial<IotaTransactionBlockResponse>);

        expect(getTransactionAddressRole(txn, ACTIVE)).toBe('sender');
    });

    it('matches the sender regardless of how the address is written', () => {
        const txn = transaction({
            transaction: { data: { sender: '0xa' } },
        } as Partial<IotaTransactionBlockResponse>);

        expect(getTransactionAddressRole(txn, ACTIVE)).toBe('sender');
    });

    it('is a recipient when it owns a balance change', () => {
        const txn = transaction({
            balanceChanges: [{ owner: { AddressOwner: ACTIVE }, coinType: '0x2::iota::IOTA' }],
        } as Partial<IotaTransactionBlockResponse>);

        expect(getTransactionAddressRole(txn, ACTIVE)).toBe('recipient');
    });

    it('is a recipient when it owns an object change', () => {
        const txn = transaction({
            objectChanges: [{ type: 'created', owner: { AddressOwner: ACTIVE } }],
        } as Partial<IotaTransactionBlockResponse>);

        expect(getTransactionAddressRole(txn, ACTIVE)).toBe('recipient');
    });

    it('is uninvolved when the transaction never mentions the address', () => {
        const txn = transaction({
            balanceChanges: [{ owner: { AddressOwner: OTHER }, coinType: '0x2::iota::IOTA' }],
            objectChanges: [{ type: 'created', owner: { AddressOwner: OTHER } }],
        } as Partial<IotaTransactionBlockResponse>);

        expect(getTransactionAddressRole(txn, ACTIVE)).toBe('uninvolved');
    });

    it('ignores changes that are not owned by an address', () => {
        const txn = transaction({
            objectChanges: [
                { type: 'created', owner: 'Immutable' },
                { type: 'mutated', owner: { Shared: { initial_shared_version: 1 } } },
                { type: 'published' },
            ],
        } as Partial<IotaTransactionBlockResponse>);

        expect(getTransactionAddressRole(txn, ACTIVE)).toBe('uninvolved');
    });

    it('is uninvolved when there is no active address', () => {
        expect(getTransactionAddressRole(transaction(), null)).toBe('uninvolved');
        expect(getTransactionAddressRole(transaction(), '')).toBe('uninvolved');
    });
});
