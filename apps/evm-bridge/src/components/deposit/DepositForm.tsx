// Copyright (c) 2025 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import {
    Button,
    ButtonHtmlType,
    ButtonPill,
    ButtonUnstyled,
    InfoBox,
    InfoBoxStyle,
    InfoBoxType,
    Input,
    InputType,
    KeyValueInfo,
} from '@iota/apps-ui-kit';
import { useCurrentAccount } from '@iota/dapp-kit';
import { type ComponentProps, forwardRef, useCallback, useEffect } from 'react';
import { type SubmitHandler, useFormContext } from 'react-hook-form';
import { WalletConnectInput } from '..';
import { DepositFormData } from '../../lib/schema/bridgeForm.schema';
import { useAccount } from 'wagmi';
import { BridgeFormInputName } from '../../lib/enums';
import {
    MAX_DEPOSIT_INPUT_LENGTH,
    MINIMUM_WITHDRAW_AMOUNT,
    PLACEHOLDER_VALUE_DISPLAY,
} from '../../lib/constants';
import { Loader, Warning } from '@iota/apps-ui-icons';
import { CoinSelector } from '../CoinSelector';
import { IOTA_DECIMALS, IOTA_TYPE_ARG, parseAmount } from '@iota/iota-sdk/utils';
import { useCoinMetadata } from '@iota/core';
import { useAvailableBalance } from '../../hooks/useAvailableBalance';

const FROM_LABEL = 'From IOTA EVM';
const TO_LABEL = 'To IOTA';
const MINIMUM_WITHDRAW_AMOUNT_NANOS = parseAmount(
    MINIMUM_WITHDRAW_AMOUNT.toString(),
    IOTA_DECIMALS,
);

interface DepositFormProps {
    deposit: () => void;
    isGasEstimationLoading: boolean;
    isTransactionLoading: boolean;
    gasEstimationEVM?: string | null;
}
export function DepositForm({
    deposit,
    gasEstimationEVM,
    isTransactionLoading,
    isGasEstimationLoading,
}: DepositFormProps) {
    const layer2Account = useAccount();
    const isLayer2WalletConnected = layer2Account.isConnected;
    const formMethods = useFormContext<DepositFormData>();

    const {
        trigger,
        register,
        handleSubmit,
        getValues,
        formState: { errors, isValid },
        setValue,
        watch,
    } = formMethods;
    const values = watch();

    const { depositAmount, receivingAddress, coinType: selectedCoinType } = values;

    const { data: coinMetadata } = useCoinMetadata(selectedCoinType);

    const {
        availableBalance,
        formattedAvailableBalance,
        isLoading: isLoadingBalance,
        symbol,
    } = useAvailableBalance(selectedCoinType);

    const isPayingAllBalance =
        parseAmount(depositAmount, coinMetadata?.decimals ?? IOTA_DECIMALS) === availableBalance;

    const hasInsufficientFundsForWithdrawal =
        isLayer2WalletConnected &&
        !isLoadingBalance &&
        selectedCoinType === IOTA_TYPE_ARG &&
        availableBalance < MINIMUM_WITHDRAW_AMOUNT_NANOS;

    useEffect(() => {
        const isFormIncomplete = Object.values(getValues()).some(
            (value) => value === '' || value === undefined,
        );

        // Trigger manual form revalidation if the available balance loaded after the form is already filled
        if (!isLoadingBalance && !isFormIncomplete) {
            trigger();
        }
    }, [isLoadingBalance, trigger, getValues]);

    useEffect(() => {
        // Reset the amount when the transaction is no longer loading
        if (!isTransactionLoading) {
            setValue(BridgeFormInputName.DepositAmount, '');
        }
        // oxlint-disable-next-line react-hooks/exhaustive-deps
    }, [isTransactionLoading]);

    const onSubmit: SubmitHandler<DepositFormData> = useCallback(() => {
        deposit();
        // oxlint-disable-next-line react-hooks/exhaustive-deps
    }, [deposit, setValue]);

    const fromAddress = layer2Account?.address;

    function handleMaxAmountClick() {
        if (!formattedAvailableBalance) {
            return;
        }
        setValue(BridgeFormInputName.DepositAmount, formattedAvailableBalance, {
            shouldValidate: true,
        });
    }

    const isMaxButtonDisabled = !isLayer2WalletConnected || isPayingAllBalance === true;

    const depositAmountErrorMessage =
        depositAmount !== '' ? errors[BridgeFormInputName.DepositAmount]?.message : undefined;
    const receivingAddressErrorMessage =
        receivingAddress !== '' ? errors[BridgeFormInputName.ReceivingAddress]?.message : undefined;

    const caption =
        formattedAvailableBalance && !isLoadingBalance
            ? `${formattedAvailableBalance} ${symbol} Available`
            : '--';
    const {
        onBlur: _onBlur,
        onChange: _onChange,
        ...registerDepositAmount
    } = register(BridgeFormInputName.DepositAmount);

    return (
        <form className="flex flex-col gap-y-md--rs" onSubmit={handleSubmit(onSubmit)}>
            <div data-testid="coin-selector">
                <CoinSelector />
            </div>
            {hasInsufficientFundsForWithdrawal && (
                <InfoBox
                    title="Insufficient funds"
                    supportingText={`Your account doesn't have enough funds for a withdrawal. The minimum withdrawal amount is ${MINIMUM_WITHDRAW_AMOUNT} IOTA.`}
                    type={InfoBoxType.Error}
                    style={InfoBoxStyle.Elevated}
                    icon={<Warning />}
                />
            )}
            <Input
                label="Amount"
                type={InputType.NumericFormat}
                prefix={isPayingAllBalance && selectedCoinType === IOTA_TYPE_ARG ? '~ ' : undefined}
                value={depositAmount}
                errorMessage={depositAmountErrorMessage}
                {...registerDepositAmount}
                data-testid="bridge-amount"
                onValueChange={(values) => {
                    setValue(BridgeFormInputName.DepositAmount, values.value, {
                        shouldValidate: true,
                        shouldTouch: true,
                    });
                }}
                caption={caption}
                maxLength={MAX_DEPOSIT_INPUT_LENGTH}
                thousandSeparator
                trailingElement={
                    <ButtonPill onClick={handleMaxAmountClick} disabled={isMaxButtonDisabled}>
                        Max
                    </ButtonPill>
                }
            />
            <div className="relative flex flex-col gap-y-md--rs">
                {fromAddress ? (
                    <Input
                        type={InputType.Text}
                        label={FROM_LABEL}
                        name="senderAddress"
                        value={fromAddress}
                        key={fromAddress}
                        readOnly
                    />
                ) : (
                    <WalletConnectInput label={FROM_LABEL} isLayer1={false} />
                )}

                <DestinationInput
                    type={InputType.Text}
                    errorMessage={receivingAddressErrorMessage}
                    {...register(BridgeFormInputName.ReceivingAddress)}
                    data-testid="receive-address"
                />
            </div>

            <div className="flex flex-col p-md">
                <KeyValueInfo
                    fullwidth
                    keyText="Est. IOTA EVM Gas fees"
                    supportingLabel="IOTA"
                    value={gasEstimationEVM ?? PLACEHOLDER_VALUE_DISPLAY}
                />
            </div>

            <Button
                text="Bridge Assets"
                htmlType={ButtonHtmlType.Submit}
                disabled={
                    !isLayer2WalletConnected ||
                    !isValid ||
                    !!Object.values(values).some((value) => value === '') ||
                    isTransactionLoading ||
                    isGasEstimationLoading ||
                    isLoadingBalance
                }
                icon={
                    depositAmount && isTransactionLoading ? (
                        <Loader className="animate-spin" />
                    ) : undefined
                }
                iconAfterText
            />
        </form>
    );
}

