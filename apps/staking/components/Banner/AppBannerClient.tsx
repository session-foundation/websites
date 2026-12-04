'use client';

import HardForkBanner from '@/components/Banner/HardForkBanner';
import { useIsAppPath } from '@/hooks/useIsAppPath';
import { type ReactNode, useEffect, useRef } from 'react';

/**
 * The banners above the header. Their total height is kept in `--banner-height`, which
 * `--screen-without-header` subtracts, so screen-high columns still fit under them.
 */
export function AppBannerClient({ serverBanners }: { serverBanners: ReactNode }) {
  const isAppPath = useIsAppPath();
  const ref = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the container mounts and unmounts with isAppPath
  useEffect(() => {
    const root = document.documentElement;
    const element = ref.current;
    if (!element) {
      root.style.removeProperty('--banner-height');
      return;
    }
    const observer = new ResizeObserver(() =>
      root.style.setProperty('--banner-height', `${element.offsetHeight}px`)
    );
    observer.observe(element);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--banner-height');
    };
  }, [isAppPath]);

  return isAppPath ? (
    <div ref={ref}>
      <HardForkBanner />
      {serverBanners}
    </div>
  ) : null;
}
