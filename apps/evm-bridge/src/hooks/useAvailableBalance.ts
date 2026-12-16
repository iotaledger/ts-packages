// Copyright (c) 2025 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { CoinFormat, IOTA_TYPE_ARG } from '@iota/iota-sdk/utils';
import { useFormatCoin } from '@iota/core';
import { useSortedCoins } from './useSortedCoins';

export function useAvailableBalance(coinType: string = IOTA_TYPE_ARG): {
    availableBalance: bigint;
    isLoading: boolean;
    formattedAvailableBalance: string;
    symbol: string;
} {
    const { sortedCoinsL2, isLoadingL2 } = useSortedCoins();

    const selectedCoinData = sortedCoinsL2?.find((token) => token.coinType === coinType);

    const selectedCoinBalance = selectedCoinData?.totalBalance
        ? BigInt(selectedCoinData?.totalBalance)
        : 0n;

    const [formattedCoin, symbol] = useFormatCoin({
        balance: selectedCoinBalance,
        coinType,
        format: CoinFormat.Full,
    });

    return {
        availableBalance: selectedCoinBalance,
        isLoading: isLoadingL2,
        formattedAvailableBalance: formattedCoin,
        symbol,
    };
}
