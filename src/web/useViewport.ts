/**
 * useViewport — coarse classification of the visible viewport.
 *
 * 'mobile' means "narrow + touch-first" (≤767px wide). Everything else is 'desktop'.
 * Components switch entire layout trees on this, so further refinement (tablet,
 * landscape phones) lives in CSS media queries on the desktop branch.
 *
 * Detection uses `matchMedia` so layout updates instantly on rotate / window resize
 * without re-rendering on every resize event.
 */

import { useEffect, useState } from 'react';

export type Viewport = 'desktop' | 'mobile';

const MOBILE_QUERY = '(max-width: 767px)';

function readInitial(): Viewport {
  if (typeof window === 'undefined') return 'desktop';
  return window.matchMedia(MOBILE_QUERY).matches ? 'mobile' : 'desktop';
}

export function useViewport(): Viewport {
  const [viewport, setViewport] = useState<Viewport>(readInitial);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(MOBILE_QUERY);
    const handler = (e: MediaQueryListEvent) => setViewport(e.matches ? 'mobile' : 'desktop');
    mq.addEventListener('change', handler);
    // Re-sync on mount in case the matchMedia result changed between SSR + hydration.
    setViewport(mq.matches ? 'mobile' : 'desktop');
    return () => mq.removeEventListener('change', handler);
  }, []);

  return viewport;
}
