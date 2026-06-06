const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

export function makeAuthHeader(credentials) {
  if (!credentials?.username || !credentials?.password) return {};
  return {
    Authorization: `Basic ${btoa(`${credentials.username}:${credentials.password}`)}`
  };
}

export async function apiFetch(path, options = {}, credentials) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...makeAuthHeader(credentials),
      ...(options.headers || {})
    }
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request failed with ${response.status}`);
  }

  return response.json();
}

export { API_URL };
