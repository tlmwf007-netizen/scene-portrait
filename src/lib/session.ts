/**
 * Simple client-side session isolation.
 * Each browser gets a unique session ID persisted in localStorage.
 * Results and uploads are tagged with the session ID.
 */

const SESSION_KEY = 'everypic_session_id';

export function getSessionId(): string {
  if (typeof window === 'undefined') return '';
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}
