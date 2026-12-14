// Copyright (c) Mysten Labs, Inc.
// Modifications Copyright (c) 2025 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { ALL_PERMISSION_TYPES, isValidPermissionTypes } from '_payloads/permissions';
import type { Permission, PermissionResponse, PermissionType } from '_payloads/permissions';
import mitt from 'mitt';
import {
    catchError,
    concatMap,
    filter,
    from,
    mergeWith,
    of,
    share,
    Subject,
    take,
    takeUntil,
} from 'rxjs';
import type { Observable, Subscription } from 'rxjs';
import { v4 as uuidV4 } from 'uuid';
import Browser from 'webextension-polyfill';

import type { ContentScriptConnection } from './connections/contentScriptConnection';
import Tabs from './tabs';
import { Window, windowRemovedStream } from './window';
import { SidePanel } from '_src/polyfills/sidepanel';

const PERMISSIONS_STORAGE_KEY = 'permissions';
const PERMISSION_UI_URL = `${Browser.runtime.getURL('ui.html')}#/dapp/connect/`;
const PERMISSION_UI_URL_REGEX = new RegExp(`${PERMISSION_UI_URL}([0-9a-f-]+$)`, 'i');

/** A popup closing answers the request it was opened for, and only that one. */
type PermissionWindowClosure = {
    type: 'permission-window-closure';
    permissionID: string;
    requestMsgID: string;
};

type PermissionEvents = {
    connectedAccountsChanged: {
        origin: string;
        accounts: string[];
    };
};

class Permissions {
    #events = mitt<PermissionEvents>();
    #_permissionWindows: Map<string, number | 'sidepanel'> = new Map();
    #windowClosures = new Subject<PermissionWindowClosure>();
    /**
     * Every write rewrites the whole permissions record, so two overlapping writers would each
     * read the same snapshot and the later one would restore what the earlier had removed. That
     * is how a dapp kept an account the user had deleted. Writes queue here instead.
     */
    #writes: Promise<unknown> = Promise.resolve();

