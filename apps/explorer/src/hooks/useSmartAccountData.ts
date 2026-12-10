// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { useIotaClient } from '@iota/dapp-kit';
import { useQuery } from '@tanstack/react-query';
import {
    type AuthenticatorReference,
    extractAuthenticatorRef,
    extractPublicKey,
    normalizeAccountId,
} from '@iota/core';
import { type PublicKey } from '@iota/iota-sdk/cryptography';
import { getAuthenticatorField, getPublicKeyField } from '~/lib/utils';

type UseSmartAccountDataResult = {
    isSmartAccount: boolean;
    authenticator: AuthenticatorReference | null;
    publicKey: PublicKey | null;
    isPending: boolean;
    isError: boolean;
};

/**
 * The address page only needs to know whether to redirect, and it blocks its render on the answer,
 * so it reads the one field that decides it rather than the account's whole payload.
 */
export function useIsSmartAccount(accountId?: string | null): {
    isSmartAccount: boolean;
    isPending: boolean;
} {
    const client = useIotaClient();
    const parentObjectId = normalizeAccountId(accountId);

    const { data, isPending } = useQuery({
        queryKey: ['is-smart-account', parentObjectId, client],
        queryFn: async () => !!(await getAuthenticatorField(client, parentObjectId!)),
        enabled: !!parentObjectId,
    });

    return { isSmartAccount: data ?? false, isPending };
}

export function useSmartAccountData(accountId?: string | null): UseSmartAccountDataResult {
    const client = useIotaClient();
    const parentObjectId = normalizeAccountId(accountId);

    const { data, isPending, isError } = useQuery({
        queryKey: ['smart-account-data', parentObjectId, client],
        queryFn: async () => {
            // A custom authenticator has no attached key, so a missing key field is expected.
            const [authenticatorField, publicKeyField] = await Promise.all([
                getAuthenticatorField(client, parentObjectId!),
                getPublicKeyField(client, parentObjectId!),
            ]);

            return {
                isSmartAccount: !!authenticatorField,
                authenticator: extractAuthenticatorRef(authenticatorField ?? undefined),
                publicKey: extractPublicKey(publicKeyField ?? undefined),
            };
        },
        enabled: !!parentObjectId,
    });

    return {
        isSmartAccount: data?.isSmartAccount ?? false,
        authenticator: data?.authenticator ?? null,
        publicKey: data?.publicKey ?? null,
        isPending,
        isError,
    };
}
