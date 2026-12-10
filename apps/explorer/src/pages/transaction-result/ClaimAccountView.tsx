// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { Divider, KeyValueInfo, Panel, Title } from '@iota/apps-ui-kit';
import { type IotaAccountClaimKind } from '@iota/iota-sdk/client';
import {
    SIGNATURE_FLAG_TO_SCHEME,
    type SignatureFlag,
    smartAccountKeyId,
} from '@iota/iota-sdk/cryptography';
import { fromBase64, toBase64 } from '@iota/iota-sdk/utils';
import { publicKeyFromIotaBytes } from '@iota/iota-sdk/verify';
import { AddressLink } from '~/components/ui';
import { onCopySuccess } from '~/lib/utils';

/** A MultiSig key's raw bytes are a BCS committee, which may not parse; the id is then omitted. */
function tryKeyId(iotaPublicKey: string): string | null {
    try {
        return smartAccountKeyId(publicKeyFromIotaBytes(iotaPublicKey));
    } catch {
        return null;
    }
}

interface ClaimAccountViewProps {
    accountKind: IotaAccountClaimKind;
    sender: string;
}

/**
 * The claimed address is also the new account's object id. `public_key_raw_bytes` arrives Base64
 * encoded and carries no scheme flag, so the flag is prepended to show the same value the rest of
 * the explorer prints for a public key.
 */
export function ClaimAccountView({ accountKind, sender }: ClaimAccountViewProps): JSX.Element {
    const flag = accountKind.public_key_scheme;
    const scheme = SIGNATURE_FLAG_TO_SCHEME[flag as SignatureFlag];
    const rawBytes = fromBase64(accountKind.public_key_raw_bytes);
    const iotaPublicKey = toBase64(Uint8Array.from([flag, ...rawBytes]));
    const keyId = tryKeyId(iotaPublicKey);

    return (
        <Panel>
            <Title title="Claim" />
            <Divider />
            <div className="flex flex-col gap-sm p-md--rs">
                <KeyValueInfo
                    keyText="Claimed Address"
                    value={<AddressLink address={sender} />}
                    tooltipText="The claimed address. The smart account object created here has this same value as its id."
                    isTruncated
                    fullwidth
                />
                <KeyValueInfo keyText="Account Kind" value="Smart Account" fullwidth />
                <KeyValueInfo keyText="Key Scheme" value={scheme ?? `Flag ${flag}`} fullwidth />
                <KeyValueInfo
                    keyText={scheme === 'MultiSig' ? 'MultiSig Public Key' : 'Public Key'}
                    value={iotaPublicKey}
                    copyText={iotaPublicKey}
                    onCopySuccess={onCopySuccess}
                    isTruncated
                    fullwidth
                />
                {keyId && (
                    <KeyValueInfo
                        keyText="Key ID"
                        value={keyId}
                        copyText={keyId}
                        onCopySuccess={onCopySuccess}
                        tooltipText="The hash the network indexes this key under. Search it to find every account it controls."
                        isTruncated
                        fullwidth
                    />
                )}
            </div>
        </Panel>
    );
}
