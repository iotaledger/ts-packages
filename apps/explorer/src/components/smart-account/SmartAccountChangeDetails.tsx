// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { type AuthenticatorReference, isBuiltinAuthenticator, truncateString } from '@iota/core';
import {
    SIGNATURE_FLAG_TO_SCHEME,
    type PublicKey,
    type SignatureFlag,
} from '@iota/iota-sdk/cryptography';
import { formatAddress, formatType } from '@iota/iota-sdk/utils';
import { ObjectLink } from '~/components/ui';
import { type SmartAccountLifecycleChange } from '~/hooks/useSmartAccountLifecycle';

function KeyValue({ publicKey }: { publicKey: PublicKey | null }): JSX.Element {
    if (!publicKey) return <span className="text-neutral-40 dark:text-neutral-60">none</span>;

    const encoded = publicKey.toIotaPublicKey();
    return (
        <span title={encoded}>
            {SIGNATURE_FLAG_TO_SCHEME[publicKey.flag() as SignatureFlag]}{' '}
            {truncateString(encoded, 20, 8)}
        </span>
    );
}

/**
 * The built-in authenticator's full path is long and identical on most rows, so it is named rather
 * than printed. A custom one is still a link, shortened to its package.
 */
function AuthenticatorValue({
    authenticator,
}: {
    authenticator: AuthenticatorReference | null;
}): JSX.Element {
    if (isBuiltinAuthenticator(authenticator)) return <span>Built-in</span>;

    if (!authenticator?.target || !authenticator.packageId)
        return <span className="text-neutral-40 dark:text-neutral-60">unknown</span>;

    return (
        <ObjectLink
            objectId={authenticator.packageId}
            label={formatAddress(authenticator.packageId)}
            title={formatType(authenticator.target)}
        />
    );
}

function Separator({ children }: { children: string }): JSX.Element {
    return <span className="text-neutral-40 dark:text-neutral-60">{children}</span>;
}

/**
 * What a lifecycle change actually did, shared by the lifecycle table and the transaction summary
 * so that reading a row and then opening the transaction tells the same story.
 */
export function SmartAccountChangeDetails({
    change,
}: {
    change: SmartAccountLifecycleChange;
}): JSX.Element {
    switch (change.type) {
        case 'created':
        case 'claimed':
            return (
                <span className="flex items-center gap-xxs whitespace-nowrap">
                    <AuthenticatorValue authenticator={change.authenticator} />
                    {change.key && (
                        <>
                            <Separator>&middot;</Separator>
                            <KeyValue publicKey={change.key} />
                        </>
                    )}
                </span>
            );
        case 'keyAttached':
        case 'keyDetached':
            return <KeyValue publicKey={change.key} />;
        case 'keyRotated':
            return (
                <span className="flex items-center gap-xxs whitespace-nowrap">
                    <KeyValue publicKey={change.from} />
                    <Separator>&rarr;</Separator>
                    <KeyValue publicKey={change.to} />
                </span>
            );
        case 'authenticatorRotated':
            return (
                <span className="flex items-center gap-xxs whitespace-nowrap">
                    <AuthenticatorValue authenticator={change.from} />
                    <Separator>&rarr;</Separator>
                    <AuthenticatorValue authenticator={change.to} />
                    {change.key && (
                        <>
                            <Separator>&middot;</Separator>
                            <KeyValue publicKey={change.key} />
                        </>
                    )}
                </span>
            );
    }
}
