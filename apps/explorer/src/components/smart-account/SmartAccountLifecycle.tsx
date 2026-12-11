// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { InfoBox, InfoBoxStyle, InfoBoxType, Panel, Title } from '@iota/apps-ui-kit';
import { Info, Warning } from '@iota/apps-ui-icons';
import { useCursorPagination } from '@iota/core';
import { Pagination, PlaceholderTable, TableCard } from '~/components/ui';
import { LIFECYCLE_PAGE_SIZE, useSmartAccountLifecycle } from '~/hooks/useSmartAccountLifecycle';
import { generateSmartAccountLifecycleTableColumns } from '~/lib/ui';
import { getInternalPath } from '~/lib/utils';
import { RETENTION_BANNER_TEXT, RETENTION_BANNER_TITLE } from '~/lib/constants';

interface SmartAccountLifecycleProps {
    accountId: string;
}

export function SmartAccountLifecycle({ accountId }: SmartAccountLifecycleProps): JSX.Element {
    const lifecycleQuery = useSmartAccountLifecycle(accountId);
    const { data, isFetching, pagination, isPending, isError } =
        useCursorPagination(lifecycleQuery);

    const tableColumns = generateSmartAccountLifecycleTableColumns();

    const entries = data?.entries ?? [];

    const sawCreation = lifecycleQuery.data?.pages.some((page) => page.hasCreationEntry) ?? false;
    const isTruncated =
        !sawCreation && !lifecycleQuery.hasNextPage && !isPending && !isFetching && !isError;

    return (
        <Panel>
            <Title title="Lifecycle" />
            <div className="flex flex-col gap-md p-md--rs">
                {isTruncated && (
                    <InfoBox
                        title={RETENTION_BANNER_TITLE}
                        supportingText={RETENTION_BANNER_TEXT}
                        icon={<Info />}
                        type={InfoBoxType.Default}
                        style={InfoBoxStyle.Elevated}
                    />
                )}
                {isError ? (
                    <InfoBox
                        title="Error"
                        supportingText="Failed to load the account's lifecycle"
                        icon={<Warning />}
                        type={InfoBoxType.Error}
                        style={InfoBoxStyle.Default}
                    />
                ) : isPending || isFetching || !data ? (
                    <PlaceholderTable
                        rowCount={LIFECYCLE_PAGE_SIZE}
                        rowHeight="16px"
                        colHeadings={tableColumns.map(({ header }) => String(header))}
                    />
                ) : entries.length === 0 ? (
                    // Any transaction that takes the account mutably lands in this query, so a page
                    // can hold none of the events we render. Keep the controls so it can be paged past.
                    <div className="flex flex-col gap-md">
                        <InfoBox
                            title="No lifecycle events found"
                            supportingText={
                                pagination.hasNext
                                    ? 'No creation, claim, key or authenticator changes in this range of transactions. Use Next to scan older ones.'
                                    : 'There are no creation, claim, key or authenticator changes for this account.'
                            }
                            icon={<Info />}
                            type={InfoBoxType.Default}
                            style={InfoBoxStyle.Elevated}
                        />
                        <Pagination {...pagination} />
                    </div>
                ) : (
                    <TableCard
                        data={entries}
                        columns={tableColumns}
                        getRowHref={({ digest }) => getInternalPath('txblock', digest)}
                        paginationOptions={pagination}
                    />
                )}
            </div>
        </Panel>
    );
}
