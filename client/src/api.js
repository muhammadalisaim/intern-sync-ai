const API_BASE = '/api';
const TOKEN_KEY = 'internsync_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  getMeta: () => request('/meta'),
  getMe: () => request('/auth/me'),
  login: (payload) =>
    request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) =>
    request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/auth/logout', { method: 'POST' }),

  getState: () => request('/state'),

  createIntern: (payload) =>
    request('/interns', { method: 'POST', body: JSON.stringify(payload) }),
  updateIntern: (id, payload) =>
    request(`/interns/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteIntern: (id) => request(`/interns/${id}`, { method: 'DELETE' }),
  saveAvailability: (id, slots) =>
    request(`/interns/${id}/availability`, {
      method: 'PUT',
      body: JSON.stringify({ slots }),
    }),

  createSection: (payload) =>
    request('/sections', { method: 'POST', body: JSON.stringify(payload) }),
  updateSection: (id, payload) =>
    request(`/sections/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSection: (id) => request(`/sections/${id}`, { method: 'DELETE' }),

  createTask: (payload) =>
    request('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (id, payload) =>
    request(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),

  runAIAssign: (payload) =>
    request('/ai/assign', { method: 'POST', body: JSON.stringify(payload) }),
  createAssignment: (payload) =>
    request('/assignments', { method: 'POST', body: JSON.stringify(payload) }),
  updateAssignment: (id, payload) =>
    request(`/assignments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteAssignment: (id) => request(`/assignments/${id}`, { method: 'DELETE' }),
  clearUnlockedAssignments: () =>
    request('/assignments/clear', { method: 'POST' }),
  resetDemo: () => request('/demo/reset', { method: 'POST' }),
};
