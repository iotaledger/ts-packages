// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import type { Permission } from '_payloads/permissions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Runtime } from 'webextension-polyfill';

import { ContentScriptConnection } from './connections/contentScriptConnection';
import Permissions from './permissions';
import { SidePanel } from '_src/polyfills/sidepanel';

const {
    storage,
    windowRemovedListeners,
    openWindows,
    windowCounter,
    duringWindowUpdate,
    storageFailure,
} = vi.hoisted(() => ({
    storage: new Map<string, unknown>(),
    windowRemovedListeners: new Set<(windowId: number) => void>(),
    openWindows: new Set<number>(),
    windowCounter: { next: 0 },
    duringWindowUpdate: { run: null as null | (() => Promise<void>) },
    storageFailure: { nextWriteFails: false },
}));

vi.mock('webextension-polyfill', () => ({
    default: {
        runtime: {
            getURL: (path: string) => `chrome-extension://test-id/${path}`,
        },
        storage: {
            local: {
                get: async (defaults: Record<string, unknown>) =>
                    Object.fromEntries(
                        Object.entries(defaults).map(([key, value]) => [
                            key,
                            storage.has(key) ? structuredClone(storage.get(key)) : value,
                        ]),
                    ),
                set: async (values: Record<string, unknown>) => {
                    if (storageFailure.nextWriteFails) {
                        storageFailure.nextWriteFails = false;
                        throw new Error('storage unavailable');
                    }
                    Object.entries(values).forEach(([key, value]) =>
                        storage.set(key, structuredClone(value)),
                    );
                },
            },
        },
        windows: {
            getLastFocused: async () => ({}),
            create: async () => {
                const id = POPUP_WINDOW_ID + windowCounter.next++;
                openWindows.add(id);
                return { id };
            },
            get: async (windowId: number) => {
                if (!openWindows.has(windowId)) {
                    throw new Error(`No window with id: ${windowId}`);
                }
                return { id: windowId };
            },
            update: async (windowId: number) => {
                const during = duringWindowUpdate.run;
                duringWindowUpdate.run = null;
                await during?.();
                if (!openWindows.has(windowId)) {
                    throw new Error(`No window with id: ${windowId}`);
                }
                return { id: windowId };
            },
            onRemoved: {
                addListener: (listener: (windowId: number) => void) =>
                    windowRemovedListeners.add(listener),
                removeListener: (listener: (windowId: number) => void) =>
                    windowRemovedListeners.delete(listener),
            },
        },
    },
}));

vi.mock('./tabs', async () => {
    const { Subject } = await import('rxjs');
    return { default: { onRemoved: new Subject() } };
});

vi.mock('./accounts', () => ({}));
vi.mock('./transactions', () => ({ default: {} }));

const POPUP_WINDOW_ID = 42;
const ORIGIN = 'https://dapp.test';
const OTHER_ORIGIN = 'https://other-dapp.test';
const REQUEST_MSG_ID = 'request-msg-id';
const SECOND_REQUEST_MSG_ID = 'second-request-msg-id';

const noopEvent = { addListener: () => {}, removeListener: () => {} };

const openConnections: ContentScriptConnection[] = [];

function createConnection(origin: string = ORIGIN) {
    const postMessage = vi.fn();
    const port = {
        name: ContentScriptConnection.CHANNEL,
        sender: { origin, url: `${origin}/` },
        postMessage,
        onMessage: noopEvent,
        onDisconnect: noopEvent,
    } as unknown as Runtime.Port;
    const connection = new ContentScriptConnection(port);
    openConnections.push(connection);
    return { connection, postMessage };
}

function grantedPermission(origin: string, accounts: string[]): Permission {
    return {
        id: `permission-${origin}`,
        accounts,
        allowed: true,
        createdDate: new Date().toISOString(),
        origin,
        favIcon: undefined,
        permissions: ['viewAccount'],
        responseDate: new Date().toISOString(),
        requestMsgID: REQUEST_MSG_ID,
    };
}

function rejectionPayload() {
    return expect.objectContaining({ payload: expect.objectContaining({ error: true }) });
}

