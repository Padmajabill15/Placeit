import axios from 'axios';
import * as Fi from 'react-icons/fi';

const api = axios.create({ baseURL: '/api' });
export default api;

const map = { layers: 'FiLayers', 'user-check': 'FiUserCheck', briefcase: 'FiBriefcase', users: 'FiUsers', award: 'FiAward',
  'file-text': 'FiFileText', clipboard: 'FiClipboard', target: 'FiTarget', 'check-square': 'FiCheckSquare', gift: 'FiGift', calendar: 'FiCalendar', bell: 'FiBell', search: 'FiSearch' };
export const Icon = ({ name, ...p }) => { const C = Fi[map[name]] || Fi.FiGrid; return <C {...p} />; };
export const rowId = (meta, row) => meta.pk.map((k) => row[k]).join('_');
