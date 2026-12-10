// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { useIotaClient } from '@iota/dapp-kit';
import { useInfiniteQuery } from '@tanstack/react-query';
import {
    type AuthenticatorReference,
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
import { normalizeIotaAddress, parseStructTag } from '@iota/iota-sdk/utils';

const PAGE_LIMIT = 10;

const FRAMEWORK_ADDRESS = normalizeIotaAddress('0x2');
const ACCOUNT_MODULE = 'account';
const BUILTIN_MODULE = 'builtin_authenticator_functions';

export type SmartAccountLifecycleChange =
    | { type: 'created'; authenticator: AuthenticatorReference | null; key: PublicKey | null }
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
    id: string;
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

/**
 * The node serves framework struct tags short-form (`0x2::...`) and the `0x2::account` events are
 * generic over the account type, so the type argument is ignored and only address, module and name
 * are compared. That also keeps third-party account types a one-line change away.
 */
function matchesEventStruct(type: string, module: string, name: string): boolean {
    try {
        const parsed = parseStructTag(type);
        return (
            normalizeIotaAddress(parsed.address) === FRAMEWORK_ADDRESS &&
            parsed.module === module &&
            parsed.name === name
        );
    } catch {
        return false;
    }
}

function toChange(event: IotaEvent): SmartAccountLifecycleChange | null {
    const json = event.parsedJson as Record<string, unknown> | undefined;
    if (!json) return null;

    if (matchesEventStruct(event.type, ACCOUNT_MODULE, 'MutableAccountCreated')) {
        return {
            type: 'created',
            authenticator: parseAuthenticatorRef(json.authenticator),
            key: null,
        };
    }

    if (matchesEventStruct(event.type, ACCOUNT_MODULE, 'AuthenticatorFunctionRefV1Rotated')) {
        return {
            type: 'authenticatorRotated',
            from: parseAuthenticatorRef(json.from),
            to: parseAuthenticatorRef(json.to),
            key: null,
        };
    }

    if (matchesEventStruct(event.type, BUILTIN_MODULE, 'PublicKeyAttached')) {
        return { type: 'keyAttached', key: parsePublicKey(json.public_key) };
    }

    if (matchesEventStruct(event.type, BUILTIN_MODULE, 'PublicKeyDetached')) {
        return { type: 'keyDetached', key: parsePublicKey(json.public_key) };
    }

    if (matchesEventStruct(event.type, BUILTIN_MODULE, 'PublicKeyRotated')) {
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
export function entriesForTransaction(
    transaction: IotaTransactionBlockResponse,
    accountId: string,
): SmartAccountLifecycleEntry[] {
    const timestampMs = transaction.timestampMs ? Number(transaction.timestampMs) : null;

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

        const change = toChange(event);
        return change ? [change] : [];
    });

    if (!changes.length) return [];

    const movedKey =
        changes.find((change) => change.type === 'keyAttached' || change.type === 'keyDetached')
            ?.key ?? null;

    const created = changes.find((change) => change.type === 'created');
    const authenticatorRotated = changes.find((change) => change.type === 'authenticatorRotated');

    const change: SmartAccountLifecycleChange = created
        ? { ...created, key: movedKey }
        : authenticatorRotated
          ? { ...authenticatorRotated, key: movedKey }
          : changes[0];

    return [{ id: transaction.digest, digest: transaction.digest, timestampMs, change }];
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
                limit: PAGE_LIMIT,
                options: { showEvents: true },
            });

            const entries = response.data.flatMap((transaction) =>
                entriesForTransaction(transaction, normalized!),
            );

            return {
                entries,
                hasCreationEntry: entries.some(({ change }) => change.type === 'created'),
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
    for (const event of transaction.events ?? []) {
        if (!toChange(event)) continue;

        const accountId = (event.parsedJson as Record<string, unknown> | undefined)?.account_id;
        if (typeof accountId !== 'string') continue;

        const [entry] = entriesForTransaction(transaction, normalizeIotaAddress(accountId));
        if (entry) return { accountId: normalizeIotaAddress(accountId), change: entry.change };
    }

    return null;
}
