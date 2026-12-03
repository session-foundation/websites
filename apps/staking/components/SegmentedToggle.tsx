'use client';

import { cn } from '@session/ui/lib/utils';

export type SegmentedToggleOption<T> = {
  value: T;
  label: string;
  /** Each option has its own id, so a test can press one without reading its label */
  testId: string;
};

/** A row of buttons of which one is pressed: a filter or a switch between a few values. */
export function SegmentedToggle<T>({
  label,
  options,
  value,
  onChange,
  compact,
  className,
}: {
  /** Names the group for assistive technology */
  label: string;
  options: Array<SegmentedToggleOption<T>>;
  value: T;
  onChange: (value: T) => void;
  /** Smaller below `sm`, for a toggle that shares a header row */
  compact?: boolean;
  className?: string;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset brings its own border and legend layout
    <div
      role="group"
      aria-label={label}
      className={cn(
        'flex flex-row overflow-hidden rounded-lg border border-session-green/30',
        compact ? 'text-xs sm:text-sm' : 'text-sm',
        className
      )}
    >
      {options.map((option) => (
        <button
          key={option.testId}
          type="button"
          onClick={() => onChange(option.value)}
          aria-pressed={value === option.value}
          data-testid={option.testId}
          className={cn(
            'py-1 transition-colors',
            compact ? 'px-2 sm:px-3' : 'px-3',
            value === option.value
              ? 'bg-session-green text-session-black'
              : 'hover:bg-session-green/10'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
