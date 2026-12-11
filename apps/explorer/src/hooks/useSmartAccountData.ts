// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { useIotaClient } from '@iota/dapp-kit';
import { useQuery } from '@tanstack/react-query';
import {
    type AuthenticatorReference,
    extractAuthenticatorRef,
    extractPublicKey,
    isSmartAccountAuthenticatorField,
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
 * Each field is its own query, so the address page's redirect check and the account page's full
 * read share one cache entry for the authenticator rather than fetching it twice.
 */
function useAuthenticatorField(accountId?: string | null) {
    const client = useIotaClient();
    const parentObjectId = normalizeAccountId(accountId);

    return useQuery({
        queryKey: ['smart-account-authenticator-field', parentObjectId, client],
        queryFn: () => getAuthenticatorField(client, parentObjectId!),
        enabled: !!parentObjectId,
    });
}

function usePublicKeyField(accountId?: string | null) {
    const client = useIotaClient();
    const parentObjectId = normalizeAccountId(accountId);

    return useQuery({
        queryKey: ['smart-account-public-key-field', parentObjectId, client],
        queryFn: () => getPublicKeyField(client, parentObjectId!),
        enabled: !!parentObjectId,
    });
}

/**
 * The address and object pages only need to know whether to redirect, and they block their render
 * on the answer, so they read the one field that decides it rather than the account's whole payload.
 */
export function useIsSmartAccount(accountId?: string | null): {
    isSmartAccount: boolean;
    isPending: boolean;
} {
    const { data, isPending } = useAuthenticatorField(accountId);

    return { isSmartAccount: isSmartAccountAuthenticatorField(data ?? undefined), isPending };
}

export function useSmartAccountData(accountId?: string | null): UseSmartAccountDataResult {
    const authenticatorField = useAuthenticatorField(accountId);
    // A custom authenticator has no attached key, so a missing key field is expected.
    const publicKeyField = usePublicKeyField(accountId);

    return {
        isSmartAccount: isSmartAccountAuthenticatorField(authenticatorField.data ?? undefined),
        authenticator: extractAuthenticatorRef(authenticatorField.data ?? undefined),
        publicKey: extractPublicKey(publicKeyField.data ?? undefined),
        isPending: authenticatorField.isPending || publicKeyField.isPending,
        isError: authenticatorField.isError || publicKeyField.isError,
    };
}
