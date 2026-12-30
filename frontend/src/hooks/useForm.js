import { useState } from 'react';

/** Form state, checks and submission. Server field errors land beside the right input. */
export function useForm(initial, { rules = {}, submit }) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);

  const set = (name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e));
  };
  const check = (name) => rules[name]?.(values[name], values) ?? undefined;
  const field = (name) => ({
    name,
    id: `f-${name}`,
    value: values[name] ?? '',
    error: errors[name],
    required: Boolean(rules[name]) && !rules[name].optional,
    onChange: (e) => set(name, e.target.value),
    onBlur: () => { if (values[name]) setErrors((e) => ({ ...e, [name]: check(name) })); },
  });
  const onSubmit = async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (busy) return;
    const found = Object.fromEntries(Object.keys(rules).map((n) => [n, check(n)]).filter(([, m]) => m));
    setErrors(found);
    setMessage(null);
    const first = Object.keys(found)[0];
    if (first) { form.elements[first]?.focus?.(); return; }
    setBusy(true);
    try {
      await submit(values);
    } catch (error) {
      setErrors(error.fields ?? {});
      setMessage(error.message);
      form.elements[Object.keys(error.fields ?? {})[0]]?.focus?.();
    } finally {
      setBusy(false);
    }
  };
  return { values, set, setValues, field, errors, message, setMessage, busy, onSubmit };
}
