import React, { useSyncExternalStore } from 'react';
import { Loader2 } from 'lucide-react';
import { subscribeColdStart, getColdStartState } from '../../services/coldStartStore';

const ColdStartBanner = () => {
  const isWakingUp = useSyncExternalStore(subscribeColdStart, getColdStartState, getColdStartState);

  if (!isWakingUp) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-50 w-full bg-amber-50 dark:bg-amber-950/95 border-b border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-100 px-4 py-2.5 shadow-sm"
    >
      <div className="max-w-7xl mx-auto flex items-center justify-center gap-2.5 text-sm font-medium text-center">
        <Loader2 className="w-4 h-4 animate-spin text-amber-600 dark:text-amber-400 flex-shrink-0" />
        <span>Server is waking up, this can take up to a minute. Please wait...</span>
      </div>
    </div>
  );
};

export default ColdStartBanner;
