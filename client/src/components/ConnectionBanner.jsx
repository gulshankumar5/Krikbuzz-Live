import React, { useEffect, useState } from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';

export function ConnectionBanner({ status, error, onRetry }) {
  const [online, setOnline] = useState(navigator.onLine);

  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  if (!online) {
    return (
      <div role="status" className="conn-banner err">
        <WifiOff size={15} /> You are offline — showing the last cached scorecard.
      </div>
    );
  }
  if (status === 'reconnecting') {
    return (
      <div role="status" className="conn-banner warn">
        <RefreshCw size={15} /> Reconnecting — missed balls will catch up in order automatically.
      </div>
    );
  }
  if (status === 'error') {
    return (
      <div role="alert" className="conn-banner err">
        <span>{error || 'Unable to connect to match server.'}</span>
        <button className="btn btn-sm" onClick={onRetry}>Retry</button>
      </div>
    );
  }
  return null;
}
