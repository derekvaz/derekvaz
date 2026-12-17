import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '../data/client';
import type { Session } from '../data/types';

interface AuthState {
  session: Session | null;
  ready: boolean;
}

const AuthContext = createContext<AuthState>({ session: null, ready: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, ready: false });
  const qc = useQueryClient();

  useEffect(() => {
    let alive = true;
    api.getSession().then((session) => alive && setState({ session, ready: true }));
    const off = api.onAuthChange((session) => {
      setState({ session, ready: true });
      void qc.invalidateQueries();
    });
    return () => {
      alive = false;
      off();
    };
  }, [qc]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
