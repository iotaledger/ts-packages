// Copyright (c) 2025 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { IOTA_TYPE_ARG } from '@iota/iota-sdk/utils';
import { CoinBalance } from '@iota/iota-sdk/client';
import { useAvailableIotaBalanceL2 } from './useAvailableIotaBalanceL2';
import { useGetAllBalancesL2 } from './useGetAllBalancesL2';
import { useAccount } from 'wagmi';

export const useSortedCoins = () => {
    const addressL2 = useAccount().address as `0x${string}`;

    const { availableBalance: availableIotaBalanceL2, isLoading: isLoadingIotaL2 } =
        useAvailableIotaBalanceL2();

    const { data: coinsBalancesL2, isLoading: isLoadingAllBalancesL2 } =
        useGetAllBalancesL2(addressL2);
    const iotaCoinL2 = coinsBalancesL2?.find((coin) => coin.coinType === IOTA_TYPE_ARG);

    // Only IOTA is offered: the withdrawal gate doesn't pay out other coins or objects,
    // so they would be deducted on IOTA EVM without ever arriving on IOTA.
    // The balance is the available one (total minus estimated gas).
    const sortedCoinsL2: CoinBalance[] = [
        {
            coinType: IOTA_TYPE_ARG,
            coinObjectCount: iotaCoinL2?.coinObjectCount ?? 0,
            totalBalance: availableIotaBalanceL2.toString(),
        },
    ];

    return {
        sortedCoinsL2,
        isLoadingL2: isLoadingIotaL2 || isLoadingAllBalancesL2,
    };
};
