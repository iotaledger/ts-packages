// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import {
    InfoBox,
    InfoBoxStyle,
    InfoBoxType,
    KeyValueInfo,
    LoadingIndicator,
    Panel,
    Title,
    Toggle,
    ToggleLabelPosition,
    ToggleSize,
} from '@iota/apps-ui-kit';
import {
    AddressAlias,
    ImageIcon,
    ImageIconSize,
    useGetDefaultIotaName,
    useIotaNameAvatar,
    useGetObjectOrPastObject,
    isBuiltinAuthenticator,
    useCopyToClipboard,
    type AuthenticatorReference,
    type UseGetObjectOrPastObject,
} from '@iota/core';
import { formatType, isValidIotaAddress } from '@iota/iota-sdk/utils';
import {
    SIGNATURE_FLAG_TO_SCHEME,
    type PublicKey,
    type SignatureFlag,
    smartAccountKeyId,
} from '@iota/iota-sdk/cryptography';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import {
    AddressBalanceHero,
    AddressPageContent,
    AddressPageSectionPlacement,
    IotaNameAddressHeader,
    PageLayout,
    SmartAccountLifecycle,
    SyntaxHighlighter,
} from '~/components';
import { AddressLink, ObjectLink, PageHeader } from '~/components/ui';
import { onCopySuccess } from '~/lib/utils';
import { useSmartAccountData } from '~/hooks';
import { getHistoryUnavailableMessage } from '~/lib/constants';
import { Warning } from '@iota/apps-ui-icons';
import { ObjectView } from '~/pages/object-result/views/ObjectView';
import { FieldsContent } from '~/pages/object-result/views/TokenView';

enum SmartAccountSection {
    Authentication = 'authentication-section',
    Lifecycle = 'lifecycle-section',
    Object = 'object-section',
}

