import { NodeCard, NodeCardTitle } from '@/components/NodeCard';
import { TokenLabel } from '@/components/TokenLabel';
import { StakedNodeDataTestId } from '@/testing/data-test-ids';
import {
  StatusIndicator,
  type StatusIndicatorVariants,
} from '@session/ui/components/StatusIndicator';
import { cn } from '@session/ui/lib/utils';
import { type HTMLAttributes, type MouseEvent, type ReactNode, forwardRef, useRef } from 'react';
import type { Address } from 'viem';

type StakeCardProps = HTMLAttributes<HTMLDivElement> & {
  toggleId: string;
  'data-testid': string;
  title: string;
  statusIndicatorColor: StatusIndicatorVariants['status'];
  /** The token the node or contract stakes, labelled after the status */
  token?: Address;
  operatorAddress?: Address;
  isDetailedView?: boolean;
};

const StakeCard = forwardRef<HTMLDivElement, StakeCardProps>(
  (
    {
      className,
      toggleId,
      statusIndicatorColor,
      title,
      token,
      operatorAddress,
      isDetailedView,
      children,
      onClick,
      ...props
    },
    ref
  ) => {
    // A pinned tooltip closes on pointer down, so whether the click only dismissed one is read then.
    const dismissedTooltip = useRef(false);
    const noteTooltipDismissal = () => {
      dismissedTooltip.current = !!document.querySelector('[data-tooltip-pinned]');
    };

    // In the simple view, a click anywhere on the card expands or collapses it, unless a control
    // or tooltip takes it, it only dismisses a pinned tooltip, or it ends a text selection.
    // Tooltip triggers count as controls: expanding hides the collapsed key a pinned tooltip is
    // anchored to, which strands it at the top-left.
    const toggleOnCardClick = (event: MouseEvent<HTMLDivElement>) => {
      onClick?.(event);
      if (isDetailedView || event.defaultPrevented || dismissedTooltip.current) return;
      const target = event.target as HTMLElement;
      // React bubbles a portal's clicks through its owner: a dialog opened from the card is not the card.
      if (!event.currentTarget.contains(target)) return;
      if (
        target.closest(
          'a, button, input, label, select, textarea, [role="button"], [aria-haspopup], [data-copies-on-click], [data-radix-popper-content-wrapper]'
        )
      )
        return;
      if (window.getSelection()?.toString()) return;
      (document.getElementById(toggleId) as HTMLInputElement | null)?.click();
    };

    return (
      <NodeCard
        ref={ref}
        {...props}
        onPointerDownCapture={noteTooltipDismissal}
        onClick={toggleOnCardClick}
        // `stake-card` is what `card-expanded:` looks for: `peer-checked` reaches siblings only.
        className={cn(
          'stake-card',
          isDetailedView && 'detailed-card',
          className,
          !isDetailedView && 'cursor-pointer'
        )}
        data-testid={props['data-testid']}
      >
        {!isDetailedView ? (
          <input id={toggleId} type="checkbox" className="peer hidden appearance-none" />
        ) : null}
        <StatusIndicator
          status={statusIndicatorColor}
          data-testid={StakedNodeDataTestId.Indicator}
        />
        <NodeCardTitle className="mx-1" data-testid={StakedNodeDataTestId.Title}>
          {title}
        </NodeCardTitle>
        {token ? <TokenLabel token={token} className="me-1" /> : null}
        {children}
      </NodeCard>
    );
  }
);
StakeCard.displayName = 'StakeCard';

export type OrderableComponents =
  | 'status'
  | 'contributors'
  | 'notification'
  | 'grandfathering'
  | 'snKey'
  | 'version'
  | 'unlockTimer'
  | 'updateSmall'
  | 'rewardTimer'
  | 'uptimeTimer'
  | 'operatorAddress'
  | 'beneficiaryAddress'
  | 'stake'
  | 'fee'
  | 'actionButton'
  | 'expandButton';

export enum VIEW_MODE {
  SIMPLE = 0,
  DETAILED = 1,
}

export const getOrderingForMode = (mode: VIEW_MODE): Array<OrderableComponents> => {
  switch (mode) {
    case VIEW_MODE.DETAILED:
      return [
        'status',
        'snKey',
        'stake',
        'fee',
        'beneficiaryAddress',
        'operatorAddress',
        'version',
        'unlockTimer',
        'updateSmall',
        'rewardTimer',
        'uptimeTimer',
        'contributors',
        'notification',
        'grandfathering',
        'actionButton',
      ];
    default:
      // The contributors come last in the header row: they change width as the card expands, and
      // would slide a button or link placed after them from under the pointer.
      return [
        'status',
        'notification',
        'grandfathering',
        'contributors',
        'expandButton',
        'unlockTimer',
        'updateSmall',
        'rewardTimer',
        'uptimeTimer',
        'version',
        'snKey',
        'beneficiaryAddress',
        'stake',
        'operatorAddress',
        'fee',
        'actionButton',
      ];
  }
};

export type ComponentData = {
  id: OrderableComponents;
  component: ReactNode;
};

export const renderOrderedComponents = (
  isDetailedView: boolean,
  componentData: Array<ComponentData>
) => {
  const ordering = getOrderingForMode(isDetailedView ? VIEW_MODE.DETAILED : VIEW_MODE.SIMPLE);
  return ordering.map((id) => {
    const item = componentData.find((comp) => comp.id === id);
    if (item) {
      return item.component;
    }
    return null;
  });
};

export { StakeCard };