    /**
     * Reads the permissions record, applies `change` to it and writes it back, with no other
     * write interleaving. `change` must not await anything that writes, or it will deadlock.
     */
    async #updatePermissions(change: (permissions: Record<string, Permission>) => void) {
        const write = this.#writes.then(async () => {
            const permissions = await this.getPermissions();
            change(permissions);
            await Browser.storage.local.set({ [PERMISSIONS_STORAGE_KEY]: permissions });
        });
        this.#writes = write.catch(() => undefined);
        return write;
    }

    public static getUiUrl(permissionID: string) {
        return `${PERMISSION_UI_URL}${encodeURIComponent(permissionID)}`;
    }

    public static isPermissionUiUrl(url: string) {
        return PERMISSION_UI_URL_REGEX.test(url);
    }

    public static getPermissionIDFromUrl(url: string) {
        const match = PERMISSION_UI_URL_REGEX.exec(url);
        if (match) {
            return match[1];
        }
        return null;
    }

    private _permissionResponses: Subject<PermissionResponse> = new Subject();
    //NOTE: we need at least one subscription in order for this to handle permission requests
    public readonly permissionReply: Observable<Permission | null>;

    constructor() {
        this.permissionReply = this._permissionResponses.pipe(
            mergeWith(
                this.#windowClosures,
                Tabs.onRemoved.pipe(
                    filter((aTab) => {
                        return (
                            Permissions.isPermissionUiUrl(aTab.url || '') &&
                            !aTab.nextUrl?.includes('/locked')
                        );
                    }),
                ),
            ),
            concatMap((data) =>
                from(
                    (async () => {
                        let permissionID: string | null;
                        let closedRequestMsgID: string | null = null;
                        const response: Partial<Permission> = {
                            allowed: false,
                            accounts: [],
                            responseDate: new Date().toISOString(),
                        };
                        if ('url' in data) {
                            permissionID = Permissions.getPermissionIDFromUrl(data.url || '');
                        } else if (data.type === 'permission-window-closure') {
                            permissionID = data.permissionID;
                            closedRequestMsgID = data.requestMsgID;
                        } else {
                            permissionID = data.id;
                            response.allowed = data.allowed;
                            response.accounts = data.accounts;
                            response.responseDate = data.responseDate;
                        }
                        let aPermissionRequest: Permission | null = null;
                        if (permissionID) {
                            aPermissionRequest = await this.getPermissionByID(permissionID);
                        }
                        // A permission id outlives the request that created it: a new request
                        // for the same origin reuses the record. Only the request the popup was
                        // opened for is answered by that popup closing.
                        if (
                            aPermissionRequest &&
                            this.isPendingPermissionRequest(aPermissionRequest) &&
                            (closedRequestMsgID === null ||
                                aPermissionRequest.requestMsgID === closedRequestMsgID)
                        ) {
                            const finalPermission: Permission = {
                                ...aPermissionRequest,
                                ...response,
                            };
                            return finalPermission;
                        }
                        // ignore the event
                        return null;
                    })(),
                ).pipe(
                    filter((data) => data !== null),
                    concatMap((permission) =>
                        from(
                            (async () => {
                                if (permission) {
                                    // The request was read before this write. Disconnecting, or
                                    // a newer request for the same origin, may have replaced it
                                    // since; neither is something an older answer may overwrite.
                                    const answered = (await this.storeAnswer(permission))
                                        ? permission
                                        : { ...permission, allowed: false, accounts: [] };
                                    this.#_permissionWindows.delete(answered.id);
                                    this.#events.emit('connectedAccountsChanged', {
                                        origin: answered.origin,
                                        accounts: answered.allowed ? answered.accounts : [],
                                    });
                                    return answered;
                                }
                                return null;
                            })(),
                        ).pipe(
                            // Losing the write loses the answer. Reporting a rejection keeps the
                            // dapp from waiting on a reply that the torn-down pipeline will never
                            // send, and leaves the request on record for the user to answer again.
                            catchError(() =>
                                of(permission && { ...permission, allowed: false, accounts: [] }),
                            ),
                        ),
                    ),
                ),
            ),
            // we ignore any errors and continue to handle other requests
            // TODO: expose those errors to dapp?
            catchError((_error, originalSource) => originalSource),
            share(),
        );
    }

    public async startRequestPermissions(
        permissionTypes: readonly PermissionType[],
        connection: ContentScriptConnection,
        requestMsgID: string,
    ): Promise<Permission | null> {
        if (!isValidPermissionTypes(permissionTypes)) {
            throw new Error(
                `Invalid permission types. Allowed type are ${ALL_PERMISSION_TYPES.join(', ')}`,
            );
        }
        const { origin } = connection;
        const existingPermission = await this.getPermission(origin);
        const hasPendingRequest = await this.hasPendingPermissionRequest(
            origin,
            existingPermission,
        );
        if (hasPendingRequest && existingPermission) {
            // Before the awaits below: the user can answer while this is still re-focusing, and
            // the reply is not replayed to whoever subscribes afterwards.
            const waitingForOpenRequest = this.replyWhenResolved(
                existingPermission.id,
                connection,
                requestMsgID,
            );
            const windowId = this.#_permissionWindows.get(existingPermission.id);
            if (windowId === 'sidepanel') {
                // The panel is already showing this request. Re-assert it and wait, the way a
                // popup is re-focused: starting the request over would reset what it displays.
                await SidePanel.enableAndGoTo(Permissions.getUiUrl(existingPermission.id));
                return null;
            }
            if (typeof windowId === 'number') {
                const highlightedWindowId = await this.highlightWindow(windowId);
                if (highlightedWindowId) {
                    this.#_permissionWindows.set(existingPermission.id, highlightedWindowId);
                    // Only this popup's closure answers this request, and only once:
                    // `windowRemovedStream` carries every window and never completes, so an
                    // unfiltered subscription rejects the request when any other window closes
                    // and keeps listening long after the request is gone.
                    windowRemovedStream
                        .pipe(
                            filter((removedWindowId) => removedWindowId === highlightedWindowId),
                            take(1),
                        )
                        .subscribe(() => {
                            this.handleWindowClosureAsRejection(
                                existingPermission.id,
                                existingPermission.requestMsgID,
                            );
                        });
                    return null;
                }
            }
            // Re-focusing failed, so a fresh popup follows. The user may have answered while it
            // was being tried, and re-creating the request below would throw that answer away.
            // The caller was told the moment it resolved, by the subscription above.
            if (!(await this.hasPendingPermissionRequest(origin))) {
                return null;
            }
            // A fresh request follows and this call owns it, so the broadcast answers this
            // caller. Left subscribed, the older request's answer would reach it as well.
            waitingForOpenRequest.unsubscribe();
        }

        const pRequest = await this.createPermissionRequest(
            connection.origin,
            permissionTypes,
            connection.originFavIcon,
            requestMsgID,
            connection.pagelink,
        );

        this.replyWhenResolved(pRequest.id, connection, requestMsgID);

        if (SidePanel.isOpen()) {
            await SidePanel.enableAndGoTo(Permissions.getUiUrl(pRequest.id));
            // Popup windows have random unique IDs as you might end up with multiple of them
            // In the other hand sidepanels are not windows and there is only ever one
            // So here we define an unique ID ('sidepanel') just for the sidepanel so that it integrates with the ID system
            this.#_permissionWindows.set(pRequest.id, 'sidepanel');
            SidePanel.closed.pipe(take(1), takeUntil(connection.onDisconnect)).subscribe(() => {
                this.handleWindowClosureAsRejection(pRequest.id, pRequest.requestMsgID);
            });
            return null;
        }

        const pWindow = new Window(Permissions.getUiUrl(pRequest.id));
        const windowClosedStream = await pWindow.show();

        windowClosedStream.subscribe(() => {
            this.handleWindowClosureAsRejection(pRequest.id, pRequest.requestMsgID);
        });

        if (pWindow.id) {
            this.#_permissionWindows.set(pRequest.id, pWindow.id);
        }
        return null;
    }

    /**
     * A permission stores one request id, but several calls can be waiting on it: a second connect
     * call for the same origin re-focuses the open popup and keeps waiting, and a re-focus that
     * fails hands the stored id to the newer call. Whoever holds the stored id is answered by the
     * reply the background broadcasts, so this answers the caller that does not, which would
     * otherwise wait for a reply that never carries its id.
     */
    private replyWhenResolved(
        permissionID: string,
        connection: ContentScriptConnection,
        requestMsgID: string,
    ): Subscription {
        return this.permissionReply
            .pipe(
                filter((reply): reply is Permission => reply?.id === permissionID),
                take(1),
                takeUntil(connection.onDisconnect),
            )
            .subscribe((reply) => {
                if (reply.requestMsgID !== requestMsgID) {
                    connection.permissionReply(reply, requestMsgID);
                }
            });
    }

    /**
     * A closed popup answers the request the same way the user does, so it goes through the same
     * queue rather than writing the permission itself. Two writers racing over one record was how
     * a closure could overwrite the approval the user had just given.
     */
    private handleWindowClosureAsRejection(permissionID: string, requestMsgID: string): void {
        this.#windowClosures.next({
            type: 'permission-window-closure',
            permissionID,
            requestMsgID,
        });
    }

    public handlePermissionResponse(response: PermissionResponse) {
        this._permissionResponses.next(response);
    }

    public async getPermissions(): Promise<Record<string, Permission>> {
        return (await Browser.storage.local.get({ [PERMISSIONS_STORAGE_KEY]: {} }))[
            PERMISSIONS_STORAGE_KEY
        ];
    }

    public async getPermission(
        origin: string,
        permission?: Permission | null,
    ): Promise<Permission | null> {
        if (permission && permission.origin !== origin) {
            throw new Error(
                `Provided permission has different origin from the one provided. "${permission.origin} !== ${origin}"`,
            );
        }
        if (permission) {
            return permission;
        }
        const permissions = await this.getPermissions();
        return permissions[origin] || null;
    }

    public async hasPendingPermissionRequest(
        origin: string,
        permission?: Permission | null,
    ): Promise<boolean> {
        const existingPermission = await this.getPermission(origin, permission);
        return !!existingPermission && this.isPendingPermissionRequest(existingPermission);
    }

    public async hasPermissions(
        origin: string,
        permissionTypes: readonly PermissionType[],
        permission?: Permission | null,
        address?: string,
    ): Promise<boolean> {
        const existingPermission = await this.getPermission(origin, permission);
        return Boolean(
            existingPermission &&
            existingPermission.allowed &&
            permissionTypes.every((permissionType) =>
                existingPermission.permissions.includes(permissionType),
            ) &&
            (!address || (address && existingPermission.accounts.includes(address))),
        );
    }

    public async delete(origin: string, specificAccounts: string[] = []) {
        let remainingAccounts: string[] | null = null;
        await this.#updatePermissions((permissions) => {
            const thePermission = permissions[origin];
            if (!thePermission) {
                return;
            }
            remainingAccounts = specificAccounts.length
                ? thePermission.accounts.filter(
                      (anAccount) => !specificAccounts.includes(anAccount),
                  )
                : [];
            if (!remainingAccounts.length) {
                delete permissions[origin];
            } else {
                thePermission.accounts = remainingAccounts;
            }
        });
        if (remainingAccounts !== null) {
            this.#events.emit('connectedAccountsChanged', {
                origin,
                accounts: remainingAccounts,
            });
        }
    }

    public async ensurePermissionAccountsUpdated(accounts: { address: string }[]) {
        const allPermissions = await this.getPermissions();
        const availableAccountsIndex = accounts.reduce<Record<string, boolean>>(
            (acc, { address }) => {
                acc[address] = true;
                return acc;
            },
            {},
        );
        // Each delete rewrites the whole permissions record, so these run one at a time: started
        // together they would all read the same snapshot and the last write would drop the rest,
        // leaving a dapp connected to an account the user has removed.
        for (const [origin, { accounts: grantedAccounts, allowed }] of Object.entries(
            allPermissions,
        )) {
            if (!allowed) {
                continue;
            }
            const accountsToDisconnect = grantedAccounts.filter(
                (anAddress) => !availableAccountsIndex[anAddress],
            );
            if (accountsToDisconnect.length) {
                await this.delete(origin, accountsToDisconnect);
            }
        }
    }

    public on = this.#events.on;

    public off = this.#events.off;

    private async createPermissionRequest(
        origin: string,
        permissionTypes: readonly PermissionType[],
        favIcon: string | undefined,
        requestMsgID: string,
        pagelink?: string | undefined,
    ): Promise<Permission> {
        let request: Permission | null = null;
        // Built inside the queue, from the record as it is now: a disconnect may have landed
        // since the caller read it, and reusing that stale copy would put it back.
        await this.#updatePermissions((permissions) => {
            const existing = permissions[origin];
            if (existing) {
                const wasPending = existing.responseDate === null;
                if (existing.allowed) {
                    permissionTypes.forEach((aPermission) => {
                        if (!existing.permissions.includes(aPermission)) {
                            existing.permissions.push(aPermission);
                        }
                    });
                } else if (!wasPending) {
                    existing.permissions = permissionTypes as PermissionType[];
                }
                // A prompt already on screen names what the user is about to approve. A request
                // arriving behind it reuses this record and its id, so widening the list here
                // would have the user approve permissions the prompt never showed them.
                existing.allowed = null;
                existing.responseDate = null;
                existing.requestMsgID = requestMsgID;
                request = existing;
            } else {
                request = {
                    id: uuidV4(),
                    accounts: [],
                    allowed: null,
                    createdDate: new Date().toISOString(),
                    origin,
                    favIcon,
                    pagelink,
                    permissions: permissionTypes as PermissionType[],
                    responseDate: null,
                    requestMsgID,
                };
                permissions[origin] = request;
            }
        });
        return request!;
    }

    /** Stores an answer, unless the request it answers is no longer the one on record. */
    private async storeAnswer(answer: Permission): Promise<boolean> {
        let stored = false;
        await this.#updatePermissions((permissions) => {
            const current = permissions[answer.origin];
            stored =
                current?.id === answer.id &&
                current.requestMsgID === answer.requestMsgID &&
                current.responseDate === null;
            if (stored) {
                permissions[answer.origin] = answer;
            }
        });
        return stored;
    }

    private async getPermissionByID(id: string) {
        const permissions = await this.getPermissions();
        for (const aPermission of Object.values(permissions)) {
            if (aPermission.id === id) {
                return aPermission;
            }
        }
        return null;
    }

    private isPendingPermissionRequest(permissionRequest: Permission) {
        return permissionRequest.responseDate === null;
    }

    private async highlightWindow(windowId: number): Promise<number | null> {
        try {
            const window = await Browser.windows.get(windowId);

            if (!window?.id) {
                return null;
            }

            const pUpdatedWindow = await Browser.windows.update(window.id, {
                drawAttention: true,
                focused: true,
            });
            return pUpdatedWindow.id || null;
        } catch {
            return null;
        }
    }
}

const permissions = new Permissions();
export default permissions;
