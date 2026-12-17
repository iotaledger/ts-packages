// Copyright (c) Mysten Labs, Inc.
// Modifications Copyright (c) 2024 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { Loading, Overlay, ReceiptCard } from '_components';
import { HOME_PATH } from '_components/NavigationStackProvider';
import { useActiveAddress, useUnlockedGuard } from '_hooks';
import { useCallback, useMemo, useState } from 'react';
import { Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Checkmark, Warning } from '@iota/apps-ui-icons';
import { InfoBox, InfoBoxType, InfoBoxStyle } from '@iota/apps-ui-kit';
import type { IotaTransactionBlockResponse } from '@iota/iota-sdk/client';
import { getTransactionAddressRole, useGetTransaction } from '@iota/core';

export function ReceiptPage() {
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const [showModal, setShowModal] = useState(true);
    const activeAddress = useActiveAddress();

    // get tx results from url params
    const transactionId = searchParams.get('txdigest');

    const initialDataFromState = location.state?.response as
        | IotaTransactionBlockResponse
        | undefined;

    const { data, isPending, isError, error } = useGetTransaction(transactionId ?? '', {
        retry: 8,
        initialData: initialDataFromState,
    });

    const navigate = useNavigate();
    const closeReceipt = useCallback(() => {
        navigate(HOME_PATH, { replace: true });
    }, [navigate]);

    const pageTitle = useMemo(() => {
        if (data) {
            const executionStatus = data.effects?.status.status;

            // TODO: Infer out better name:
            const transferName = 'Transaction';

            return `${executionStatus === 'success' ? transferName : 'Transaction Failed'}`;
        }

        return 'Transaction Failed';
    }, [/*activeAddress,*/ data]);

    const isGuardLoading = useUnlockedGuard();

    if (!transactionId || !activeAddress) {
        return <Navigate to="/transactions" replace={true} />;
    }

    // The digest comes from the URL, so the transaction can be any the node will serve.
    const isUnrelated = !!data && getTransactionAddressRole(data, activeAddress) === 'uninvolved';

    return (
        <Loading loading={isPending || isGuardLoading}>
            <Overlay
                showModal={showModal}
                setShowModal={setShowModal}
                title={pageTitle}
                closeOverlay={closeReceipt}
                closeIcon={<Checkmark fill="currentColor" className="text-iota-light h-8 w-8" />}
            >
                {isError ? (
                    <ReceiptMessage
                        type={InfoBoxType.Error}
                        title="Something went wrong"
                        supportingText={error?.message ?? 'An error occurred'}
                    />
                ) : isUnrelated ? (
                    <ReceiptMessage
                        type={InfoBoxType.Warning}
                        title="Transaction not related to this account"
                        supportingText="This transaction does not involve the active account."
                    />
                ) : (
                    data && <ReceiptCard txn={data} activeAddress={activeAddress} />
                )}
            </Overlay>
        </Loading>
    );
}

interface ReceiptMessageProps {
    type: InfoBoxType;
    title: string;
    supportingText: string;
}

function ReceiptMessage({ type, title, supportingText }: ReceiptMessageProps) {
    return (
        <div className="mb-2 flex h-full w-full items-center justify-center p-2">
            <InfoBox
                type={type}
                title={title}
                supportingText={supportingText}
                icon={<Warning />}
                style={InfoBoxStyle.Default}
            />
        </div>
    );
}