export function SmartAccountResultPage(): JSX.Element {
    const copyToClipboard = useCopyToClipboard();
    const { id } = useParams();
    const accountId = id || '';
    const validAccountId = isValidIotaAddress(accountId) ? accountId : null;

    const { data: defaultName, isLoading: isLoadingName } = useGetDefaultIotaName(accountId);
    const { imageUrl: nameAvatarImageUrl } = useIotaNameAvatar(accountId);
    const {
        data: accountObjectData,
        isPending: isObjectPending,
        isError: isObjectError,
        isFetched: isObjectFetched,
    } = useGetObjectOrPastObject(validAccountId || undefined);

    const {
        isSmartAccount,
        authenticator,
        publicKey,
        isPending: isSmartAccountDataPending,
        isError: isSmartAccountDataError,
    } = useSmartAccountData(validAccountId);

    const isBuiltin = isBuiltinAuthenticator(authenticator);

    const isNotFound =
        !validAccountId ||
        isObjectError ||
        accountObjectData?.error ||
        (isObjectFetched && !accountObjectData?.data);

    let detailsContent: JSX.Element | null = null;

    if (accountObjectData?.isHistoryUnavailable) {
        detailsContent = (
            <InfoBox
                title="Account No Longer Available"
                supportingText={getHistoryUnavailableMessage('This account')}
                icon={<Warning />}
                type={InfoBoxType.Warning}
                style={InfoBoxStyle.Elevated}
            />
        );
    } else if (isNotFound) {
        detailsContent = (
            <InfoBox
                title="Invalid Account"
                supportingText={`No account found matching ID: ${accountId} on this network.`}
                icon={<Warning />}
                type={InfoBoxType.Error}
                style={InfoBoxStyle.Elevated}
            />
        );
    } else if (isSmartAccountDataError) {
        detailsContent = (
            <InfoBox
                title="Failed to Load Smart Account Data"
                supportingText="The account was found, but its smart account metadata could not be loaded right now. Please try again."
                icon={<Warning />}
                type={InfoBoxType.Error}
                style={InfoBoxStyle.Elevated}
            />
        );
    } else if (isObjectPending || isSmartAccountDataPending) {
        detailsContent = (
            <div className="mt-3 flex w-full justify-center pt-3">
                <LoadingIndicator text="Loading data" />
            </div>
        );
    } else {
        detailsContent = !isSmartAccount ? (
            <InfoBox
                title="Not a Smart Account"
                supportingText="This object does not expose an AuthenticatorFunctionRefV1Key dynamic field."
                icon={<Warning />}
                type={InfoBoxType.Error}
                style={InfoBoxStyle.Elevated}
            />
        ) : (
            <AddressPageContent
                address={validAccountId ?? accountId}
                extraSections={[
                    {
                        id: SmartAccountSection.Authentication,
                        label: 'Authentication',
                        content: (
                            <>
                                <SmartAccountAuthenticatorPanel
                                    authenticator={authenticator}
                                    isBuiltin={isBuiltin}
                                />
                                <SmartAccountPublicKeyPanel
                                    publicKey={publicKey}
                                    isBuiltin={isBuiltin}
                                />
                            </>
                        ),
                    },
                    {
                        id: SmartAccountSection.Lifecycle,
                        label: 'Lifecycle',
                        content: <SmartAccountLifecycle accountId={validAccountId ?? accountId} />,
                    },
                    ...(accountObjectData
                        ? [
                              {
                                  id: SmartAccountSection.Object,
                                  label: 'Object',
                                  placement: AddressPageSectionPlacement.AfterActivity,
                                  content: (
                                      <SmartAccountObjectPanel
                                          objectId={validAccountId ?? accountId}
                                          data={accountObjectData}
                                      />
                                  ),
                              },
                          ]
                        : []),
                ]}
            />
        );
    }

    return (
        <PageLayout
            content={
                <div className="flex flex-col gap-2xl">
                    <PageHeader
                        type="Smart Account"
                        leading={
                            nameAvatarImageUrl ? (
                                <div className="h-20 w-20 overflow-hidden rounded-full ring-1 ring-shader-neutral-light-8 sm:h-24 sm:w-24 dark:ring-shader-neutral-dark-8 [&>img]:!rounded-full">
                                    <ImageIcon
                                        src={nameAvatarImageUrl}
                                        label={defaultName ?? ''}
                                        fallback={defaultName ?? ''}
                                        size={ImageIconSize.Full}
                                        fallbackSize={ImageIconSize.Large}
                                        rounded
                                    />
                                </div>
                            ) : undefined
                        }
                        title={
                            <div className="flex flex-col gap-xs">
                                {nameAvatarImageUrl && defaultName && (
                                    <IotaNameAddressHeader
                                        name={defaultName}
                                        typeLabel="Smart Account"
                                    />
                                )}
                                <AddressAlias
                                    address={validAccountId ?? accountId}
                                    onCopy={() => copyToClipboard(validAccountId ?? accountId)}
                                />
                            </div>
                        }
                        isLoadingSubtitle={isLoadingName}
                        subtitle={nameAvatarImageUrl ? null : defaultName}
                        showCopyButton={false}
                        contentWidthClassName="md:w-1/2"
                        afterWidthClassName="md:w-1/2"
                        rowAlignClassName="md:items-stretch"
                        after={
                            validAccountId ? (
                                <AddressBalanceHero address={validAccountId} />
                            ) : undefined
                        }
                    />

                    {detailsContent}
                </div>
            }
        />
    );
}

/**
 * A smart account has no object page of its own: `/object/:id` redirects here. This section is
 * therefore the whole of that page, raw JSON included, so the redirect hides nothing.
 */
