// Shared validator – the SAME file is used by the backend and the React frontend.
const EMAIL = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
const PHONE = /^[6-9]\d{9}$/;
const todayStr = () => new Date().toISOString().slice(0, 10);
const yearsBetween = (d) => {
  const b = new Date(d), n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a--;
  return a;
};

export function validateField(f, raw) {
  let v = typeof raw === 'string' ? raw.trim() : raw;
  if (v === undefined || v === null || v === '') return f.required ? [`${f.label} is required`, null] : [null, null];
  switch (f.type) {
    case 'textarea':
    case 'text': {
      const min = f.min || 1, max = f.max || 255;
      if (v.length < min) return [`${f.label} must be at least ${min} characters`];
      if (v.length > max) return [`${f.label} must be at most ${max} characters`];
      if (f.pattern && !new RegExp(f.pattern).test(v)) return [f.patternMsg || `Invalid ${f.label}`];
      return [null, v];
    }
    case 'email':
      v = v.toLowerCase();
      return EMAIL.test(v) && v.length <= 120 ? [null, v] : ['Enter a valid email address'];
    case 'number':
    case 'ref': {
      const n = Number(v);
      if (Number.isNaN(n)) return [`${f.label} must be a number`];
      if (f.type === 'ref' && (!Number.isInteger(n) || n < 1)) return [`Select a valid ${f.label}`];
      if (f.integer && !Number.isInteger(n)) return [`${f.label} must be a whole number`];
      if (f.min !== undefined && n < f.min) return [`${f.label} must be ≥ ${f.min}`];
      if (f.max !== undefined && n > f.max) return [`${f.label} must be ≤ ${f.max}`];
      return [null, n];
    }
    case 'date': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) return ['Enter a valid date'];
      if (f.past && v > todayStr()) return [`${f.label} cannot be in the future`];
      if (f.minAge !== undefined) {
        const age = yearsBetween(v);
        if (age < f.minAge || age > f.maxAge) return [`Age must be between ${f.minAge} and ${f.maxAge} years`];
      }
      return [null, v];
    }
    case 'time':
      return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v) ? [null, v.slice(0, 5)] : ['Enter a valid time'];
    case 'url': {
      // Only web links: this also blocks javascript: links
      let ok = false;
      try { ok = ['http:', 'https:'].includes(new URL(v).protocol); } catch { /* not a link */ }
      return ok && v.length <= 500 ? [null, v] : ['Enter a full link starting with https://'];
    }
    case 'password':
      return raw.length >= 8 && raw.length <= 72 ? [null, raw] : ['Password must be 8 to 72 characters'];
    case 'enum':
      return f.options.includes(v) ? [null, v] : [`Choose a valid ${f.label}`];
    case 'phones': {
      const list = String(v).split(',').map((p) => p.trim()).filter(Boolean);
      if (!list.length) return ['At least one phone number is required'];
      if (list.length > 3) return ['Maximum 3 phone numbers'];
      const bad = list.find((p) => !PHONE.test(p));
      if (bad) return [`"${bad}" is not a valid 10-digit mobile number (starts 6-9)`];
      if (new Set(list).size !== list.length) return ['Duplicate phone numbers'];
      return [null, list];
    }
    default:
      return [null, v];
  }
}

export function validate(entity, body) {
  const errors = {}, data = {};
  for (const f of entity.fields) {
    const [err, val] = validateField(f, body[f.name]);
    if (err) errors[f.name] = err; else data[f.name] = val ?? null;
  }
  for (const f of entity.fields) {
    if (f.after && data[f.name] && data[f.after] && data[f.name] < data[f.after])
      errors[f.name] = `${f.label} must be on or after ${entity.fields.find((x) => x.name === f.after).label}`;
  }
  return { errors, data };
}
