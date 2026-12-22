import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { FiPlus, FiEdit2, FiTrash2, FiSearch, FiX, FiRefreshCw, FiKey } from 'react-icons/fi';
import api, { Icon, rowId } from '../api';
import { message, Out } from '../components/ui';
import { validate, validateField } from '../validate';

const today = new Date().toISOString().slice(0, 10);
const pretty = (k) => k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export default function EntityPage({ meta, admin, onSignedOut }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [picked, setPicked] = useState({}); // chosen status filters, e.g. { offer_status: 'Accepted' }
  const [opts, setOpts] = useState({});
  const [modal, setModal] = useState(false);
  const [editId, setEditId] = useState(null);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [code, setCode] = useState(null);

  const keyCols = meta.pk.filter((k) => !meta.fields.some((f) => f.name === k));
  const columns = [...keyCols.map((k) => ({ name: k, label: pretty(k) })), ...meta.fields.filter((f) => !f.hide), ...meta.extraCols];

  const load = () => {
    setLoading(true);
    api.get(`/${meta.key}`).then((r) => setRows(r.data)).catch((e) => {
      if (e.response?.status === 401) onSignedOut();
      toast.error(e.response?.data?.message || 'Load failed');
    }).finally(() => setLoading(false));
  };
  const loadOptions = () => {
    if (!admin) return; // only the add/edit form needs these
    const refs = [...new Set(meta.fields.filter((f) => f.type === 'ref').map((f) => f.ref))];
    refs.forEach((r) => api.get(`/${r}/options`).then((res) => setOpts((o) => ({ ...o, [r]: res.data }))).catch(() => {}));
  };
  useEffect(() => { load(); loadOptions(); }, [meta.key, admin]);

  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    return rows.filter((r) => Object.entries(picked).every(([k, v]) => !v || r[k] === v)).filter((r) => !s || Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(s)));
  }, [rows, q, picked]);

  const openForm = (row) => {
    setForm(Object.fromEntries(meta.fields.map((f) => [f.name, row?.[f.name] ?? ''])));
    setEditId(row ? rowId(meta, row) : null);
    setErrors({});
    setModal(true);
    loadOptions();
  };

  const change = (f, v) => {
    setForm((p) => ({ ...p, [f.name]: v }));
    const [err] = validateField(f, v);
    setErrors((e) => ({ ...e, [f.name]: err }));
  };

  const submit = async (e) => {
    e.preventDefault();
    const { errors: errs } = validate(meta, form);
    if (Object.keys(errs).length) { setErrors(errs); toast.error('Please fix the highlighted fields'); return; }
    setSaving(true);
    try {
      const r = editId ? await api.put(`/${meta.key}/${editId}`, form) : await api.post(`/${meta.key}`, form);
      toast.success(r.data.message);
      setModal(false); load();
    } catch (err) {
      const d = err.response?.data;
      if (err.response?.status === 401) { onSignedOut(); setModal(false); }
      if (d?.errors) setErrors(d.errors);
      toast.error(d?.message || 'Save failed');
    } finally { setSaving(false); }
  };

  const remove = async () => {
    try { const r = await api.delete(`/${meta.key}/${confirm}`); toast.success(r.data.message); load(); }
    catch (err) {
      if (err.response?.status === 401) onSignedOut();
      toast.error(err.response?.data?.message || 'Delete failed');
    }
    setConfirm(null);
  };

  // For a student's first login or a forgotten password
  const loginCode = async (r) => {
    try { const x = await api.post('/admin/login-code', { student_id: r.student_id }); setCode({ name: `${r.first_name} ${r.last_name}`, ...x.data }); }
    catch (err) { if (err.response?.status === 401) onSignedOut(); toast.error(message(err)); }
  };

  const cell = (c, r) => {
    if (c.type === 'url') return r[c.name] ? <Out href={r[c.name]}>Open</Out> : <span className="muted">—</span>;
    if (c.type === 'time') return String(r[c.name]).slice(0, 5);
    if (c.type === 'ref') return r[`${c.name}_label`] || <span className="muted">—</span>;
    if (c.type === 'enum') return <span className={`badge ${String(r[c.name]).toLowerCase()}`}>{r[c.name]}</span>;
    if (c.type === 'phones') return (r[c.name] || '').split(',').map((p) => <span key={p} className="chip">{p}</span>);
    return r[c.name] ?? <span className="muted">—</span>;
  };

  const input = (f) => {
    const common = { id: f.name, value: form[f.name] ?? '', onChange: (e) => change(f, e.target.value), className: errors[f.name] ? 'invalid' : form[f.name] !== '' ? 'valid' : '' };
    if (f.type === 'ref') return (
      <select {...common}><option value="">— Select {f.label} —</option>
        {(opts[f.ref] || []).filter((o) => !(meta.key === f.ref && editId && String(o.value) === editId)).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>);
    if (f.type === 'enum') return <select {...common}><option value="">— Select —</option>{f.options.map((o) => <option key={o}>{o}</option>)}</select>;
    if (f.type === 'textarea') return <textarea rows={4} {...common} />;
    if (f.type === 'time') return <input type="time" {...common} />;
    if (f.type === 'url') return <input type="url" placeholder="https://" {...common} />;
    if (f.type === 'date') return <input type="date" {...common} max={f.past ? today : undefined} />;
    if (f.type === 'number') return <input type="number" step={f.step || (f.integer ? 1 : 'any')} min={f.min} max={f.max} {...common} />;
    if (f.type === 'phones') return <input type="text" placeholder="9876543210, 8765432109" {...common} />;
    return <input type={f.type === 'email' ? 'email' : 'text'} placeholder={`Enter ${f.label}`} {...common} />;
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
      <div className="page-head">
        <h1><Icon name={meta.icon} /> {meta.title}</h1>
        <div className="actions">
          <div className="search glass"><FiSearch /><input placeholder="Search..." value={q} onChange={(e) => setQ(e.target.value)} /></div>
          {meta.fields.filter((f) => f.type === 'enum').map((f) => (
            <select key={f.name} aria-label={`Filter by ${f.label}`} value={picked[f.name] || ''} onChange={(e) => setPicked((p) => ({ ...p, [f.name]: e.target.value }))}>
              <option value="">{f.label}: All</option>
              {f.options.map((o) => <option key={o}>{o}</option>)}
            </select>
          ))}
          <button className="icon-btn" title="Refresh" onClick={load}><FiRefreshCw /></button>
          {admin && <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="btn primary" onClick={() => openForm(null)}><FiPlus /> Add New</motion.button>}
        </div>
      </div>

      <div className="glass table-wrap">
        {loading ? <div className="loader" /> : !filtered.length ? <p className="empty">No records found.{admin && ' Click “Add New” to create one ✨'}</p> : (
          <table>
            <thead><tr>{columns.map((c) => <th key={c.name}>{c.label}</th>)}{admin && <th>Actions</th>}</tr></thead>
            <tbody>
              <AnimatePresence>
                {filtered.map((r, i) => (
                  <motion.tr key={rowId(meta, r)} layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ delay: Math.min(i * 0.03, 0.4) }}>
                    {columns.map((c) => <td key={c.name} data-label={c.label}>{cell(c, r)}</td>)}
                    {admin && <td data-label="Actions" className="row-actions">
                      {meta.key === 'student' && <button className="icon-btn" title="Create login code" aria-label={`Create login code for ${r.first_name}`} onClick={() => loginCode(r)}><FiKey /></button>}
                      <button className="icon-btn edit" onClick={() => openForm(r)}><FiEdit2 /></button>
                      <button className="icon-btn del" onClick={() => setConfirm(rowId(meta, r))}><FiTrash2 /></button>
                    </td>}
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
        )}
      </div>

      <AnimatePresence>
        {modal && (
          <motion.div className="modal-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setModal(false)}>
            <motion.form className="modal glass" noValidate onSubmit={submit} onClick={(e) => e.stopPropagation()}
              initial={{ scale: 0.8, y: 40 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.8, opacity: 0 }} transition={{ type: 'spring', damping: 20 }}>
              <div className="modal-head"><h2>{editId ? 'Edit' : 'Add'} {meta.title.replace(/s$/, '')}</h2><button type="button" className="icon-btn" onClick={() => setModal(false)}><FiX /></button></div>
              <div className="form-grid">
                {meta.fields.map((f) => (
                  <div key={f.name} className={`field ${['phones', 'textarea'].includes(f.type) ? 'full' : ''}`}>
                    <label htmlFor={f.name}>{f.label}{f.required && <span className="req">*</span>}</label>
                    {input(f)}
                    <AnimatePresence>{errors[f.name] && <motion.small className="err" initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>{errors[f.name]}</motion.small>}</AnimatePresence>
                  </div>
                ))}
              </div>
              <div className="modal-foot">
                <button type="button" className="btn ghost" onClick={() => setModal(false)}>Cancel</button>
                <button className="btn primary" disabled={saving}>{saving ? 'Saving…' : editId ? 'Update' : 'Save'}</button>
              </div>
            </motion.form>
          </motion.div>
        )}
        {code && (
          <motion.div className="modal-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="modal glass small" role="dialog" aria-label="Login code">
              <h2>Login code for {code.name}</h2><p className="code">{code.code}</p>
              <p className="muted">Give this to the student only. It works once, for {code.hours} hours, under Student login → “have a code?”. It is not shown again.</p>
              <div className="modal-foot"><button className="btn primary" onClick={() => setCode(null)}>Done</button></div>
            </div>
          </motion.div>
        )}
        {confirm && (
          <motion.div className="modal-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="modal glass small" initial={{ scale: 0.7 }} animate={{ scale: 1 }} exit={{ scale: 0.7 }}>
              <h2>Delete record?</h2><p className="muted">This action cannot be undone.</p>
              <div className="modal-foot"><button className="btn ghost" onClick={() => setConfirm(null)}>Cancel</button><button className="btn danger" onClick={remove}>Delete</button></div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
