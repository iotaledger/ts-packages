// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { expect } from '@playwright/test';
import { checkL1IotaBalanceWithRetries } from './helpers/balances';
import { THREE_MINUTES } from './utils/constants';
import { clickMaxAmount, executeBridgeTransaction } from './helpers/ui';
import { test } from './helpers/fixtures';

// Skipped while the bridge is withdraw-only. The test wallet is funded by an L1 deposit
// request, which the chain no longer credits on IOTA EVM, so the L2 balance stays at 0 and
// the Max button never enables. The withdrawal itself is also manually approved now, so the
// final L1 balance assertion could not pass either. Re-enable once an L2 funding path exists.
test.describe.skip('Send MAX Iota amount from L2', () => {
    test.describe.configure({ timeout: THREE_MINUTES });

    test('should bridge successfully', async ({ browserWithL2Setup }) => {
        const setup = await browserWithL2Setup('sendMaxIotaAmountL2');
        const { browser, page, addressL1 } = setup;

        await expect(page.getByText(/Available/i)).toBeVisible({ timeout: 10000 });

        await clickMaxAmount(page);

        const amountField = page.getByTestId('bridge-amount');
        await expect(amountField).toBeVisible();
        await expect(amountField).toHaveValue(/~ 10\.9996[0-9]*/);

        await expect(page.getByText('Bridge Assets')).toBeEnabled({ timeout: 30000 });

        const gasFeeValue = await page
            .locator('div:has(> span:text("Est. IOTA EVM Gas Fees"))')
            .locator('xpath=../div/span')
            .nth(1)
            .textContent();
        expect(Number(gasFeeValue).toFixed(6)).toMatch(/^0\.000[34]\d\d$/);

        await executeBridgeTransaction(page, browser);

        const l1Balance = await checkL1IotaBalanceWithRetries(addressL1);
        expect(Number(l1Balance).toFixed(6)).toMatch(/^10\.9996\d\d$/);
    });
});
