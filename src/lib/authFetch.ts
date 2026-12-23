import { auth } from './firebase';

/**
 * Authenticated fetch wrapper attaching the active Firebase ID token as a Bearer header.
 * Keeps protected server routes scoped strictly to verified signed-in users.
 */
export async function authFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const user = auth.currentUser;
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (user) {
    const token = await user.getIdToken();
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(url, { ...init, headers });
}
