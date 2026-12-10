// Copyright (c) Mysten Labs, Inc.
// Modifications Copyright (c) 2024 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import {
    type ProgrammableTransaction,
    type IotaTransactionBlockResponse,
} from '@iota/iota-sdk/client';
import { ProgrammableTransactionCard } from '~/pages/transaction-result/programmable-transaction-view/ProgrammableTransactionCard';
import { PtbHighlightProvider } from '~/pages/transaction-result/programmable-transaction-view/PtbHighlight';
import { Events } from '~/pages/transaction-result/Events';
import { ClaimAccountView } from '~/pages/transaction-result/ClaimAccountView';
import { PAGE_SECTION_SCROLL_MARGIN } from '~/components/ui';
import { PageSection } from './pageSections';

interface TransactionDataProps {
    transaction: IotaTransactionBlockResponse;
}

export function TransactionData({ transaction }: TransactionDataProps): JSX.Element {
    const transactionKind = transaction.transaction?.data.transaction;

    const isProgrammableTransaction = transactionKind?.kind === 'ProgrammableTransaction';

    const programmableTxn = transaction.transaction!.data.transaction as ProgrammableTransaction;
    const hasEvents = !!transaction.events?.length;
    const sender = transaction.transaction?.data.sender;

    return (
        <div className="flex w-full flex-col gap-3 md:gap-6">
            {isProgrammableTransaction && (
                <PtbHighlightProvider>
                    <div id={PageSection.ProgrammableTx} className={PAGE_SECTION_SCROLL_MARGIN}>
                        <ProgrammableTransactionCard
                            inputs={programmableTxn.inputs}
                            transactions={programmableTxn.transactions}
                        />
                    </div>
                </PtbHighlightProvider>
            )}
            {transactionKind?.kind === 'ClaimAccount' && sender && (
                <div id={PageSection.ClaimAccount} className={PAGE_SECTION_SCROLL_MARGIN}>
                    <ClaimAccountView accountKind={transactionKind.account_kind} sender={sender} />
                </div>
            )}
            {hasEvents && (
                <div id={PageSection.Events} className={PAGE_SECTION_SCROLL_MARGIN}>
                    <Events events={transaction.events!} />
                </div>
            )}
        </div>
    );
}
