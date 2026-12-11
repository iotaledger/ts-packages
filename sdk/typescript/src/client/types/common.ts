// Copyright (c) Mysten Labs, Inc.
// Modifications Copyright (c) 2024 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import type { IotaEventFilter, IotaTransactionKind } from './generated.js';

export type Order = 'ascending' | 'descending';
export type Unsubscribe = () => Promise<boolean>;

// Subscription types the node's JSON-RPC spec no longer has. The GraphQL transport still serves them.
export type TransactionFilter =
    /** Query by checkpoint. */
    | {
          Checkpoint: string;
      }
    /** Query by move function. */
    | {
          MoveFunction: {
              function?: string | null;
              module?: string | null;
              package: string;
          };
      }
    /** Query by input object. */
    | {
          InputObject: string;
      }
    /** Query by changed object, including created, mutated and unwrapped objects. */
    | {
          ChangedObject: string;
      }
    /** Query by sender address. */
    | {
          FromAddress: string;
      }
    /** Query by recipient address. */
    | {
          ToAddress: string;
      }
    /** Query by sender and recipient address. */
    | {
          FromAndToAddress: {
              from: string;
              to: string;
          };
      }
    /** Query txs that have a given address as sender or recipient. */
    | {
          FromOrToAddress: {
              addr: string;
          };
      }
    /** Query by transaction kind */
    | {
          TransactionKind: IotaTransactionKind;
      }
    /** Query transactions of any given kind in the input. */
    | {
          TransactionKindIn: IotaTransactionKind[];
      };
/** Subscribe to a stream of IOTA event */
export interface SubscribeEventParams {
    /**
     * The filter criteria of the event stream. See
     * [Event filter](https://docs.iota.org/developer/iota-101/using-events#applying-event-filters)
     * documentation for examples.
     */
    filter: IotaEventFilter;
    signal?: AbortSignal;
}
/** Subscribe to a stream of IOTA transaction effects */
export interface SubscribeTransactionParams {
    filter: TransactionFilter;
    signal?: AbortSignal;
}
