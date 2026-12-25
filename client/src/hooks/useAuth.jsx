import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('kb_user') || 'null'); } catch { return null; }
  });

  useEffect(() => {
    api('/auth/me')
      .then((d) => {
        setUser(d.user);
        localStorage.setItem('kb_user', JSON.stringify(d.user));
      })
      .catch(() => {
        setUser(null);
        localStorage.removeItem('kb_user');
        localStorage.removeItem('kb_token');
      });
  }, []);

  const submit = useCallback(async (mode, fields) => {
    const data = await api(`/auth/${mode}`, { method: 'POST', body: fields });
    if (data.token) localStorage.setItem('kb_token', data.token);
    localStorage.setItem('kb_user', JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(() => {
    api('/auth/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem('kb_token');
    localStorage.removeItem('kb_user');
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, login: (f) => submit('login', f), signup: (f) => submit('signup', f), logout }),
    [user, submit, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
