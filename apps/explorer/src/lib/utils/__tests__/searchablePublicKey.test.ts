// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { Ed25519Keypair } from '@iota/iota-sdk/keypairs/ed25519';
import { Secp256r1Keypair } from '@iota/iota-sdk/keypairs/secp256r1';
import { MoveAuthenticatorPublicKey } from '@iota/iota-sdk/keypairs/move-authenticator';
import { toBase64 } from '@iota/iota-sdk/utils';

import { tryParseSearchablePublicKey } from '../searchablePublicKey';

describe('tryParseSearchablePublicKey', () => {
    it('accepts the flag-prefixed public keys the explorer prints', () => {
        for (const publicKey of [
            new Ed25519Keypair().getPublicKey(),
            new Secp256r1Keypair().getPublicKey(),
        ]) {
            const parsed = tryParseSearchablePublicKey(publicKey.toIotaPublicKey());
            expect(parsed?.toIotaAddress()).toBe(publicKey.toIotaAddress());
        }
    });

    // MoveAuthenticator is what a smart account signs *with*, never what is attached *to* one, so
    // it hashes to an id the node never indexes and search would come back empty with no reason.
    it('rejects a MoveAuthenticator key, whose flag is known but never indexed', () => {
        const publicKey = new MoveAuthenticatorPublicKey(
            '0x0000000000000000000000000000000000000000000000000000000000000002',
        );

        expect(tryParseSearchablePublicKey(publicKey.toIotaPublicKey())).toBeNull();
    });

    it('rejects an unknown flag', () => {
        const raw = new Ed25519Keypair().getPublicKey().toRawBytes();
        expect(tryParseSearchablePublicKey(toBase64(Uint8Array.from([0x42, ...raw])))).toBeNull();
    });

    it('rejects a known flag with the wrong length', () => {
        expect(tryParseSearchablePublicKey(toBase64(Uint8Array.from([0x00, 1, 2, 3])))).toBeNull();
    });

    it('rejects things that are not public keys at all', () => {
        const address = new Ed25519Keypair().getPublicKey().toIotaAddress();

        expect(tryParseSearchablePublicKey(address)).toBeNull();
        expect(tryParseSearchablePublicKey('')).toBeNull();
        expect(tryParseSearchablePublicKey('not base64 !!')).toBeNull();
    });

    // Base58's alphabet is a subset of base64's, so a 44 character digest decodes to 33 bytes and,
    // when the first is a scheme flag, parses as a key. The overlap cannot be screened out here, so
    // this pins that the branch is allowed to fire: the node then returns no accounts and the
    // search yields nothing. Asserting such a string is rejected would only be asserting luck.
    it('accepts anything that decodes to a key, and leaves the rest to the node', () => {
        const key = new Ed25519Keypair().getPublicKey().toIotaPublicKey();

        expect(key).toHaveLength(44);
        expect(tryParseSearchablePublicKey(key)).not.toBeNull();
    });
});
