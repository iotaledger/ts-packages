// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { useIotaClient } from '@iota/dapp-kit';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
    type AuthenticatorReference,
    isFrameworkStruct,
    normalizeAccountId,
    parseAuthenticatorRef,
    parsePublicKey,
} from '@iota/core';
import { type PublicKey } from '@iota/iota-sdk/cryptography';
import {
    type IotaEvent,
    type IotaTransactionBlockResponse,
    type PaginatedTransactionResponse,
} from '@iota/iota-sdk/client';
import { normalizeIotaAddress } from '@iota/iota-sdk/utils';

export const LIFECYCLE_PAGE_SIZE = 10;

const ACCOUNT_MODULE = 'account';
const BUILTIN_MODULE = 'builtin_authenticator_functions';

/**
 * Both ways of getting a smart account emit the same `MutableAccountCreated` event: `build_v1`
 * creates one at a fresh address, and a `ClaimAccount` transaction turns the sender's existing
 * address into one. Only the transaction kind tells them apart, and the distinction is the first
 * thing a reader wants, so the origin is two named changes rather than one with a flag.
 */
export type SmartAccountOrigin = 'created' | 'claimed';

export type SmartAccountLifecycleChange =
    | {
          type: SmartAccountOrigin;
          authenticator: AuthenticatorReference | null;
          key: PublicKey | null;
      }
    | {
          type: 'authenticatorRotated';
          from: AuthenticatorReference | null;
          to: AuthenticatorReference | null;
          // Rotating to the built-in authenticator attaches a key; rotating away detaches one.
          key: PublicKey | null;
      }
    | { type: 'keyAttached'; key: PublicKey | null }
    | { type: 'keyDetached'; key: PublicKey | null }
    | {
          type: 'keyRotated';
          from: PublicKey | null;
          to: PublicKey | null;
      };

export type SmartAccountLifecycleEntry = {
    digest: string;
    timestampMs: number | null;
    change: SmartAccountLifecycleChange;
};

export type SmartAccountLifecyclePage = {
    entries: SmartAccountLifecycleEntry[];
    hasCreationEntry: boolean;
    nextCursor: string | null;
    hasNextPage: boolean;
};

export function isOriginChange(
    change: SmartAccountLifecycleChange,
): change is Extract<SmartAccountLifecycleChange, { type: SmartAccountOrigin }> {
    return change.type === 'created' || change.type === 'claimed';
}

function isClaimTransaction(transaction: IotaTransactionBlockResponse): boolean {
    return transaction.transaction?.data.transaction.kind === 'ClaimAccount';
}

function toChange(
    event: IotaEvent,
    origin: SmartAccountOrigin,
): SmartAccountLifecycleChange | null {
    const json = event.parsedJson as Record<string, unknown> | undefined;
    if (!json) return null;

    if (isFrameworkStruct(event.type, ACCOUNT_MODULE, 'MutableAccountCreated')) {
        return {
            type: origin,
            authenticator: parseAuthenticatorRef(json.authenticator),
            key: null,
        };
    }

    if (isFrameworkStruct(event.type, ACCOUNT_MODULE, 'AuthenticatorFunctionRefV1Rotated')) {
        return {
            type: 'authenticatorRotated',
            from: parseAuthenticatorRef(json.from),
            to: parseAuthenticatorRef(json.to),
            key: null,
        };
    }

    if (isFrameworkStruct(event.type, BUILTIN_MODULE, 'PublicKeyAttached')) {
        return { type: 'keyAttached', key: parsePublicKey(json.public_key) };
    }

    if (isFrameworkStruct(event.type, BUILTIN_MODULE, 'PublicKeyDetached')) {
        return { type: 'keyDetached', key: parsePublicKey(json.public_key) };
    }

    if (isFrameworkStruct(event.type, BUILTIN_MODULE, 'PublicKeyRotated')) {
        return {
            type: 'keyRotated',
            from: parsePublicKey(json.from),
            to: parsePublicKey(json.to),
        };
    }

    return null;
}

