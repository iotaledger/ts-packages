// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { Badge, BadgeType, TableCellBase, TableCellText, ROW_LINK_PROPS } from '@iota/apps-ui-kit';
import type { ColumnDef } from '@tanstack/react-table';
import { formatDigest } from '@iota/iota-sdk/utils';
import { DateDisplay } from '~/components';
import { TransactionLink } from '~/components/ui';
import { SMART_ACCOUNT_CHANGE_LABELS } from '~/lib/constants';
import { SmartAccountChangeDetails } from '~/components/smart-account/SmartAccountChangeDetails';
import { isOriginChange, type SmartAccountLifecycleEntry } from '~/hooks/useSmartAccountLifecycle';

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
                                // Creating or claiming is the account's origin, so it is the one
                                // row worth picking out; colouring every row would just add noise.
                                type={
                                    isOriginChange(row.original.change)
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
                        <div className="text-neutral-10 dark:text-neutral-92 text-body-md">
                            <SmartAccountChangeDetails change={row.original.change} />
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
