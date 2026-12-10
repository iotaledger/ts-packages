// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { AUTHENTICATOR_FIELD_NAME, PUBLIC_KEY_FIELD_NAME } from '@iota/core';
import {
    type DynamicFieldName,
    type IotaClient,
    type IotaObjectResponse,
} from '@iota/iota-sdk/client';

/**
 * A smart account's fields are keyed by empty, non-generic structs, so each is read by name in one
 * call. Searching an arbitrary object id must not page that object's whole dynamic field set.
 *
 * A parent that holds no such field is an ordinary object, not an error, so a miss is `null`.
 */
async function getFieldByName(
    client: IotaClient,
    parentObjectId: string,
    name: DynamicFieldName,
): Promise<IotaObjectResponse | null> {
    try {
        const response = await client.getDynamicFieldObject({
            parentObjectId,
            name,
            options: { showContent: true },
        });

        return response.error ? null : response;
    } catch {
        return null;
    }
}

export function getAuthenticatorField(
    client: IotaClient,
    parentObjectId: string,
): Promise<IotaObjectResponse | null> {
    return getFieldByName(client, parentObjectId, AUTHENTICATOR_FIELD_NAME);
}

export function getPublicKeyField(
    client: IotaClient,
    parentObjectId: string,
): Promise<IotaObjectResponse | null> {
    return getFieldByName(client, parentObjectId, PUBLIC_KEY_FIELD_NAME);
}
