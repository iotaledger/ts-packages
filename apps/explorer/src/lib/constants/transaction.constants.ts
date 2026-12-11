// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { type IotaTransactionKind } from '@iota/iota-sdk/client';
import { type SmartAccountLifecycleChange } from '~/hooks/useSmartAccountLifecycle';

export const READABLE_TX_KIND_LABELS: Record<
    Exclude<IotaTransactionKind, 'ProgrammableTransaction'>,
    string
> = {
    SystemTransaction: 'System',
    ConsensusCommitPrologueV1: 'Consensus Commit',
    EndOfEpochTransaction: 'Epoch Change',
    Genesis: 'Genesis',
    RandomnessStateUpdate: 'Randomness Update',
    TransactionDenyRulesUpdate: 'Deny Rules Update',
    ClaimAccount: 'Claim Account',
};

/** Shared so the lifecycle table and the transaction summary name a change the same way. */
export const SMART_ACCOUNT_CHANGE_LABELS: Record<SmartAccountLifecycleChange['type'], string> = {
    created: 'Created',
    claimed: 'Claimed',
    keyAttached: 'Key Attached',
    keyDetached: 'Key Detached',
    keyRotated: 'Key Rotated',
    authenticatorRotated: 'Authenticator Changed',
};
