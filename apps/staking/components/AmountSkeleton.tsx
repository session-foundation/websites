import { cn } from '@session/ui/lib/utils';

/** Holds an amount's place on its line while it loads, so nothing moves when it arrives. */
export function AmountSkeleton({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-block h-[0.9em] w-[10ch] animate-pulse rounded-md bg-muted align-[-0.1em]',
        className
      )}
    />
  );
}
