// Copyright (c) 2026 IOTA Stiftung
// SPDX-License-Identifier: Apache-2.0

import { Panel, Title } from '@iota/apps-ui-kit';
import { type ReactNode } from 'react';
import { PageSectionAnchor, PageSectionNav, type PageSectionNavItem } from '~/components/ui';
import { useAddressBalanceSummary } from '~/hooks';
import { ErrorBoundary } from '../error-boundary';
import { AddressStakingTab } from './AddressStakingTab';
import { OwnedCoins } from '../owned-coins';
import { OwnedObjects } from '../owned-objects';
import { TransactionsForAddress } from '../transactions';

enum AddressPageSectionId {
    Portfolio = 'portfolio-section',
    Activity = 'activity-section',
    Staking = 'staking-section',
}

/**
 * A section contributed by the page that owns this content, so that an account type can add its own
 * sections to the nav without this shared component knowing anything about them. Content brings its
 * own panel, since a section may hold more than one.
 */
export interface AddressPageExtraSection extends AddressPageSection {
    /** Where the section sits relative to Activity. Defaults to before it. */
    placement?: AddressPageSectionPlacement;
}

export enum AddressPageSectionPlacement {
    BeforeActivity = 'before-activity',
    AfterActivity = 'after-activity',
}

interface AddressPageSection extends PageSectionNavItem {
    content: ReactNode;
}

interface AddressPageContentProps {
    address: string;
    extraSections?: AddressPageExtraSection[];
}

export function AddressPageContent({
    address,
    extraSections = [],
}: AddressPageContentProps): JSX.Element {
    const {
        stakedBalance,
        timelockedStakedBalance,
        timelockedBalance,
        isLoadingStaked,
        isLoadingTimelockedStaked,
        isLoadingTimelocked,
        isStakedErrored,
        isTimelockedStakedErrored,
        isTimelockedErrored,
    } = useAddressBalanceSummary(address);

    const isLoadingStakingData =
        isLoadingStaked || isLoadingTimelockedStaked || isLoadingTimelocked;
    const isStakingDataErrored =
        isStakedErrored || isTimelockedStakedErrored || isTimelockedErrored;
    const hasStakingData =
        stakedBalance > 0n || timelockedStakedBalance > 0n || timelockedBalance > 0n;
    const showStakingSection = isLoadingStakingData || isStakingDataErrored || hasStakingData;

    const sections: AddressPageSection[] = [
        {
            id: AddressPageSectionId.Portfolio,
            label: 'Portfolio',
            content: (
                <Panel>
                    <div className="py-sm">
                        <Title title="Portfolio" />
                    </div>
                    <div className="flex flex-col gap-2xl px-md--rs py-md md:py-sm">
                        <OwnedCoins id={address} />
                        <OwnedObjects id={address} />
                    </div>
                </Panel>
            ),
        },
        ...(showStakingSection
            ? [
                  {
                      id: AddressPageSectionId.Staking,
                      label: 'Staking',
                      content: (
                          <Panel>
                              <div className="py-sm">
                                  <Title title="Staking" />
                              </div>
                              <div className="h-full min-h-14 px-md--rs py-md md:py-sm">
                                  <AddressStakingTab address={address} />
                              </div>
                          </Panel>
                      ),
                  },
              ]
            : []),
        ...extraSections.filter(
            ({ placement }) => placement !== AddressPageSectionPlacement.AfterActivity,
        ),
        {
            id: AddressPageSectionId.Activity,
            label: 'Activity',
            content: (
                <Panel>
                    <div className="py-sm">
                        <Title title="Activity" />
                    </div>
                    <div
                        data-testid="tx"
                        className="relative h-full min-h-14 overflow-auto px-md--rs py-md md:py-sm"
                    >
                        <TransactionsForAddress address={address} view="activity" />
                    </div>
                </Panel>
            ),
        },
        ...extraSections.filter(
            ({ placement }) => placement === AddressPageSectionPlacement.AfterActivity,
        ),
    ];

    return (
        <div className="flex flex-col gap-2xl">
            <PageSectionNav sections={sections} />
            <ErrorBoundary>
                <div className="flex flex-col gap-lg">
                    {sections.map(({ id, content }) => (
                        <PageSectionAnchor key={id} id={id}>
                            <div className="flex flex-col gap-lg">{content}</div>
                        </PageSectionAnchor>
                    ))}
                </div>
            </ErrorBoundary>
        </div>
    );
}
