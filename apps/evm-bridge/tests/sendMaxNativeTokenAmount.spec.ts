// Copyright (c) 2025 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { expect } from '@playwright/test';
import { checkL1CoinBalanceForAddressWithRetries } from './helpers/balances';
import { THREE_MINUTES, TOOL_COIN_TYPE } from './utils/constants';
import {
    clickMaxAmount,
    executeBridgeTransaction,
    selectCoin,
    waitForToastMessage,
} from './helpers/ui';
import { test } from './helpers/fixtures';

test.describe('Send MAX native token amount from L2', () => {
    test.describe.configure({ timeout: THREE_MINUTES });

    test('should bridge successfully', async ({ browserWithL2Setup }) => {
        const setup = await browserWithL2Setup('sendMaxNativeTokenAmountL2');
        const { browser, page, addressL1 } = setup;
        const nativeTokenAmount = '3';

        await selectCoin(page, 'Tool');

        await expect(page.getByText(/Available/i)).toBeVisible({ timeout: 10000 });

        await clickMaxAmount(page);

        const amountField = page.getByTestId('bridge-amount');
        await expect(amountField).toBeVisible();
        await expect(amountField).toHaveValue(nativeTokenAmount);

        // check est. gas fees and your receive
        await expect(page.getByText('Bridge Assets')).toBeEnabled({ timeout: 30000 });

        const gasFeeValue = await page
            .locator('div:has(> span:text("Est. IOTA EVM Gas Fees"))')
            .locator('xpath=../div/span')
            .nth(1)
            .textContent();
        expect(Number(gasFeeValue).toFixed(6)).toMatch(/^0\.000[34]\d\d$/);

        await executeBridgeTransaction(page, browser);
        await waitForToastMessage(
            page,
            'Withdraw transaction confirmed! Your funds will be transferred once the withdrawal is approved.',
        );

        const l1Balance = await checkL1CoinBalanceForAddressWithRetries(addressL1, TOOL_COIN_TYPE);
        expect(l1Balance).toEqual(nativeTokenAmount);
    });
});
