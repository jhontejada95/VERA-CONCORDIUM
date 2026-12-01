import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

/** `product` is the customer-facing layer (Home View / Executive View); `audit` is the Audit / Judge Mode. */
export type ViewMode = 'product' | 'audit';

/** View mode lives in the URL (`?view=audit`) so a judge can share a deep link straight into the audit layer. */
export function useViewMode() {
  const [params, setParams] = useSearchParams();
  const mode: ViewMode = params.get('view') === 'audit' ? 'audit' : 'product';

  const setMode = useCallback(
    (next: ViewMode) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          if (next === 'audit') p.set('view', 'audit');
          else p.delete('view');
          return p;
        },
        { replace: true }
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [setParams]
  );

  return [mode, setMode] as const;
}