type InputProps = Omit<ComponentProps<typeof Input>, 'label' | 'caption' | 'required'>;
const DestinationInput = forwardRef<HTMLInputElement, InputProps>(function DestinationInput(
    { ...props },
    ref,
) {
    const { setValue, watch } = useFormContext<DepositFormData>();
    const { isDepositAddressManualInput: isManualInput } = watch();

    const layer1Account = useCurrentAccount();

    const toggleIsDepositAddressManualInput = useCallback(() => {
        const updatedManualInputMode = !isManualInput;
        setValue(BridgeFormInputName.IsDepositAddressManualInput, updatedManualInputMode, {
            shouldValidate: true,
        });
    }, [isManualInput, setValue]);

    const isLayer1WalletConnected = !!layer1Account?.address;

    useEffect(() => {
        const destinationAddress = layer1Account?.address;

        if (!isManualInput) {
            setValue(BridgeFormInputName.ReceivingAddress, destinationAddress ?? '', {
                shouldValidate: !!destinationAddress,
            });
        } else {
            setValue(BridgeFormInputName.ReceivingAddress, '');
        }
    }, [isManualInput, layer1Account, setValue]);

    return (
        <div className="relative">
            {isManualInput || isLayer1WalletConnected ? (
                <Input ref={ref} {...props} caption={TO_LABEL} readOnly={!isManualInput} />
            ) : (
                <WalletConnectInput label={TO_LABEL} isDestination isLayer1 />
            )}

            <ButtonUnstyled
                onClick={toggleIsDepositAddressManualInput}
                className="absolute bottom-0 right-0 group state-layer flex items-center px-xs rounded-full"
                testId="toggle-receiver-address-input"
            >
                <span className="text-body-md text-iota-neutral-40 dark:text-iota-neutral-60">
                    {isManualInput ? 'Connect a wallet' : 'Enter manually'}
                </span>
            </ButtonUnstyled>
        </div>
    );
});
