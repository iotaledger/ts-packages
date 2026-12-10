// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { type IotaTransactionBlockResponse } from '@iota/iota-sdk/client';
import { normalizeIotaAddress } from '@iota/iota-sdk/utils';

import { entriesForTransaction } from '../useSmartAccountLifecycle';

const ACCOUNT = normalizeIotaAddress('0xaaa');
const OTHER_ACCOUNT = normalizeIotaAddress('0xbbb');

// An event's parsedJson renders nested Move structs flat: no `fields` wrapper, no `type` key.
// See to_json_value in crates/iota-json-rpc-types/src/iota_move.rs.
const ED25519_KEY = {
    scheme: { flag: 0 },
    raw_bytes: [...Array(32).keys()],
};
const SECP256R1_KEY = {
    scheme: { flag: 2 },
    raw_bytes: [2, ...Array(32).keys()],
};
const AUTHENTICATOR = {
    package: normalizeIotaAddress('0x2'),
    module_name: 'builtin_authenticator_functions',
    function_name: 'builtin_authenticator_v1',
};

function transaction(
    events: { type: string; parsedJson: Record<string, unknown> }[],
    digest = 'DIGEST',
): IotaTransactionBlockResponse {
    return {
        digest,
        timestampMs: '1700000000000',
        events,
    } as unknown as IotaTransactionBlockResponse;
}

describe('entriesForTransaction', () => {
    // A claim creates the account and attaches its key. Two rows against one digest would make a
    // single user action look like two, so it folds to one entry named by the bigger change.
    it('folds a claim into one entry carrying the attached key', () => {
        const entries = entriesForTransaction(
            transaction([
                {
                    type: '0x2::builtin_authenticator_functions::PublicKeyAttached',
                    parsedJson: { account_id: ACCOUNT, public_key: ED25519_KEY },
                },
                {
                    type: '0x2::account::MutableAccountCreated<0x2::smart_account::SmartAccount>',
                    parsedJson: { account_id: ACCOUNT, authenticator: AUTHENTICATOR },
                },
            ]),
            ACCOUNT,
        );

        expect(entries).toHaveLength(1);
        const change = entries[0].change as Extract<
            (typeof entries)[number]['change'],
            { type: 'created' }
        >;
        expect(change.type).toBe('created');
        expect(change.key?.flag()).toBe(0);
    });

    // Rotating back to the built-in authenticator attaches a key in the same transaction. Devnet
    // HJ6QFURvwWmr does exactly this, and showed up as a bare "Key Attached" row.
    it('names an authenticator rotation by the rotation, not by the key it moved', () => {
        const entries = entriesForTransaction(
            transaction([
                {
                    type: '0x2::builtin_authenticator_functions::PublicKeyAttached',
                    parsedJson: { account_id: ACCOUNT, public_key: ED25519_KEY },
                },
                {
                    type: '0x2::account::AuthenticatorFunctionRefV1Rotated<0x2::smart_account::SmartAccount>',
                    parsedJson: { account_id: ACCOUNT, from: AUTHENTICATOR, to: AUTHENTICATOR },
                },
            ]),
            ACCOUNT,
        );

        expect(entries).toHaveLength(1);
        const change = entries[0].change as Extract<
            (typeof entries)[number]['change'],
            { type: 'authenticatorRotated' }
        >;
        expect(change.type).toBe('authenticatorRotated');
        expect(change.key?.flag()).toBe(0);
    });

    // One transaction can touch more than one account, and the node offers no server-side filter
    // for it, so dropping the others is this fold's job.
    it('drops events belonging to another account in the same transaction', () => {
        const entries = entriesForTransaction(
            transaction([
                {
                    type: '0x2::builtin_authenticator_functions::PublicKeyRotated',
                    parsedJson: { account_id: OTHER_ACCOUNT, from: ED25519_KEY, to: SECP256R1_KEY },
                },
                {
                    type: '0x2::builtin_authenticator_functions::PublicKeyRotated',
                    parsedJson: { account_id: ACCOUNT, from: ED25519_KEY, to: SECP256R1_KEY },
                },
            ]),
            ACCOUNT,
        );

        expect(entries).toHaveLength(1);
        expect(entries[0].change.type).toBe('keyRotated');
        const rotated = entries[0].change as Extract<
            (typeof entries)[number]['change'],
            { type: 'keyRotated' }
        >;
        expect(rotated.from?.flag()).toBe(0);
        expect(rotated.to?.flag()).toBe(2);
    });

    // The node serves framework tags short-form, and the 0x2::account events are generic over the
    // account type, so neither spelling may be compared as a string.
    it('matches short-form and long-form tags, and ignores the type argument', () => {
        for (const type of [
            '0x2::account::AuthenticatorFunctionRefV1Rotated<0x2::smart_account::SmartAccount>',
            `${normalizeIotaAddress('0x2')}::account::AuthenticatorFunctionRefV1Rotated<0xabc::custom::Account>`,
        ]) {
            const entries = entriesForTransaction(
                transaction([
                    {
                        type,
                        parsedJson: { account_id: ACCOUNT, from: AUTHENTICATOR, to: AUTHENTICATOR },
                    },
                ]),
                ACCOUNT,
            );

            expect(entries[0]?.change.type).toBe('authenticatorRotated');
        }
    });

    it('ignores unrelated events and transactions with none', () => {
        expect(
            entriesForTransaction(
                transaction([
                    { type: '0x2::coin::CoinCreated', parsedJson: { account_id: ACCOUNT } },
                    { type: '0xabc::other::PublicKeyRotated', parsedJson: { account_id: ACCOUNT } },
                ]),
                ACCOUNT,
            ),
        ).toEqual([]);

        expect(entriesForTransaction(transaction([]), ACCOUNT)).toEqual([]);
    });

    it('reads a key detach, which is what switching to a custom authenticator does', () => {
        const entries = entriesForTransaction(
            transaction([
                {
                    type: '0x2::builtin_authenticator_functions::PublicKeyDetached',
                    parsedJson: { account_id: ACCOUNT, public_key: ED25519_KEY },
                },
            ]),
            ACCOUNT,
        );

        expect(entries[0].change.type).toBe('keyDetached');
        const detached = entries[0].change as Extract<
            (typeof entries)[number]['change'],
            { type: 'keyDetached' }
        >;
        expect(detached.key?.flag()).toBe(0);
    });
});
