// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { describe, expect, it } from 'vitest';
import { type IotaObjectResponse } from '@iota/iota-sdk/client';
import { normalizeIotaAddress } from '@iota/iota-sdk/utils';

import {
    type AuthenticatorReference,
    extractPublicKey,
    isFrameworkStruct,
    isBuiltinAuthenticator,
    isSmartAccountAuthenticatorField,
    isSmartAccountObject,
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

describe('isFrameworkStruct', () => {
    // The node serves these short-form, but a caller may hold the normalized long form.
    it('matches short-form and long-form addresses alike', () => {
        expect(
            isFrameworkStruct(
                '0x2::account::AuthenticatorFunctionRefV1Key',
                'account',
                'AuthenticatorFunctionRefV1Key',
            ),
        ).toBe(true);
        expect(
            isFrameworkStruct(
                `${FRAMEWORK}::account::AuthenticatorFunctionRefV1Key`,
                'account',
                'AuthenticatorFunctionRefV1Key',
            ),
        ).toBe(true);
    });

    // The 0x2::account events are generic over the account type; the argument must not affect it.
    it('ignores type arguments', () => {
        expect(
            isFrameworkStruct(
                '0x2::account::MutableAccountCreated<0x2::smart_account::SmartAccount>',
                'account',
                'MutableAccountCreated',
            ),
        ).toBe(true);
    });

    it('rejects another package, another struct and unparseable input', () => {
        expect(isFrameworkStruct('0x3::account::Foo', 'account', 'Foo')).toBe(false);
        expect(isFrameworkStruct('0x2::account::SomethingElse', 'account', 'Foo')).toBe(false);
        expect(isFrameworkStruct('not a struct tag', 'account', 'Foo')).toBe(false);
        expect(isFrameworkStruct(null, 'account', 'Foo')).toBe(false);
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

describe('isSmartAccountAuthenticatorField', () => {
    // The node serves this type verbatim; checked against devnet account
    // 0x65a24a711bc8d81201067ec9e0f1ed712f01ed999ba682c44b8b7084fb724a1f.
    const AUTHENTICATOR_REF = '0x2::authenticator_function::AuthenticatorFunctionRefV1';

    function fieldOfType(type: string): IotaObjectResponse {
        return {
            data: { content: { dataType: 'moveObject', type } },
        } as unknown as IotaObjectResponse;
    }

    function authenticatorFieldFor(accountType: string): IotaObjectResponse {
        return fieldOfType(
            `0x2::dynamic_field::Field<0x2::account::AuthenticatorFunctionRefV1Key, ${AUTHENTICATOR_REF}<${accountType}>>`,
        );
    }

    it('accepts an authenticator field generic over SmartAccount', () => {
        expect(
            isSmartAccountAuthenticatorField(
                authenticatorFieldFor('0x2::smart_account::SmartAccount'),
            ),
        ).toBe(true);
    });

    it('accepts the long-form framework address the node may serve', () => {
        expect(
            isSmartAccountAuthenticatorField(
                authenticatorFieldFor(`${FRAMEWORK}::smart_account::SmartAccount`),
            ),
        ).toBe(true);
    });

    // Every abstract account carries this field, so its presence alone would make any of them look
    // like a smart account and send the object page's redirect to an account page that is not one.
    it('rejects the same field on another account type', () => {
        expect(
            isSmartAccountAuthenticatorField(authenticatorFieldFor('0xabc::custom::Account')),
        ).toBe(false);
    });

    // A type whose module or name merely looks right, in someone else's package, is not the one.
    it('rejects a SmartAccount lookalike from another package', () => {
        expect(
            isSmartAccountAuthenticatorField(
                authenticatorFieldFor('0xabc::smart_account::SmartAccount'),
            ),
        ).toBe(false);
    });

    it('rejects a field that is not a dynamic field, and missing or unparseable input', () => {
        expect(
            isSmartAccountAuthenticatorField(fieldOfType('0x2::smart_account::SmartAccount')),
        ).toBe(false);
        expect(isSmartAccountAuthenticatorField(fieldOfType('not a type'))).toBe(false);
        expect(isSmartAccountAuthenticatorField(undefined)).toBe(false);
        expect(
            isSmartAccountAuthenticatorField({
                data: { content: { dataType: 'package' } },
            } as unknown as IotaObjectResponse),
        ).toBe(false);
    });

    // The reference is generic, so a Field whose value type has no type argument must not pass.
    it('rejects an authenticator reference with no account type argument', () => {
        expect(
            isSmartAccountAuthenticatorField(
                fieldOfType(
                    `0x2::dynamic_field::Field<0x2::account::AuthenticatorFunctionRefV1Key, ${AUTHENTICATOR_REF}>`,
                ),
            ),
        ).toBe(false);
    });
});

describe('isSmartAccountObject', () => {
    function objectOfType(type: string | undefined): IotaObjectResponse {
        return { data: { type } } as unknown as IotaObjectResponse;
    }

    // The node serves framework tags short-form, so the object page must accept both spellings;
    // it decides the redirect to the account page from this alone.
    it('accepts the framework type in either spelling', () => {
        expect(isSmartAccountObject(objectOfType('0x2::smart_account::SmartAccount'))).toBe(true);
        expect(
            isSmartAccountObject(objectOfType(`${FRAMEWORK}::smart_account::SmartAccount`)),
        ).toBe(true);
    });

    it('rejects another package, another type, and a missing one', () => {
        expect(isSmartAccountObject(objectOfType('0xabc::smart_account::SmartAccount'))).toBe(
            false,
        );
        expect(isSmartAccountObject(objectOfType('0x2::coin::Coin<0x2::iota::IOTA>'))).toBe(false);
        expect(isSmartAccountObject(objectOfType(undefined))).toBe(false);
        expect(isSmartAccountObject(null)).toBe(false);
        expect(isSmartAccountObject(undefined)).toBe(false);
    });
});
