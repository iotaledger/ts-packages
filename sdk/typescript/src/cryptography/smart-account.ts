// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { blake2b } from '@noble/hashes/blake2b';
import { toBase58 } from '@iota/bcs';

import type { PublicKey } from './publickey.js';
import { SIGNATURE_FLAG_TO_SCHEME, SIGNATURE_SCHEME_TO_FLAG } from './signature-scheme.js';

/**
 * The schemes a `SmartAccount` can attach. `MoveAuthenticator` is a valid signature scheme, but it
 * is what an account signs *with*, never what is attached *to* it, so the node never indexes it.
 */
const ATTACHABLE_FLAGS = new Set<number>([
    SIGNATURE_SCHEME_TO_FLAG.ED25519,
    SIGNATURE_SCHEME_TO_FLAG.Secp256k1,
    SIGNATURE_SCHEME_TO_FLAG.Secp256r1,
    SIGNATURE_SCHEME_TO_FLAG.MultiSig,
    SIGNATURE_SCHEME_TO_FLAG.Passkey,
]);

export function isAttachableToSmartAccount(publicKey: PublicKey): boolean {
    return ATTACHABLE_FLAGS.has(publicKey.flag());
}

/**
 * The hash a `SmartAccount`'s public key is indexed under: `blake2b256(scheme flag || raw bytes)`,
 * Base58-encoded. This is what `iotax_getSmartAccounts` takes.
 *
 * It is **not** the key's address. The two coincide for Secp256k1, Secp256r1 and Passkey, and
 * differ for Ed25519, whose address hashes the key without its flag, and for MultiSig, whose
 * address hashes another encoding of the committee.
 *
 * Throws for a scheme that cannot be attached, rather than returning a hash the node never matches.
 */
export function smartAccountKeyId(publicKey: PublicKey): string {
    const flag = publicKey.flag();

    if (!ATTACHABLE_FLAGS.has(flag)) {
        const scheme = SIGNATURE_FLAG_TO_SCHEME[flag as keyof typeof SIGNATURE_FLAG_TO_SCHEME];
        throw new Error(`${scheme ?? `Flag ${flag}`} keys cannot be attached to a SmartAccount`);
    }

    const rawBytes = publicKey.toRawBytes();
    const prefixed = new Uint8Array(rawBytes.length + 1);
    prefixed.set([flag]);
    prefixed.set(rawBytes, 1);

    return toBase58(blake2b(prefixed, { dkLen: 32 }));
}
