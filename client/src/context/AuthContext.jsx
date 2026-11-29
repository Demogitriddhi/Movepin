import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getCurrentUser } from "../api/authApi.js";

const TOKEN_KEY = "movepin_token";
const USER_KEY = "movepin_user";

const AuthContext = createContext(null);

// "Remember me" keeps the session in localStorage; otherwise it ends when the browser closes
const readStored = (key) => localStorage.getItem(key) ?? sessionStorage.getItem(key);

const clearStored = () => {
  [localStorage, sessionStorage].forEach((store) => {
    store.removeItem(TOKEN_KEY);
    store.removeItem(USER_KEY);
  });
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => readStored(TOKEN_KEY));
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(readStored(USER_KEY));
    } catch {
      return null;
    }
  });

  const saveSession = useCallback((newUser, newToken, remember = true) => {
    clearStored();
    const store = remember ? localStorage : sessionStorage;
    store.setItem(TOKEN_KEY, newToken);
    store.setItem(USER_KEY, JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  }, []);

  const logout = useCallback(() => {
    clearStored();
    setToken(null);
    setUser(null);
  }, []);

  // On page load, check the saved token is still valid
  useEffect(() => {
    if (!token) return;
    getCurrentUser(token)
      .then((data) => setUser(data.user))
      .catch((err) => {
        if (err.status === 401) logout();
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthContext.Provider value={{ user, token, isLoggedIn: Boolean(token && user), saveSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
