// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it, vi } from 'vitest';
import { type IotaClient } from '@iota/iota-sdk/client';
import { AUTHENTICATOR_FIELD_NAME } from '@iota/core';
import { getAuthenticatorField, getPublicKeyField } from '../smartAccountFields';

function clientReturning(response: unknown, spy = vi.fn()): IotaClient {
    spy.mockResolvedValue(response);
    return { getDynamicFieldObject: spy } as unknown as IotaClient;
}

describe('smart account field lookups', () => {
    // The whole point of looking up by name: searching an arbitrary object id must cost one call,
    // not a walk over that object's dynamic fields.
    it('reads the field in a single request, keyed by the exact field name', async () => {
        const spy = vi.fn();
        const client = clientReturning({ data: { objectId: '0xfield' } }, spy);

        await getAuthenticatorField(client, '0xaccount');

        expect(spy).toHaveBeenCalledTimes(1);
        expect(spy).toHaveBeenCalledWith(
            expect.objectContaining({
                parentObjectId: '0xaccount',
                name: AUTHENTICATOR_FIELD_NAME,
            }),
        );
    });

    it('asks for the public key field under its own name', async () => {
        const spy = vi.fn();

        await getPublicKeyField(clientReturning({ data: {} }, spy), '0xaccount');

        expect(spy.mock.calls[0][0].name.type).toMatch(
            /::builtin_authenticator_functions::PublicKeyFieldName$/,
        );
    });

    // An ordinary object simply has no such field. That is a miss, not a failure.
    it('returns null when the parent holds no such field', async () => {
        const client = clientReturning({ error: { code: 'dynamicFieldNotFound' } });

        expect(await getAuthenticatorField(client, '0xplain')).toBeNull();
    });

    it('returns null when the node rejects the call', async () => {
        const client = {
            getDynamicFieldObject: vi.fn().mockRejectedValue(new Error('boom')),
        } as unknown as IotaClient;

        expect(await getPublicKeyField(client, '0xplain')).toBeNull();
    });
});
