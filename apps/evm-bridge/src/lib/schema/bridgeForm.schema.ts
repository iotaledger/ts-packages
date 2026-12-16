// Copyright (c) 2025 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { z } from 'zod';
import { BridgeFormInputName } from '../enums';
import { IOTA_TYPE_ARG, isValidIotaAddress, parseAmount } from '@iota/iota-sdk/utils';
import BigNumber from 'bignumber.js';
import { MINIMUM_WITHDRAW_AMOUNT } from '../constants';
import { CoinBalance, CoinMetadata } from '@iota/iota-sdk/client';

export function createBridgeFormSchema(
    coinBalancesL2: CoinBalance[],
    coinsMetadataL2: Record<string, CoinMetadata | null>,
) {
    return z
        .object({
            [BridgeFormInputName.IsDepositAddressManualInput]: z.boolean().default(false),
            [BridgeFormInputName.CoinType]: z.string().default(IOTA_TYPE_ARG),
            [BridgeFormInputName.ReceivingAddress]: z.string().trim(),
            [BridgeFormInputName.DepositAmount]: z
                .string()
                .trim()
                .refine(
                    (value) => {
                        return new BigNumber(value).isGreaterThanOrEqualTo(0);
                    },
                    {
                        message: 'Please enter a valid amount greater than 0',
                    },
                ),
        })
        .superRefine((data, ctx) => {
            const value = data[BridgeFormInputName.DepositAmount];
            const selectedCoinType = data[BridgeFormInputName.CoinType];

            const coinMetadata = coinsMetadataL2[selectedCoinType];

            const availableBalance =
                coinBalancesL2.find((balance) => balance.coinType === selectedCoinType)
                    ?.totalBalance || '0';

            if (!coinMetadata) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: 'Invalid coin type',
                    path: [BridgeFormInputName.CoinType],
                });
                return;
            }

            if (value) {
                const coinDecimals = coinMetadata.decimals;
                const amount = parseAmount(value, coinDecimals);

                if (!amount || amount > BigInt(availableBalance)) {
                    ctx.addIssue({
                        code: z.ZodIssueCode.custom,
                        message: `Insufficient balance.`,
                        path: [BridgeFormInputName.DepositAmount],
                    });
                }

                if (selectedCoinType === IOTA_TYPE_ARG && Number(value) < MINIMUM_WITHDRAW_AMOUNT) {
                    ctx.addIssue({
                        code: z.ZodIssueCode.custom,
                        message: `Minimum withdrawal amount is ${MINIMUM_WITHDRAW_AMOUNT} IOTA`,
                        path: [BridgeFormInputName.DepositAmount],
                    });
                }
            }

            const address = data[BridgeFormInputName.ReceivingAddress];
            if (address && !isValidIotaAddress(address)) {
                ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: 'Invalid address',
                    path: [BridgeFormInputName.ReceivingAddress],
                });
            }
        });
}

export type DepositFormData = z.infer<ReturnType<typeof createBridgeFormSchema>>;