function getStoredPermission() {
    return (storage.get('permissions') as Record<string, Permission>)[ORIGIN];
}

function closeWindow(windowId: number = POPUP_WINDOW_ID) {
    openWindows.delete(windowId);
    windowRemovedListeners.forEach((listener) => listener(windowId));
}

/** A window the browser lost without telling us, as happens when the browser itself restarts. */
function vanishWindow(windowId: number = POPUP_WINDOW_ID) {
    openWindows.delete(windowId);
}

const closePopupWindow = closeWindow;

describe('Permissions', () => {
    // The extension delivers a resolved permission to the dapp from background/index.ts, and that
    // same subscription is what drives the pipeline storing answers. Without it here the unit
    // under test is only half wired, so the tests stand in for it.
    let replyDelivery: { unsubscribe: () => void };

    beforeEach(() => {
        storage.clear();
        openWindows.clear();
        windowCounter.next = 0;
        duringWindowUpdate.run = null;
        storageFailure.nextWriteFails = false;
        SidePanel._setOpen(false);
        vi.restoreAllMocks();
        openConnections.length = 0;
        replyDelivery = Permissions.permissionReply.subscribe((permission) => {
            if (permission) {
                openConnections.forEach((connection) => connection.permissionReply(permission));
            }
        });
    });

    afterEach(() => {
        replyDelivery.unsubscribe();
    });

    it('rejects the connection request when the permission popup is closed', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        closePopupWindow();

        await vi.waitFor(() =>
            expect(postMessage).toHaveBeenCalledWith({
                id: REQUEST_MSG_ID,
                payload: { error: true, code: -1, message: 'Permission rejected' },
            }),
        );
        expect(postMessage).toHaveBeenCalledTimes(1);
        expect(getStoredPermission().allowed).toBe(false);
        expect(getStoredPermission().responseDate).not.toBeNull();
    });

    it('does not reject the connection request when the popup is closed after approving', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        Permissions.handlePermissionResponse({
            type: 'permission-response',
            id: getStoredPermission().id,
            accounts: ['0x1'],
            allowed: true,
            responseDate: new Date().toISOString(),
        });
        await vi.waitFor(() => expect(getStoredPermission().allowed).toBe(true));

        closePopupWindow();

        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(postMessage).not.toHaveBeenCalledWith(rejectionPayload());
        expect(getStoredPermission().allowed).toBe(true);
    });

    // The connect page posts the response and calls window.close() without waiting for the
    // background to store it (site-connect/index.tsx handleOnSubmit), so this interleaving is the
    // normal one, not an edge case.
    it('does not reject when the popup closes immediately after approving', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        Permissions.handlePermissionResponse({
            type: 'permission-response',
            id: getStoredPermission().id,
            accounts: ['0x1'],
            allowed: true,
            responseDate: new Date().toISOString(),
        });
        closePopupWindow();

        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(postMessage).not.toHaveBeenCalledWith(rejectionPayload());
        expect(getStoredPermission().allowed).toBe(true);
    });

    // A second connect call for an origin that already has a pending request re-focuses the open
    // popup. Only that popup's closure answers the request: the stream carries every window.
    it('ignores the closure of an unrelated window while re-focusing the popup', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        await Permissions.startRequestPermissions(
            ['viewAccount'],
            connection,
            SECOND_REQUEST_MSG_ID,
        );

        closeWindow(POPUP_WINDOW_ID + 1);

        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(postMessage).not.toHaveBeenCalled();
        expect(getStoredPermission().responseDate).toBeNull();

        closeWindow();

        await vi.waitFor(() => expect(postMessage).toHaveBeenCalled());
        expect(getStoredPermission().allowed).toBe(false);
    });

    // One popup serves both calls, but the permission stores only the first call's message id, so
    // the broadcast reply names only that one. The second call is waiting on an id of its own.
    it('answers both connect calls when one popup serves two requests', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        await Permissions.startRequestPermissions(
            ['viewAccount'],
            connection,
            SECOND_REQUEST_MSG_ID,
        );

        Permissions.handlePermissionResponse({
            type: 'permission-response',
            id: getStoredPermission().id,
            accounts: ['0x1'],
            allowed: true,
            responseDate: new Date().toISOString(),
        });

        const answer = { type: 'acquire-permissions-response', result: true };
        await vi.waitFor(() => {
            expect(postMessage).toHaveBeenCalledWith({ id: REQUEST_MSG_ID, payload: answer });
            expect(postMessage).toHaveBeenCalledWith({
                id: SECOND_REQUEST_MSG_ID,
                payload: answer,
            });
        });
    });

    // The popup this request opened is gone, so the request reopens one and takes over the stored
    // record, message id and all. The first caller is still waiting on the id it was given.
    it('answers both connect calls when a vanished popup is replaced', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        vanishWindow();
        await Permissions.startRequestPermissions(
            ['viewAccount'],
            connection,
            SECOND_REQUEST_MSG_ID,
        );
        expect(getStoredPermission().requestMsgID).toBe(SECOND_REQUEST_MSG_ID);

        Permissions.handlePermissionResponse({
            type: 'permission-response',
            id: getStoredPermission().id,
            accounts: ['0x1'],
            allowed: true,
            responseDate: new Date().toISOString(),
        });

        const answer = { type: 'acquire-permissions-response', result: true };
        await vi.waitFor(() => {
            expect(postMessage).toHaveBeenCalledWith({ id: REQUEST_MSG_ID, payload: answer });
            expect(postMessage).toHaveBeenCalledWith({
                id: SECOND_REQUEST_MSG_ID,
                payload: answer,
            });
        });
        expect(postMessage).toHaveBeenCalledTimes(2);
    });

    // The user can answer while a second call is still re-focusing the popup. Nothing replays
    // that answer, so a caller that starts listening afterwards hears nothing, ever.
    it('answers a second connect call that is answered while the popup is re-focused', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        duringWindowUpdate.run = async () => {
            Permissions.handlePermissionResponse({
                type: 'permission-response',
                id: getStoredPermission().id,
                accounts: ['0x1'],
                allowed: true,
                responseDate: new Date().toISOString(),
            });
            await vi.waitFor(() => expect(getStoredPermission().allowed).toBe(true));
        };

        await Permissions.startRequestPermissions(
            ['viewAccount'],
            connection,
            SECOND_REQUEST_MSG_ID,
        );

        await vi.waitFor(() =>
            expect(postMessage).toHaveBeenCalledWith({
                id: SECOND_REQUEST_MSG_ID,
                payload: { type: 'acquire-permissions-response', result: true },
            }),
        );
    });

    // Re-focusing outlasts the answer: the popup is answered and gone by the time the browser
    // reports back. Starting the request over would throw away what the user just approved.
    it('keeps the answer when the popup closes while a second call re-focuses it', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        const permissionID = getStoredPermission().id;
        duringWindowUpdate.run = async () => {
            Permissions.handlePermissionResponse({
                type: 'permission-response',
                id: permissionID,
                accounts: ['0x1'],
                allowed: true,
                responseDate: new Date().toISOString(),
            });
            await vi.waitFor(() => expect(getStoredPermission().allowed).toBe(true));
            closeWindow();
        };

        await Permissions.startRequestPermissions(
            ['viewAccount'],
            connection,
            SECOND_REQUEST_MSG_ID,
        );

        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(getStoredPermission().allowed).toBe(true);
        expect(getStoredPermission().responseDate).not.toBeNull();
        expect(windowCounter.next).toBe(1);
        expect(postMessage).not.toHaveBeenCalledWith(rejectionPayload());
    });

    // The user disconnects in the wallet while the same origin is being approved in the popup.
    // The approval was read before the disconnect landed, and must not bring the origin back.
    it('does not let an approval revive a permission disconnected while it was answered', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        Permissions.handlePermissionResponse({
            type: 'permission-response',
            id: getStoredPermission().id,
            accounts: ['0x1'],
            allowed: true,
            responseDate: new Date().toISOString(),
        });
        await Permissions.delete(ORIGIN);

        await vi.waitFor(() => expect(postMessage).toHaveBeenCalledWith(rejectionPayload()));
        expect((storage.get('permissions') as Record<string, Permission>)[ORIGIN]).toBeUndefined();
    });

    // Each call registers its own reply once. Registering again on the way past would answer the
    // caller whose id the record happens to be carrying twice.
    it('answers each of three overlapping connect calls exactly once', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, 'm1');
        vanishWindow(POPUP_WINDOW_ID);
        await Permissions.startRequestPermissions(['viewAccount'], connection, 'm2');
        vanishWindow(POPUP_WINDOW_ID + 1);
        await Permissions.startRequestPermissions(['viewAccount'], connection, 'm3');

        Permissions.handlePermissionResponse({
            type: 'permission-response',
            id: getStoredPermission().id,
            accounts: ['0x1'],
            allowed: true,
            responseDate: new Date().toISOString(),
        });

        await vi.waitFor(() => expect(postMessage).toHaveBeenCalledTimes(3));
        const answeredIds = postMessage.mock.calls.map(([message]) => message.id).sort();
        expect(answeredIds).toEqual(['m1', 'm2', 'm3']);
    });

    // The side panel is the other place a request can be dismissed with no answer, and nothing
    // closes it on the user's behalf. Dismissing it left the dapp waiting forever.
    it('rejects a side panel request when the panel is dismissed', async () => {
        const { connection, postMessage } = createConnection();
        vi.spyOn(SidePanel, 'enableAndGoTo').mockResolvedValue(undefined);
        SidePanel._setOpen(true);

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        expect(getStoredPermission().responseDate).toBeNull();

        SidePanel._setOpen(false);

        await vi.waitFor(() =>
            expect(postMessage).toHaveBeenCalledWith({
                id: REQUEST_MSG_ID,
                payload: { error: true, code: -1, message: 'Permission rejected' },
            }),
        );
        expect(getStoredPermission().allowed).toBe(false);
    });

    // Storing the answer can fail. Dropping it silently leaves the dapp waiting on a reply that
    // the torn-down pipeline will never send.
    it('answers the dapp when storing the answer fails', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        storageFailure.nextWriteFails = true;
        Permissions.handlePermissionResponse({
            type: 'permission-response',
            id: getStoredPermission().id,
            accounts: ['0x1'],
            allowed: true,
            responseDate: new Date().toISOString(),
        });

        await vi.waitFor(() => expect(postMessage).toHaveBeenCalledWith(rejectionPayload()));
        expect(getStoredPermission().responseDate).toBeNull();
    });

    // Wallets upgrading from an earlier version already have records on disk. Nothing here
    // changes their shape, and nothing may take a grant away from them.
    it('keeps permissions granted by an earlier version working', async () => {
        const { connection } = createConnection();
        storage.set('permissions', {
            [ORIGIN]: {
                id: 'granted-by-an-earlier-version',
                accounts: ['0xA', '0xB'],
                allowed: true,
                createdDate: '2024-01-01T00:00:00.000Z',
                origin: ORIGIN,
                favIcon: 'https://dapp.test/favicon.ico',
                permissions: ['viewAccount'],
                responseDate: '2024-01-01T00:00:10.000Z',
                requestMsgID: 'a-message-id-from-before',
            },
        });

        expect(await Permissions.hasPermissions(ORIGIN, ['viewAccount'])).toBe(true);
        expect(await Permissions.hasPermissions(ORIGIN, ['viewAccount'], null, '0xA')).toBe(true);
        expect(await Permissions.hasPermissions(ORIGIN, ['viewAccount'], null, '0xC')).toBe(false);

        await Permissions.startRequestPermissions(
            ['suggestTransactions'],
            connection,
            REQUEST_MSG_ID,
        );

        const reRequested = getStoredPermission();
        expect(reRequested.id).toBe('granted-by-an-earlier-version');
        expect(reRequested.permissions).toEqual(['viewAccount', 'suggestTransactions']);
        expect(reRequested.accounts).toEqual(['0xA', '0xB']);
    });

    // The prompt on screen lists what the user is approving. A request arriving behind it reuses
    // the same record and the same prompt url, so widening that list would approve what was never
    // shown.
    it('does not widen a request that the open prompt already shows', async () => {
        const { connection } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        vanishWindow();
        await Permissions.startRequestPermissions(
            ['viewAccount', 'suggestTransactions'],
            connection,
            SECOND_REQUEST_MSG_ID,
        );

        expect(getStoredPermission().permissions).toEqual(['viewAccount']);

        Permissions.handlePermissionResponse({
            type: 'permission-response',
            id: getStoredPermission().id,
            accounts: ['0x1'],
            allowed: true,
            responseDate: new Date().toISOString(),
        });

        await vi.waitFor(() => expect(getStoredPermission().allowed).toBe(true));
        expect(await Permissions.hasPermissions(ORIGIN, ['suggestTransactions'])).toBe(false);
        expect(await Permissions.hasPermissions(ORIGIN, ['viewAccount'])).toBe(true);
    });

    // The panel has no window id to re-focus, so every repeat call used to start the request over,
    // resetting what the panel displays and subscribing again to the panel closing.
    it('re-asserts the side panel instead of restarting the request', async () => {
        const { connection } = createConnection();
        const enableAndGoTo = vi.spyOn(SidePanel, 'enableAndGoTo').mockResolvedValue(undefined);
        SidePanel._setOpen(true);

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        await Permissions.startRequestPermissions(
            ['viewAccount', 'suggestTransactions'],
            connection,
            SECOND_REQUEST_MSG_ID,
        );

        expect(getStoredPermission().requestMsgID).toBe(REQUEST_MSG_ID);
        expect(getStoredPermission().permissions).toEqual(['viewAccount']);
        expect(enableAndGoTo).toHaveBeenCalledTimes(2);
    });

    // A permission record outlives the request that created it, so the closure of a popup that a
    // later request has already replaced must not answer that later request.
    it('does not reject a new request with the closure of the popup it replaced', async () => {
        const { connection, postMessage } = createConnection();

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        vanishWindow();
        await Permissions.startRequestPermissions(
            ['viewAccount'],
            connection,
            SECOND_REQUEST_MSG_ID,
        );

        closeWindow(POPUP_WINDOW_ID);

        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(getStoredPermission().responseDate).toBeNull();
        expect(postMessage).not.toHaveBeenCalledWith(rejectionPayload());
    });

    // Revoking runs while an approval is still being written. Both rewrite the whole permissions
    // record, so whichever reads first would otherwise restore what the other had just changed.
    it('keeps a revocation that overlaps an approval being stored', async () => {
        const { connection } = createConnection();
        createConnection(OTHER_ORIGIN);
        storage.set('permissions', {
            [OTHER_ORIGIN]: grantedPermission(OTHER_ORIGIN, ['0x1', '0x2']),
        });

        await Permissions.startRequestPermissions(['viewAccount'], connection, REQUEST_MSG_ID);
        Permissions.handlePermissionResponse({
            type: 'permission-response',
            id: getStoredPermission().id,
            accounts: ['0x1'],
            allowed: true,
            responseDate: new Date().toISOString(),
        });
        await Permissions.ensurePermissionAccountsUpdated([{ address: '0x2' }]);

        await vi.waitFor(() => expect(getStoredPermission().allowed).toBe(true));
        const stored = storage.get('permissions') as Record<string, Permission>;
        expect(stored[OTHER_ORIGIN].accounts).toEqual(['0x2']);
    });

    // Both origins lose the same account at once. Every revocation rewrites the whole permissions
    // record, so run together they read one snapshot and the last write restores the others.
    it('disconnects a removed account from every origin that had it', async () => {
        storage.set('permissions', {
            [ORIGIN]: grantedPermission(ORIGIN, ['0x1', '0x2']),
            [OTHER_ORIGIN]: grantedPermission(OTHER_ORIGIN, ['0x1', '0x2']),
        });

        await Permissions.ensurePermissionAccountsUpdated([{ address: '0x2' }]);

        const stored = storage.get('permissions') as Record<string, Permission>;
        expect(stored[ORIGIN].accounts).toEqual(['0x2']);
        expect(stored[OTHER_ORIGIN].accounts).toEqual(['0x2']);
    });
});