/**
 * A single user action emits more than one event: a claim creates the account *and* attaches a key,
 * and rotating the authenticator attaches or detaches one. Rendering a row per event would make one
 * action look like several, so a transaction folds to at most one entry, named by the most
 * significant change it made, with the key it moved carried alongside.
 */
export function entryForTransaction(
    transaction: IotaTransactionBlockResponse,
    accountId: string,
): SmartAccountLifecycleEntry | null {
    const timestampMs = transaction.timestampMs ? Number(transaction.timestampMs) : null;
    const origin: SmartAccountOrigin = isClaimTransaction(transaction) ? 'claimed' : 'created';

    const changes = (transaction.events ?? []).flatMap((event) => {
        const eventAccountId = (event.parsedJson as Record<string, unknown> | undefined)
            ?.account_id;
        // One transaction can touch more than one account.
        if (
            typeof eventAccountId !== 'string' ||
            normalizeIotaAddress(eventAccountId) !== accountId
        ) {
            return [];
        }

        const change = toChange(event, origin);
        return change ? [change] : [];
    });

    if (!changes.length) return null;

    const movedKey =
        changes.find((change) => change.type === 'keyAttached' || change.type === 'keyDetached')
            ?.key ?? null;

    const originChange = changes.find(isOriginChange);
    const authenticatorRotated = changes.find((change) => change.type === 'authenticatorRotated');

    const change: SmartAccountLifecycleChange = originChange
        ? { ...originChange, key: movedKey }
        : authenticatorRotated
          ? { ...authenticatorRotated, key: movedKey }
          : changes[0];

    return { digest: transaction.digest, timestampMs, change };
}

/**
 * Every lifecycle mutator takes the account as a mutable shared input, while authenticating a
 * transaction takes it as an immutable one, so `ChangedObject` returns what happened *to* the
 * account and not what it merely signed.
 */
export function useSmartAccountLifecycle(accountId?: string | null) {
    const client = useIotaClient();
    const normalized = normalizeAccountId(accountId);

    return useInfiniteQuery<SmartAccountLifecyclePage, Error>({
        queryKey: ['smart-account-lifecycle', normalized],
        initialPageParam: null as string | null,
        staleTime: 10_000,
        retry: false,
        queryFn: async ({ pageParam }): Promise<SmartAccountLifecyclePage> => {
            const response: PaginatedTransactionResponse = await client.queryTransactionBlocks({
                filter: { ChangedObject: normalized! },
                order: 'descending',
                cursor: pageParam as string | null,
                limit: LIFECYCLE_PAGE_SIZE,
                // The kind is what separates a claim from a creation: both emit the same event.
                options: { showEvents: true, showInput: true },
            });

            const entries = response.data.flatMap(
                (transaction) => entryForTransaction(transaction, normalized!) ?? [],
            );

            return {
                entries,
                hasCreationEntry: entries.some(({ change }) => isOriginChange(change)),
                nextCursor: response.nextCursor ?? null,
                hasNextPage: response.hasNextPage,
            };
        },
        getNextPageParam: (lastPage) => (lastPage.hasNextPage ? lastPage.nextCursor : null),
        enabled: !!normalized,
    });
}

/**
 * The lifecycle action a transaction performed, for the transaction page, which summarises one
 * transaction rather than one account's history. It goes through the same fold as the lifecycle
 * table, so the two surfaces cannot name the same transaction differently.
 */
export function lifecycleChangeForTransaction(
    transaction: IotaTransactionBlockResponse,
): { accountId: string; change: SmartAccountLifecycleChange } | null {
    const origin: SmartAccountOrigin = isClaimTransaction(transaction) ? 'claimed' : 'created';

    for (const event of transaction.events ?? []) {
        if (!toChange(event, origin)) continue;

        const accountId = (event.parsedJson as Record<string, unknown> | undefined)?.account_id;
        if (typeof accountId !== 'string') continue;

        const entry = entryForTransaction(transaction, normalizeIotaAddress(accountId));
        if (entry) return { accountId: normalizeIotaAddress(accountId), change: entry.change };
    }

    return null;
}
