import { localBackend } from './localBackend';

const API_BASE = '/api';
const TOKEN_KEY = 'internsync_token';

let backendMode = null; // 'server' | 'static'

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function detectMode() {
  if (backendMode) return backendMode;
  if (window.location.protocol === 'file:') {
    backendMode = 'static';
    return backendMode;
  }
  try {
    const res = await fetch(`${API_BASE}/health`, { method: 'GET' });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.includes('application/json')) {
      backendMode = 'server';
      return backendMode;
    }
  } catch {
    // static host without Python backend
  }
  backendMode = 'static';
  return backendMode;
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

async function call(serverFn, localFn) {
  const mode = await detectMode();
  return mode === 'server' ? serverFn() : localFn();
}

export const api = {
  getMeta: () => call(() => request('/meta'), () => localBackend.getMeta()),
  getMe: () => call(() => request('/auth/me'), () => localBackend.getMe()),
  login: (payload) =>
    call(
      () => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
      () => localBackend.login(payload)
    ),
  register: (payload) =>
    call(
      () => request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
      () => localBackend.register(payload)
    ),
  logout: () =>
    call(() => request('/auth/logout', { method: 'POST' }), () => localBackend.logout()),

  getState: () => call(() => request('/state'), () => localBackend.getState()),

  createIntern: (payload) =>
    call(
      () => request('/interns', { method: 'POST', body: JSON.stringify(payload) }),
      () => localBackend.register({ ...payload, password: payload.password || 'Intern@123' })
    ),
  updateIntern: (id, payload) =>
    call(
      () => request(`/interns/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
      () => localBackend.updateIntern(id, payload)
    ),
  deleteIntern: (id) =>
    call(() => request(`/interns/${id}`, { method: 'DELETE' }), () => localBackend.getState()),
  saveAvailability: (id, slots) =>
    call(
      () => request(`/interns/${id}/availability`, { method: 'PUT', body: JSON.stringify({ slots }) }),
      () => localBackend.saveAvailability(id, slots)
    ),

  createSection: (payload) =>
    call(
      () => request('/sections', { method: 'POST', body: JSON.stringify(payload) }),
      () => localBackend.createSection(payload)
    ),
  updateSection: (id, payload) =>
    call(
      () => request(`/sections/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
      () => localBackend.getState()
    ),
  deleteSection: (id) =>
    call(
      () => request(`/sections/${id}`, { method: 'DELETE' }),
      () => localBackend.deleteSection(id)
    ),

  createTask: (payload) =>
    call(
      () => request('/tasks', { method: 'POST', body: JSON.stringify(payload) }),
      () => localBackend.createTask(payload)
    ),
  updateTask: (id, payload) =>
    call(
      () => request(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
      () => localBackend.getState()
    ),
  deleteTask: (id) =>
    call(
      () => request(`/tasks/${id}`, { method: 'DELETE' }),
      () => localBackend.deleteTask(id)
    ),

  runAIAssign: (payload) =>
    call(
      () => request('/ai/assign', { method: 'POST', body: JSON.stringify(payload) }),
      () => localBackend.runAIAssign(payload)
    ),
  createAssignment: (payload) =>
    call(
      () => request('/assignments', { method: 'POST', body: JSON.stringify(payload) }),
      () => localBackend.createAssignment(payload)
    ),
  updateAssignment: (id, payload) =>
    call(
      () => request(`/assignments/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
      () => localBackend.updateAssignment(id, payload)
    ),
  deleteAssignment: (id) =>
    call(
      () => request(`/assignments/${id}`, { method: 'DELETE' }),
      () => localBackend.deleteAssignment(id)
    ),
  clearUnlockedAssignments: () =>
    call(
      () => request('/assignments/clear', { method: 'POST' }),
      () => localBackend.clearUnlockedAssignments()
    ),
  resetDemo: () =>
    call(() => request('/demo/reset', { method: 'POST' }), () => localBackend.resetDemo()),
};
