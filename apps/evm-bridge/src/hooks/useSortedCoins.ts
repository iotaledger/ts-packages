// Copyright (c) 2025 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { useFeatureValue } from '@iota/apps-backend-client';
import { Feature, useSortedCoinsByCategories } from '@iota/core';
import { IOTA_TYPE_ARG } from '@iota/iota-sdk/utils';
import { useAvailableIotaBalanceL2 } from './useAvailableIotaBalanceL2';
import { useGetAllBalancesL2 } from './useGetAllBalancesL2';
import { useAccount } from 'wagmi';

export const useSortedCoins = () => {
    const addressL2 = useAccount().address as `0x${string}`;

    const knownEvmCoins = useFeatureValue(Feature.KnownIotaEVMCoinTypes, []);

    const { availableBalance: availableIotaBalanceL2, isLoading: isLoadingIotaL2 } =
        useAvailableIotaBalanceL2();

    const { data: coinsBalancesL2, isLoading: isLoadingAllBalancesL2 } =
        useGetAllBalancesL2(addressL2);
    const { recognized: recognizedL2, pinned: pinnedL2 } = useSortedCoinsByCategories(
        coinsBalancesL2 || [],
        knownEvmCoins,
    );

    // Use the available IOTA balance (total minus estimated gas) instead of the total balance
    const sortedCoinsL2 = [...recognizedL2, ...pinnedL2].map((coin) =>
        coin.coinType === IOTA_TYPE_ARG
            ? {
                  ...coin,
                  totalBalance: availableIotaBalanceL2?.toString() ?? coin.totalBalance,
              }
            : coin,
    );

    return {
        sortedCoinsL2,
        isLoadingL2: isLoadingIotaL2 || isLoadingAllBalancesL2,
    };
};
