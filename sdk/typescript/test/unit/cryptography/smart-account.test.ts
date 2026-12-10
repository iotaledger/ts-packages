// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { fromHex, toHex } from '@iota/bcs';

import { fromBase58 } from '../../../src/utils';
import { Ed25519PublicKey } from '../../../src/keypairs/ed25519';
import { Secp256k1PublicKey } from '../../../src/keypairs/secp256k1';
import { Secp256r1PublicKey } from '../../../src/keypairs/secp256r1';
import { PasskeyPublicKey } from '../../../src/keypairs/passkey';
import { MoveAuthenticatorPublicKey } from '../../../src/keypairs/move-authenticator';
import { MultiSigPublicKey } from '../../../src/multisig/publickey';
import { publicKeyFromIotaBytes } from '../../../src/verify';
import { smartAccountKeyId, isAttachableToSmartAccount } from '../../../src/cryptography';

// Pinned in the node at crates/iota-core/src/unit_tests/rpc_indexes_tests.rs, so these assert that
// the SDK hashes a key exactly as the network indexes it.
const ED25519_PK = 'cc62332e34bb2d5cd69f60efbb2a36cb916c7eb458301ea36636c4dbb012bd88';
const SECP256K1_PK = '02337cca2171fdbfcfd657fa59881f46269f1e590b5ffab6023686c7ad2ecc2c1c';
const SECP256R1_PK = '0227322b3a891a0a280d6bc1fb2cbb23d28f54906fd6407f5f741f6def5762609a';

function keyIdHex(publicKey: Parameters<typeof smartAccountKeyId>[0]): string {
    return toHex(fromBase58(smartAccountKeyId(publicKey)));
}

describe('smartAccountKeyId', () => {
    it('matches the node for each attachable scheme', () => {
        expect(keyIdHex(new Ed25519PublicKey(fromHex(ED25519_PK)))).toBe(
            '43541042c153e0e498a08a8db868f1614c9366694fa730bd8a07fc5d7c931f0d',
        );
        expect(keyIdHex(new Secp256k1PublicKey(fromHex(SECP256K1_PK)))).toBe(
            '2fecbdf2652b089c64d127158d388621fdbbd156533fbcca5a0082aa0d2939fa',
        );
        expect(keyIdHex(new Secp256r1PublicKey(fromHex(SECP256R1_PK)))).toBe(
            '318f591092f10b67a81963954fb9539ea3919444417726be4e1b95ce44fe2fc0',
        );
        expect(keyIdHex(new PasskeyPublicKey(fromHex(SECP256R1_PK)))).toBe(
            'a2f90cd2552d45ab5ba157dacf19597e2018108c6a80e4d7a4a5680d1542a7e8',
        );
    });

    // The key id is not the address. Anyone "simplifying" this into toIotaAddress() passes for
    // Secp256r1 and silently breaks Ed25519, so both directions are pinned.
    it('equals the address for Secp256r1 and differs for Ed25519', () => {
        const secp256r1 = new Secp256r1PublicKey(fromHex(SECP256R1_PK));
        expect(`0x${keyIdHex(secp256r1)}`).toBe(secp256r1.toIotaAddress());

        const ed25519 = new Ed25519PublicKey(fromHex(ED25519_PK));
        expect(`0x${keyIdHex(ed25519)}`).not.toBe(ed25519.toIotaAddress());
    });

    it('refuses a MoveAuthenticator key, which the network never indexes', () => {
        const moveAuthenticator = new MoveAuthenticatorPublicKey(
            '0x0000000000000000000000000000000000000000000000000000000000000002',
        );

        expect(isAttachableToSmartAccount(moveAuthenticator)).toBe(false);
        expect(() => smartAccountKeyId(moveAuthenticator)).toThrow(
            /cannot be attached to a SmartAccount/,
        );
    });
});

describe('MultiSig keys', () => {
    const multiSig = MultiSigPublicKey.fromPublicKeys({
        threshold: 1,
        publicKeys: [
            { publicKey: new Secp256k1PublicKey(fromHex(SECP256K1_PK)), weight: 1 },
            { publicKey: new Secp256r1PublicKey(fromHex(SECP256R1_PK)), weight: 1 },
        ],
    });

    it('is attachable', () => {
        expect(isAttachableToSmartAccount(multiSig)).toBe(true);
    });

    // The only scheme whose raw bytes are a BCS committee rather than a fixed-width key. The id is
    // taken over those bytes, so a lossy round trip through the flag-prefixed form would silently
    // produce a different id than the node's. The hash itself is pinned by the vectors above.
    it('survives the flag-prefixed round trip byte for byte', () => {
        const restored = publicKeyFromIotaBytes(multiSig.toIotaPublicKey());

        expect(restored.toRawBytes()).toEqual(multiSig.toRawBytes());
        expect(smartAccountKeyId(restored)).toBe(smartAccountKeyId(multiSig));
    });

    // A MultiSig address is not its key id, so searching by key is the only way back to the account.
    it('has a key id distinct from its address', () => {
        expect(smartAccountKeyId(multiSig)).not.toBe(multiSig.toIotaAddress());
    });
});
