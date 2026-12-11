// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { type IotaTransactionBlockResponse } from '@iota/iota-sdk/client';
import { normalizeIotaAddress } from '@iota/iota-sdk/utils';

import {
    entryForTransaction,
    isOriginChange,
    lifecycleChangeForTransaction,
    type SmartAccountOrigin,
} from '../useSmartAccountLifecycle';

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

// `build_v1` runs in a ProgrammableTransaction; a claim has its own transaction kind. The events
// are identical, so the kind is the only thing that tells the two origins apart.
function transaction(
    events: { type: string; parsedJson: Record<string, unknown> }[],
    kind: 'ProgrammableTransaction' | 'ClaimAccount' = 'ProgrammableTransaction',
): IotaTransactionBlockResponse {
    return {
        digest: 'DIGEST',
        timestampMs: '1700000000000',
        events,
        transaction: { data: { transaction: { kind } } },
    } as unknown as IotaTransactionBlockResponse;
}

const CREATION_EVENTS = [
    {
        type: '0x2::builtin_authenticator_functions::PublicKeyAttached',
        parsedJson: { account_id: ACCOUNT, public_key: ED25519_KEY },
    },
    {
        type: '0x2::account::MutableAccountCreated<0x2::smart_account::SmartAccount>',
        parsedJson: { account_id: ACCOUNT, authenticator: AUTHENTICATOR },
    },
];

describe('entryForTransaction', () => {
    // A claim creates the account and attaches its key. Two rows against one digest would make a
    // single user action look like two, so it folds to one entry named by the bigger change.
    it('folds a claim into one entry carrying the attached key', () => {
        const entry = entryForTransaction(transaction(CREATION_EVENTS, 'ClaimAccount'), ACCOUNT);

        expect(entry).not.toBeNull();
        const change = entry!.change as Extract<
            NonNullable<typeof entry>['change'],
            { type: SmartAccountOrigin }
        >;
        expect(change.type).toBe('claimed');
        expect(change.key?.flag()).toBe(0);
    });

    // An account built with `build_v1` emits exactly the events a claim does, at a fresh address
    // rather than the sender's. Labelling it "Claimed" told the reader the opposite of the truth.
    // Devnet 3NYMSqrHLyd7VEVse4nmpwGRQkf8v7URti1YEs42y9jS is such a transaction.
    it('names a creation that claimed no address "created"', () => {
        const entry = entryForTransaction(transaction(CREATION_EVENTS), ACCOUNT);

        expect(entry).not.toBeNull();
        const change = entry!.change as Extract<
            NonNullable<typeof entry>['change'],
            { type: SmartAccountOrigin }
        >;
        expect(change.type).toBe('created');
        // The origin is all that differs: the fold still carries the key the transaction attached.
        expect(change.key?.flag()).toBe(0);
    });

    // Both origins are the account coming into existence, so both must earn the highlighted badge
    // and both must satisfy the check that decides whether the history has been paged to its end.
    it('treats both origins as the account coming into existence', () => {
        for (const kind of ['ProgrammableTransaction', 'ClaimAccount'] as const) {
            const entry = entryForTransaction(transaction(CREATION_EVENTS, kind), ACCOUNT);
            expect(isOriginChange(entry!.change)).toBe(true);
        }

        const rotated = entryForTransaction(
            transaction([
                {
                    type: '0x2::builtin_authenticator_functions::PublicKeyRotated',
                    parsedJson: { account_id: ACCOUNT, from: ED25519_KEY, to: SECP256R1_KEY },
                },
            ]),
            ACCOUNT,
        );
        expect(isOriginChange(rotated!.change)).toBe(false);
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

    // The summary line and the lifecycle row read the same transaction, so a claim must not be a
    // claim on one surface and a creation on the other.
    it('carries the origin through to the transaction summary', () => {
        for (const [kind, type] of [
            ['ProgrammableTransaction', 'created'],
            ['ClaimAccount', 'claimed'],
        ] as const) {
            const claim = transaction(CREATION_EVENTS, kind);
            expect(lifecycleChangeForTransaction(claim)?.change.type).toBe(type);
            expect(lifecycleChangeForTransaction(claim)?.change).toEqual(
                entryForTransaction(claim, ACCOUNT)?.change,
            );
        }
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
