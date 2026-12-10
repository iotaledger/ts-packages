// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { type PublicKey, isAttachableToSmartAccount } from '@iota/iota-sdk/cryptography';
import { publicKeyFromIotaBytes } from '@iota/iota-sdk/verify';

/**
 * Parses the flag-prefixed, base64 public key the explorer prints as "IOTA Public Key".
 *
 * `publicKeyFromIotaBytes` accepts every known flag, including `MoveAuthenticator` (0x07), which is
 * what a smart account signs *with* and is never attached *to* one. Such a key would hash to an id
 * the node never indexes, and search would come back empty with no explanation, so it is rejected
 * here along with anything that is not a public key at all.
 */
export function tryParseSearchablePublicKey(query: string): PublicKey | null {
    try {
        const publicKey = publicKeyFromIotaBytes(query);
        return isAttachableToSmartAccount(publicKey) ? publicKey : null;
    } catch {
        return null;
    }
}
