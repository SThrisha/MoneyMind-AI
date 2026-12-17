import { createContext, useContext, useEffect, useState, useCallback } from "react";
import { authApi, workspaceApi, setTokens, clearTokens } from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [workspaces, setWorkspaces] = useState([]);
  const [activeWorkspace, setActiveWorkspaceState] = useState(null);
  const [loading, setLoading] = useState(true);

  const setActiveWorkspace = useCallback((ws) => {
    setActiveWorkspaceState(ws);
    if (ws?.id) {
      localStorage.setItem("mm_workspace_id", String(ws.id));
    }
  }, []);

  const loadWorkspaces = useCallback(async () => {
    const data = await workspaceApi.list();
    const list = data.workspaces || [];
    setWorkspaces(list);

    const savedId = Number(localStorage.getItem("mm_workspace_id"));
    const matched = list.find((w) => w.id === savedId) || list[0] || null;
    if (matched) {
      setActiveWorkspace(matched);
    }
    return list;
  }, [setActiveWorkspace]);

  const bootstrap = useCallback(async () => {
    const token = localStorage.getItem("mm_access_token");
    if (!token) {
      setLoading(false);
      return;
    }

    try {
      const meData = await authApi.me();
      setUser(meData.user);
      await loadWorkspaces();
    } catch {
      clearTokens();
      setUser(null);
      setWorkspaces([]);
      setActiveWorkspaceState(null);
    } finally {
      setLoading(false);
    }
  }, [loadWorkspaces]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  const login = async (email, password) => {
    const data = await authApi.login({ email, password });
    setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    await loadWorkspaces();
    return data.user;
  };

  const register = async (name, email, password) => {
    await authApi.register({ name, email, password });
    return login(email, password);
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem("mm_refresh_token");
    try {
      if (refreshToken) await authApi.logout(refreshToken);
    } catch {
      // ignore logout network errors
    }
    clearTokens();
    setUser(null);
    setWorkspaces([]);
    setActiveWorkspaceState(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        workspaces,
        activeWorkspace,
        setActiveWorkspace,
        loadWorkspaces,
        loading,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
