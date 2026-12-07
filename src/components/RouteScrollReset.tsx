import {scrollPageTo} from '../utils/scrollController';
import { useLayoutEffect } from 'react';

/** Run after the real lazy page commits, not before navigation has rendered it. */
export function RouteScrollReset({ routeKey }: { routeKey: string }) {
  useLayoutEffect(() => {
    const html = document.documentElement;
    const old = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    scrollPageTo(0,false);
    const frame = requestAnimationFrame(() => {
      scrollPageTo(0,false);
      html.style.scrollBehavior = old;
    });
    return () => {
      cancelAnimationFrame(frame);
      html.style.scrollBehavior = old;
    };
  }, [routeKey]);
  return null;
}
