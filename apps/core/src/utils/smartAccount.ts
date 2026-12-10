// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { type IotaObjectResponse } from '@iota/iota-sdk/client';
import {
    SIGNATURE_FLAG_TO_SCHEME,
    type PublicKey,
    type SignatureFlag,
} from '@iota/iota-sdk/cryptography';
import { isAttachableToSmartAccount } from '@iota/iota-sdk/cryptography';
import { publicKeyFromRawBytes } from '@iota/iota-sdk/verify';
import { normalizeIotaAddress, parseStructTag } from '@iota/iota-sdk/utils';

const AUTHENTICATOR_MODULE = 'account';
const AUTHENTICATOR_KEY_STRUCT = 'AuthenticatorFunctionRefV1Key';
const BUILTIN_AUTHENTICATOR_MODULE = 'builtin_authenticator_functions';
const BUILTIN_AUTHENTICATOR_FUNCTION = 'builtin_authenticator_v1';
const PUBLIC_KEY_KEY_STRUCT = 'PublicKeyFieldName';

// Deliberately not exported: `@iota/iota-sdk/utils` exports IOTA_FRAMEWORK_ADDRESS as the short
// '0x2', and two symbols of that name with different values would be a trap for callers.
const FRAMEWORK_ADDRESS = normalizeIotaAddress('0x2');

/**
 * Both field keys are non-generic structs, so a smart account's fields can be fetched by name in a
 * single call each rather than by paging the parent's whole dynamic field set.
 *
 * They are empty in Move, but an empty struct is not empty over the wire: the compiler gives it a
 * `dummy_field: bool`, and the node rejects a name without it. Verified against devnet.
 */
const EMPTY_STRUCT_VALUE = { dummy_field: false };

export const AUTHENTICATOR_FIELD_NAME = {
    type: `${FRAMEWORK_ADDRESS}::${AUTHENTICATOR_MODULE}::${AUTHENTICATOR_KEY_STRUCT}`,
    value: EMPTY_STRUCT_VALUE,
};

export const PUBLIC_KEY_FIELD_NAME = {
    type: `${FRAMEWORK_ADDRESS}::${BUILTIN_AUTHENTICATOR_MODULE}::${PUBLIC_KEY_KEY_STRUCT}`,
    value: EMPTY_STRUCT_VALUE,
};

export type AuthenticatorReference = {
    packageId: string | null;
    moduleName: string | null;
    functionName: string | null;
    target: string | null;
};

/**
 * The framework pairs the built-in authenticator with an attached public key, and identifies it by
 * all three parts of the reference: `0x2::builtin_authenticator_functions::builtin_authenticator_v1`.
 * Matching only the package and module would accept any other function in that module.
 */
export function isBuiltinAuthenticator(reference: AuthenticatorReference | null): boolean {
    if (!reference?.packageId || !reference.moduleName || !reference.functionName) return false;

    return (
        reference.packageId === FRAMEWORK_ADDRESS &&
        reference.moduleName === BUILTIN_AUTHENTICATOR_MODULE &&
        reference.functionName === BUILTIN_AUTHENTICATOR_FUNCTION
    );
}

function isFrameworkStruct(type: string | null | undefined, module: string, name: string): boolean {
    if (!type) return false;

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

export function isAuthenticatorFunctionRefV1Key(type?: string | null): boolean {
    return isFrameworkStruct(type, AUTHENTICATOR_MODULE, AUTHENTICATOR_KEY_STRUCT);
}

export function isPublicKeyFieldName(type?: string | null): boolean {
    return isFrameworkStruct(type, BUILTIN_AUTHENTICATOR_MODULE, PUBLIC_KEY_KEY_STRUCT);
}

export function normalizeAccountId(accountId?: string | null): string | null {
    if (!accountId) return null;

    try {
        return normalizeIotaAddress(accountId);
    } catch {
        return null;
    }
}

/**
 * A Move struct reaches us two ways: nested under `fields` in an object's `showContent`, or flat in
 * an event's `parsedJson`. Both are unwrapped here so the parsers below see one shape.
 */
function unwrapFields(value: unknown): Record<string, unknown> | null {
    if (!value || typeof value !== 'object') return null;

    const record = value as Record<string, unknown>;
    return (record.fields as Record<string, unknown> | undefined) ?? record ?? null;
}

function dynamicFieldValue(data: IotaObjectResponse | undefined): unknown {
    const content = data?.data?.content;
    if (!content || content.dataType !== 'moveObject') return null;

    return (content.fields as Record<string, unknown> | undefined)?.value ?? null;
}

/** `0x2::authenticator_function::AuthenticatorFunctionRefV1`: a package, module and function. */
export function parseAuthenticatorRef(value: unknown): AuthenticatorReference | null {
    const fields = unwrapFields(value);
    if (!fields) return null;

    const packageId =
        typeof fields.package === 'string' ? normalizeIotaAddress(fields.package) : null;
    const moduleName = typeof fields.module_name === 'string' ? fields.module_name : null;
    const functionName = typeof fields.function_name === 'string' ? fields.function_name : null;

    if (!packageId && !moduleName && !functionName) return null;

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

/**
 * `0x2::public_key::PublicKey` is `{ scheme: SignatureScheme, raw_bytes: vector<u8> }`, and
 * `SignatureScheme` is itself `{ flag: u8 }`, so the flag sits one struct deeper. `raw_bytes`
 * carries no scheme flag prefix.
 */
export function parsePublicKey(value: unknown): PublicKey | null {
    const fields = unwrapFields(value);
    if (!fields) return null;

    const flag = unwrapFields(fields.scheme)?.flag;
    const rawBytes = fields.raw_bytes;

    if (typeof flag !== 'number' || !Array.isArray(rawBytes)) return null;

    const scheme = SIGNATURE_FLAG_TO_SCHEME[flag as SignatureFlag];
    if (!scheme) return null;

    try {
        // Only a key a smart account can actually hold is returned, so every caller can derive a
        // key id from the result without guarding for a throw.
        const publicKey = publicKeyFromRawBytes(scheme, Uint8Array.from(rawBytes as number[]));
        return isAttachableToSmartAccount(publicKey) ? publicKey : null;
    } catch {
        return null;
    }
}

export function extractAuthenticatorRef(
    data: IotaObjectResponse | undefined,
): AuthenticatorReference | null {
    return parseAuthenticatorRef(dynamicFieldValue(data));
}

export function extractPublicKey(data: IotaObjectResponse | undefined): PublicKey | null {
    return parsePublicKey(dynamicFieldValue(data));
}
