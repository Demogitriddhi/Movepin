import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../lib/api.js';

const DEFAULTS = { brand_name: 'ParkNudge', tagline: '', support_email: '', support_phone: '', payments_ready: false, states: [] };
const Site = createContext(DEFAULTS);
export const useSite = () => useContext(Site);

export function SiteProvider({ children }) {
  const [site, setSite] = useState(DEFAULTS);
  const load = () => api.get('/public/config').then(setSite).catch(() => {});
  useEffect(() => { load(); }, []);
  return <Site.Provider value={{ ...site, reload: load }}>{children}</Site.Provider>;
}
