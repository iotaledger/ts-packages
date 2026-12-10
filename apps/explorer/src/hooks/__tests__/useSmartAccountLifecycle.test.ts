// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { type IotaTransactionBlockResponse } from '@iota/iota-sdk/client';
import { normalizeIotaAddress } from '@iota/iota-sdk/utils';

import { entryForTransaction, lifecycleChangeForTransaction } from '../useSmartAccountLifecycle';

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

describe('entryForTransaction', () => {
    // A claim creates the account and attaches its key. Two rows against one digest would make a
    // single user action look like two, so it folds to one entry named by the bigger change.
    it('folds a claim into one entry carrying the attached key', () => {
        const entry = entryForTransaction(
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

        expect(entry).not.toBeNull();
        const change = entry!.change as Extract<
            NonNullable<typeof entry>['change'],
            { type: 'created' }
        >;
        expect(change.type).toBe('created');
        expect(change.key?.flag()).toBe(0);
    });

    // Rotating back to the built-in authenticator attaches a key in the same transaction. Devnet
    // HJ6QFURvwWmr does exactly this, and showed up as a bare "Key Attached" row.
    it('names an authenticator rotation by the rotation, not by the key it moved', () => {
        const entry = entryForTransaction(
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

        expect(entry).not.toBeNull();
        const change = entry!.change as Extract<
            NonNullable<typeof entry>['change'],
            { type: 'authenticatorRotated' }
        >;
        expect(change.type).toBe('authenticatorRotated');
        expect(change.key?.flag()).toBe(0);
    });

    // One transaction can touch more than one account, and the node offers no server-side filter
    // for it, so dropping the others is this fold's job.
    it('drops events belonging to another account in the same transaction', () => {
        const entry = entryForTransaction(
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

        expect(entry).not.toBeNull();
        expect(entry!.change.type).toBe('keyRotated');
        const rotated = entry!.change as Extract<
            NonNullable<typeof entry>['change'],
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
            const entry = entryForTransaction(
                transaction([
                    {
                        type,
                        parsedJson: { account_id: ACCOUNT, from: AUTHENTICATOR, to: AUTHENTICATOR },
                    },
                ]),
                ACCOUNT,
            );

            expect(entry?.change.type).toBe('authenticatorRotated');
        }
    });

    it('ignores unrelated events and transactions with none', () => {
        expect(
            entryForTransaction(
                transaction([
                    { type: '0x2::coin::CoinCreated', parsedJson: { account_id: ACCOUNT } },
                    { type: '0xabc::other::PublicKeyRotated', parsedJson: { account_id: ACCOUNT } },
                ]),
                ACCOUNT,
            ),
        ).toBeNull();

        expect(entryForTransaction(transaction([]), ACCOUNT)).toBeNull();
    });

    it('reads a key detach, which is what switching to a custom authenticator does', () => {
        const entry = entryForTransaction(
            transaction([
                {
                    type: '0x2::builtin_authenticator_functions::PublicKeyDetached',
                    parsedJson: { account_id: ACCOUNT, public_key: ED25519_KEY },
                },
            ]),
            ACCOUNT,
        );

        expect(entry!.change.type).toBe('keyDetached');
        const detached = entry!.change as Extract<
            NonNullable<typeof entry>['change'],
            { type: 'keyDetached' }
        >;
        expect(detached.key?.flag()).toBe(0);
    });
});

// The transaction page and the lifecycle table must never name the same transaction differently.
// That guarantee is this function going through the same fold, so it is pinned here.
describe('lifecycleChangeForTransaction', () => {
    const rotation = transaction([
        {
            type: '0x2::builtin_authenticator_functions::PublicKeyAttached',
            parsedJson: { account_id: ACCOUNT, public_key: ED25519_KEY },
        },
        {
            type: '0x2::account::AuthenticatorFunctionRefV1Rotated<0x2::smart_account::SmartAccount>',
            parsedJson: { account_id: ACCOUNT, from: AUTHENTICATOR, to: AUTHENTICATOR },
        },
    ]);

    it('agrees with the lifecycle row for the same transaction', () => {
        const summary = lifecycleChangeForTransaction(rotation);

        expect(summary?.change).toEqual(entryForTransaction(rotation, ACCOUNT)?.change);
        expect(summary?.accountId).toBe(ACCOUNT);
    });

    // The transaction page has no account in hand, so it must find one in the events itself.
    it('reports the account the events belong to', () => {
        expect(lifecycleChangeForTransaction(rotation)?.accountId).toBe(ACCOUNT);
    });

    it('returns null for a transaction with no lifecycle events', () => {
        expect(
            lifecycleChangeForTransaction(
                transaction([
                    { type: '0x2::coin::CoinCreated', parsedJson: { account_id: ACCOUNT } },
                ]),
            ),
        ).toBeNull();
        expect(lifecycleChangeForTransaction(transaction([]))).toBeNull();
    });

    // An event whose account_id is missing must not stop a later, well-formed one being found.
    it('skips a malformed event and keeps looking', () => {
        const change = lifecycleChangeForTransaction(
            transaction([
                {
                    type: '0x2::builtin_authenticator_functions::PublicKeyAttached',
                    parsedJson: { public_key: ED25519_KEY },
                },
                {
                    type: '0x2::builtin_authenticator_functions::PublicKeyRotated',
                    parsedJson: { account_id: ACCOUNT, from: ED25519_KEY, to: SECP256R1_KEY },
                },
            ]),
        );

        expect(change?.change.type).toBe('keyRotated');
        expect(change?.accountId).toBe(ACCOUNT);
    });
});
