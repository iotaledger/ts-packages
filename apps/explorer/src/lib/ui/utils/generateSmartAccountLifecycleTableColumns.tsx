// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { Badge, BadgeType, TableCellBase, TableCellText, ROW_LINK_PROPS } from '@iota/apps-ui-kit';
import type { ColumnDef } from '@tanstack/react-table';
import { truncateString, type AuthenticatorReference, isBuiltinAuthenticator } from '@iota/core';
import {
    SIGNATURE_FLAG_TO_SCHEME,
    type PublicKey,
    type SignatureFlag,
} from '@iota/iota-sdk/cryptography';
import { formatAddress, formatDigest, formatType } from '@iota/iota-sdk/utils';
import { DateDisplay } from '~/components';
import { ObjectLink, TransactionLink } from '~/components/ui';
import { SMART_ACCOUNT_CHANGE_LABELS } from '~/lib/constants';
import {
    type SmartAccountLifecycleChange,
    type SmartAccountLifecycleEntry,
} from '~/hooks/useSmartAccountLifecycle';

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

function ChangeDetails({ change }: { change: SmartAccountLifecycleChange }): JSX.Element {
    switch (change.type) {
        case 'created':
            return (
                <span className="flex items-center gap-xxs whitespace-nowrap">
                    <AuthenticatorValue authenticator={change.authenticator} />
                    {change.key && (
                        <>
                            <span className="text-neutral-40 dark:text-neutral-60">&middot;</span>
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
                    <span className="text-neutral-40 dark:text-neutral-60">&rarr;</span>
                    <KeyValue publicKey={change.to} />
                </span>
            );
        case 'authenticatorRotated':
            return (
                <span className="flex items-center gap-xxs whitespace-nowrap">
                    <AuthenticatorValue authenticator={change.from} />
                    <span className="text-neutral-40 dark:text-neutral-60">&rarr;</span>
                    <AuthenticatorValue authenticator={change.to} />
                    {change.key && (
                        <>
                            <span className="text-neutral-40 dark:text-neutral-60">&middot;</span>
                            <KeyValue publicKey={change.key} />
                        </>
                    )}
                </span>
            );
    }
}

export function generateSmartAccountLifecycleTableColumns(): ColumnDef<SmartAccountLifecycleEntry>[] {
    return [
        {
            header: 'Event',
            id: 'event',
            cell({ row }) {
                return (
                    <TableCellBase>
                        <div className="w-max whitespace-nowrap [&_*]:whitespace-nowrap">
                            <Badge
                                // The claim is the account's origin, so it is the one row worth
                                // picking out; colouring every row would just add noise.
                                type={
                                    row.original.change.type === 'created'
                                        ? BadgeType.PrimarySoft
                                        : BadgeType.Neutral
                                }
                                label={SMART_ACCOUNT_CHANGE_LABELS[row.original.change.type]}
                            />
                        </div>
                    </TableCellBase>
                );
            },
        },
        {
            header: 'Details',
            id: 'details',
            cell({ row }) {
                return (
                    <TableCellBase>
                        <div className="text-neutral-10 dark:text-neutral-92 max-w-[420px] truncate text-body-md">
                            <ChangeDetails change={row.original.change} />
                        </div>
                    </TableCellBase>
                );
            },
        },
        {
            header: 'Transaction',
            id: 'digest',
            cell({ row }) {
                return (
                    <TableCellBase>
                        <TransactionLink
                            digest={row.original.digest}
                            label={formatDigest(row.original.digest)}
                            {...ROW_LINK_PROPS}
                        />
                    </TableCellBase>
                );
            },
        },
        {
            header: 'Age',
            id: 'age',
            cell({ row }) {
                const { timestampMs } = row.original;
                return (
                    <TableCellBase>
                        {timestampMs ? (
                            <DateDisplay timestamp={timestampMs} type="table" />
                        ) : (
                            <TableCellText>--</TableCellText>
                        )}
                    </TableCellBase>
                );
            },
        },
    ];
}