function SmartAccountObjectPanel({
    objectId,
    data,
}: {
    objectId: string;
    data: UseGetObjectOrPastObject;
}): JSX.Element {
    const [showRawJson, setShowRawJson] = useState(false);

    return (
        <Panel>
            <div className="py-sm">
                <Title
                    title="Object"
                    tooltipText="The on-chain object backing this smart account, with its Move fields and dynamic fields."
                    trailingElement={
                        <Toggle
                            name="smart-account-raw-json-toggle"
                            label="Raw JSON"
                            labelPosition={ToggleLabelPosition.Left}
                            size={ToggleSize.Small}
                            isToggled={showRawJson}
                            onChange={setShowRawJson}
                        />
                    }
                />
            </div>
            <div className="flex flex-col gap-2xl px-md--rs py-md md:py-sm">
                {showRawJson ? (
                    <SyntaxHighlighter code={JSON.stringify(data, null, 2)} language="json" />
                ) : (
                    <>
                        <ObjectView data={data} />
                        <FieldsContent objectId={objectId} />
                    </>
                )}
            </div>
        </Panel>
    );
}

function SmartAccountAuthenticatorPanel({
    authenticator,
    isBuiltin,
}: {
    authenticator: AuthenticatorReference | null;
    isBuiltin: boolean;
}): JSX.Element {
    return (
        <Panel>
            <Title title="Authenticator" />
            <div className="flex flex-col gap-sm p-md--rs">
                <KeyValueInfo
                    keyText="Authenticator"
                    value={
                        authenticator?.target && authenticator?.packageId ? (
                            <ObjectLink
                                objectId={authenticator.packageId}
                                copyText={authenticator.target}
                                label={formatType(authenticator.target)}
                            />
                        ) : (
                            'Unknown'
                        )
                    }
                    isTruncated
                    fullwidth
                />
                <KeyValueInfo
                    keyText="Source"
                    value={isBuiltin ? 'Built-in IOTA Authenticator' : 'External / Custom'}
                    tooltipText="The built-in authenticator checks a signature against the public key attached to this account. A custom one is an authenticator function of another package, free to apply rules of its own."
                    fullwidth
                />
            </div>
        </Panel>
    );
}

function SmartAccountPublicKeyPanel({
    publicKey,
    isBuiltin,
}: {
    publicKey: PublicKey | null;
    isBuiltin: boolean;
}): JSX.Element {
    if (!publicKey) {
        return (
            <Panel>
                <Title title="Public Key" />
                <div className="p-md--rs">
                    <span className="text-neutral-40 dark:text-neutral-60 text-body-md">
                        {isBuiltin
                            ? 'This account uses the built-in authenticator, but no public key could be read.'
                            : 'A custom authenticator signs for this account, so it has no attached public key.'}
                    </span>
                </div>
            </Panel>
        );
    }

    const iotaPublicKey = publicKey.toIotaPublicKey();
    const derivedAddress = publicKey.toIotaAddress();
    const keyId = smartAccountKeyId(publicKey);

    return (
        <Panel>
            <Title title="Public Key" />
            <div className="flex flex-col gap-sm p-md--rs">
                <KeyValueInfo
                    keyText="Scheme"
                    value={SIGNATURE_FLAG_TO_SCHEME[publicKey.flag() as SignatureFlag]}
                    fullwidth
                />
                <KeyValueInfo
                    keyText="IOTA Public Key"
                    value={iotaPublicKey}
                    copyText={iotaPublicKey}
                    onCopySuccess={onCopySuccess}
                    isTruncated
                    fullwidth
                />
                <KeyValueInfo
                    keyText="Key ID"
                    value={keyId}
                    copyText={keyId}
                    onCopySuccess={onCopySuccess}
                    tooltipText="The hash the network indexes this key under: blake2b256 of the scheme flag and the raw key bytes, in Base58. It matches the key's address for Secp256k1, Secp256r1 and Passkey keys, and differs for Ed25519 and MultiSig ones."
                    isTruncated
                    fullwidth
                />
                <KeyValueInfo
                    keyText="Derived Address"
                    value={<AddressLink address={derivedAddress} />}
                    tooltipText="The address this key derives on its own. It equals the account's address only when the account was claimed from this key and the key has not been rotated since. The account's address never changes."
                    isTruncated
                    fullwidth
                />
            </div>
        </Panel>
    );
}
