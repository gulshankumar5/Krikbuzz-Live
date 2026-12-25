const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, status, data = {}) {
    super(message);
    this.status = status;
    this.reason = data.reason || '';
  }
}

export function getStoredToken() {
  try { return localStorage.getItem('kb_token') || ''; } catch { return ''; }
}

export function wsBaseUrl() {
  if (API_BASE) return API_BASE.replace(/^http/, 'ws');
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}`;
}

export async function api(path, { method = 'GET', body, token } = {}) {
  const authToken = token ?? getStoredToken();
  let res;
  try {
    res = await fetch(`${API_BASE}/api${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(authToken ? { authorization: `Bearer ${authToken}` } : {}),
      },
      credentials: 'same-origin',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your network connection.', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.reason ? `Blocked: ${data.reason}` : data.error || 'Request failed', res.status, data);
  return data;
}
