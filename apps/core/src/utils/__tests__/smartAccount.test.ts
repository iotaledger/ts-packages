// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { type IotaObjectResponse } from '@iota/iota-sdk/client';
import { normalizeIotaAddress } from '@iota/iota-sdk/utils';

import {
    type AuthenticatorReference,
    extractPublicKey,
    isAuthenticatorFunctionRefV1Key,
    isBuiltinAuthenticator,
    isPublicKeyFieldName,
    AUTHENTICATOR_FIELD_NAME,
    PUBLIC_KEY_FIELD_NAME,
} from '../smartAccount';

const FRAMEWORK = normalizeIotaAddress('0x2');

function reference(
    packageId: string | null,
    moduleName: string | null,
    functionName: string | null,
): AuthenticatorReference {
    return {
        packageId,
        moduleName,
        functionName,
        target:
            packageId && moduleName && functionName
                ? `${packageId}::${moduleName}::${functionName}`
                : null,
    };
}

function fieldObject(value: unknown): IotaObjectResponse {
    return {
        data: { content: { dataType: 'moveObject', fields: { value } } },
    } as unknown as IotaObjectResponse;
}

describe('isBuiltinAuthenticator', () => {
    it('accepts the exact framework triple', () => {
        expect(
            isBuiltinAuthenticator(
                reference(FRAMEWORK, 'builtin_authenticator_functions', 'builtin_authenticator_v1'),
            ),
        ).toBe(true);
    });

    it('rejects another function in the same module', () => {
        expect(
            isBuiltinAuthenticator(
                reference(FRAMEWORK, 'builtin_authenticator_functions', 'rotate_public_key'),
            ),
        ).toBe(false);
    });

    it('rejects a third-party package', () => {
        expect(
            isBuiltinAuthenticator(
                reference(
                    normalizeIotaAddress('0xabc'),
                    'builtin_authenticator_functions',
                    'builtin_authenticator_v1',
                ),
            ),
        ).toBe(false);
    });

    it('rejects a partial reference', () => {
        expect(
            isBuiltinAuthenticator(reference(FRAMEWORK, 'builtin_authenticator_functions', null)),
        ).toBe(false);
        expect(isBuiltinAuthenticator(null)).toBe(false);
    });
});

describe('framework struct matchers', () => {
    it('match short-form and long-form addresses alike', () => {
        expect(isAuthenticatorFunctionRefV1Key('0x2::account::AuthenticatorFunctionRefV1Key')).toBe(
            true,
        );
        expect(
            isAuthenticatorFunctionRefV1Key(`${FRAMEWORK}::account::AuthenticatorFunctionRefV1Key`),
        ).toBe(true);
        expect(
            isPublicKeyFieldName('0x2::builtin_authenticator_functions::PublicKeyFieldName'),
        ).toBe(true);
    });

    it('reject other structs and unparseable input', () => {
        expect(isAuthenticatorFunctionRefV1Key('0x2::account::SomethingElse')).toBe(false);
        expect(isPublicKeyFieldName('0x2::account::AuthenticatorFunctionRefV1Key')).toBe(false);
        expect(isAuthenticatorFunctionRefV1Key('not a struct tag')).toBe(false);
        expect(isAuthenticatorFunctionRefV1Key(null)).toBe(false);
    });
});

describe('extractPublicKey', () => {
    // A dynamic field nests its value under `fields`; an event's parsedJson renders the same
    // struct flat. Both reach this function, so both are pinned.
    it('reads the nested dynamic-field shape', () => {
        const raw = [...Array(32).keys()];
        const result = extractPublicKey(
            fieldObject({ fields: { scheme: { fields: { flag: 0 } }, raw_bytes: raw } }),
        );

        expect(result?.flag()).toBe(0);
        expect(result?.toRawBytes()).toEqual(Uint8Array.from(raw));
    });

    it('reads the flat event shape', () => {
        const result = extractPublicKey(
            fieldObject({ scheme: { flag: 2 }, raw_bytes: [2, ...Array(32).keys()] }),
        );

        expect(result?.flag()).toBe(2);
    });

    // publicKeyFromRawBytes throws on a wrong length; a malformed field must not crash the page.
    it('returns null when the bytes do not fit the scheme', () => {
        expect(
            extractPublicKey(fieldObject({ scheme: { flag: 0 }, raw_bytes: [1, 2, 3] })),
        ).toBeNull();
    });

    it('returns null for an unknown flag rather than throwing', () => {
        expect(
            extractPublicKey(
                fieldObject({ fields: { scheme: { fields: { flag: 99 } }, raw_bytes: [1] } }),
            ),
        ).toBeNull();
    });

    it('returns null for content that is not a move object', () => {
        expect(extractPublicKey(undefined)).toBeNull();
        expect(
            extractPublicKey({ data: { content: { dataType: 'package' } } } as IotaObjectResponse),
        ).toBeNull();
    });
});

describe('dynamic field names', () => {
    // Regression: these structs are empty in Move, so `value: {}` looks right and is not. The Move
    // compiler gives an empty struct a `dummy_field: bool`, and the node answers a name without it
    // with "Missing field dummy_field", which reads as "no such field" and made every smart account
    // render as a plain address. Pinned against devnet.
    it.each([
        ['authenticator', AUTHENTICATOR_FIELD_NAME],
        ['public key', PUBLIC_KEY_FIELD_NAME],
    ])('encodes the %s key as a struct with dummy_field, not as {}', (_label, name) => {
        expect(name.value).toEqual({ dummy_field: false });
    });

    it('uses fully qualified framework types', () => {
        expect(AUTHENTICATOR_FIELD_NAME.type).toBe(
            `${'0x' + '0'.repeat(63)}2::account::AuthenticatorFunctionRefV1Key`,
        );
        expect(PUBLIC_KEY_FIELD_NAME.type).toBe(
            `${'0x' + '0'.repeat(63)}2::builtin_authenticator_functions::PublicKeyFieldName`,
        );
    });
});
