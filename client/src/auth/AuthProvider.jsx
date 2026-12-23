import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchCurrentUser, loginRequest, registerRequest } from '@/api/auth';
import { setUnauthorizedHandler } from '@/api/axios';
import { AuthContext } from '@/auth/AuthContext';
import { clearAuthToken, getAuthToken, setAuthToken } from '@/lib/authToken';
import { clearPrivateQueryCache } from '@/lib/queryCache';

const AUTH_STATUS = {
  CHECKING: 'checking',
  AUTHENTICATED: 'authenticated',
  ANONYMOUS: 'anonymous',
  UNAVAILABLE: 'unavailable',
};

function getInitialState() {
  return getAuthToken()
    ? { status: AUTH_STATUS.CHECKING, user: null, sessionError: null }
    : { status: AUTH_STATUS.ANONYMOUS, user: null, sessionError: null };
}

function assertSessionPayload(result) {
  if (!result || typeof result.accessToken !== 'string' || !result.accessToken || !result.user) {
    throw new Error('The server returned an incomplete authentication response.');
  }
  return result;
}

export default function AuthProvider({ children }) {
  const [state, setState] = useState(getInitialState);
  const requestIdRef = useRef(0);

  const verifySession = useCallback(async () => {
    if (!getAuthToken()) {
      setState({ status: AUTH_STATUS.ANONYMOUS, user: null, sessionError: null });
      return;
    }

    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setState((current) => ({
      ...current,
      status: AUTH_STATUS.CHECKING,
      sessionError: null,
    }));

    try {
      const user = await fetchCurrentUser();

      if (requestId !== requestIdRef.current) {
        return;
      }

      if (!getAuthToken() || !user) {
        clearAuthToken();
        clearPrivateQueryCache();
        setState({ status: AUTH_STATUS.ANONYMOUS, user: null, sessionError: null });
        return;
      }

      setState({ status: AUTH_STATUS.AUTHENTICATED, user, sessionError: null });
    } catch (error) {
      if (requestId !== requestIdRef.current) {
        return;
      }

      // An expired or invalid token is an authentication failure. A network or
      // server failure is temporary and must not discard the saved tab token.
      if (error?.status === 401 || !getAuthToken()) {
        clearAuthToken();
        clearPrivateQueryCache();
        setState({ status: AUTH_STATUS.ANONYMOUS, user: null, sessionError: null });
        return;
      }

      setState({
        status: AUTH_STATUS.UNAVAILABLE,
        user: null,
        sessionError: error,
      });
    }
  }, []);

  useEffect(() => {
    if (getAuthToken()) {
      const timer = window.setTimeout(() => {
        verifySession();
      }, 0);

      return () => window.clearTimeout(timer);
    }

    return undefined;
  }, [verifySession]);

  useEffect(() => {
    return setUnauthorizedHandler(() => {
      requestIdRef.current += 1;
      setState({ status: AUTH_STATUS.ANONYMOUS, user: null, sessionError: null });
    });
  }, []);

  const applySession = useCallback((result) => {
    requestIdRef.current += 1;
    setAuthToken(result.accessToken);
    clearPrivateQueryCache();
    setState({ status: AUTH_STATUS.AUTHENTICATED, user: result.user, sessionError: null });
    return result.user;
  }, []);

  const login = useCallback(
    async (credentials) => {
      const result = assertSessionPayload(await loginRequest(credentials));
      return applySession(result);
    },
    [applySession]
  );

  const register = useCallback(
    async (payload) => {
      const result = assertSessionPayload(await registerRequest(payload));
      return applySession(result);
    },
    [applySession]
  );

  const logout = useCallback(() => {
    requestIdRef.current += 1;
    clearAuthToken();
    clearPrivateQueryCache();
    setState({ status: AUTH_STATUS.ANONYMOUS, user: null, sessionError: null });
  }, []);

  const retrySession = useCallback(() => verifySession(), [verifySession]);

  const value = useMemo(
    () => ({
      ...state,
      login,
      register,
      logout,
      retrySession,
    }),
    [state, login, register, logout, retrySession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
