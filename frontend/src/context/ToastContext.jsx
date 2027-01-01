import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { createContext, useCallback, useContext, useState } from 'react';

const Toasts = createContext(null);
export const useToast = () => useContext(Toasts);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const remove = (id) => setItems((list) => list.filter((t) => t.id !== id));
  const toast = useCallback((message, tone = 'good') => {
    const id = crypto.randomUUID();
    setItems((list) => [...list.slice(-2), { id, message, tone }]);
    setTimeout(() => remove(id), tone === 'bad' ? 8000 : 4500);
  }, []);
  return (
    <Toasts.Provider value={toast}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-[70] max-lg:[body:has([data-tabbar])_&]:bottom-20 flex flex-col items-center gap-2 sm:left-auto sm:items-end">
        {items.map((t) => (
          <div key={t.id} role={t.tone === 'bad' ? 'alert' : 'status'} className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl bg-tint px-4 py-3 text-navy ring-1 ring-accent shadow-xl">
            {t.tone === 'bad' ? <CircleAlert className="mt-0.5 size-5 shrink-0 text-bad" /> : <CircleCheck className="mt-0.5 size-5 shrink-0 text-good" />}
            <p className="grow">{t.message}</p>
            <button onClick={() => remove(t.id)} aria-label="Dismiss" className="-m-1 p-1 text-muted hover:text-navy"><X className="size-4" /></button>
          </div>
        ))}
      </div>
    </Toasts.Provider>
  );
}

/** Runs an action with its success message, and turns any failure into a toast. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(null);
  const run = async (key, work, success) => {
    setBusy(key);
    try {
      const result = await work();
      if (success) toast(success);
      return result ?? true;
    } catch (error) {
      toast(error.message, 'bad');
      return null;
    } finally {
      setBusy(null);
    }
  };
  return { run, busy };
}
