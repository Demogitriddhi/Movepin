import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';

/** Loads a URL and keeps the last data on screen while it refreshes. Pass null to skip. */
export function useApi(url, { every } = {}) {
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(url), url });
  const latest = useRef(0);
  const reload = useCallback(async () => {
    if (!url) return;
    const call = (latest.current += 1);
    setState((s) => ({ ...s, loading: true }));
    try {
      const data = await api.get(url);
      if (call === latest.current) setState({ data, error: null, loading: false, url });
    } catch (error) {
      if (call === latest.current) setState((s) => ({ ...s, error, loading: false, url }));
    }
  }, [url]);

  useEffect(() => {
    reload();
    return () => { latest.current += 1; };
  }, [reload]);
  useEffect(() => {
    if (!every) return undefined;
    const timer = setInterval(() => { if (!document.hidden) reload(); }, every);
    return () => clearInterval(timer);
  }, [every, reload]);
  return { ...state, reload };
}

export function useTitle(title) {
  useEffect(() => { document.title = title; }, [title]);
}
