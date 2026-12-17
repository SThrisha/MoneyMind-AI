const API_BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");

function getTokens() {
  return {
    accessToken: localStorage.getItem("mm_access_token"),
    refreshToken: localStorage.getItem("mm_refresh_token"),
  };
}

export function setTokens(accessToken, refreshToken) {
  if (accessToken) localStorage.setItem("mm_access_token", accessToken);
  if (refreshToken) localStorage.setItem("mm_refresh_token", refreshToken);
}

export function clearTokens() {
  localStorage.removeItem("mm_access_token");
  localStorage.removeItem("mm_refresh_token");
  localStorage.removeItem("mm_workspace_id");
}

async function refreshAccessToken() {
  const { refreshToken } = getTokens();
  if (!refreshToken) return null;

  const res = await fetch(`${API_BASE}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken }),
  });

  if (!res.ok) {
    clearTokens();
    return null;
  }

  const data = await res.json();
  if (data?.accessToken) {
    setTokens(data.accessToken, data.refreshToken);
    return data.accessToken;
  }
  return null;
}

export async function apiRequest(path, options = {}) {
  const { accessToken } = getTokens();
  const headers = {
    ...(options.body && !(options.body instanceof FormData)
      ? { "Content-Type": "application/json" }
      : {}),
    ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...(options.headers || {}),
  };

  let res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && !options._retried && !path.startsWith("/auth/")) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
          ...headers,
          Authorization: `Bearer ${newToken}`,
        },
        _retried: true,
      });
    }
  }

  if (options.rawText) {
    if (!res.ok) {
      throw new Error("Failed to download report");
    }
    return res.text();
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const authApi = {
  register: (payload) =>
    apiRequest("/auth/register", { method: "POST", body: JSON.stringify(payload) }),
  login: (payload) =>
    apiRequest("/auth/login", { method: "POST", body: JSON.stringify(payload) }),
  logout: (refreshToken) =>
    apiRequest("/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken }) }),
  me: () => apiRequest("/auth/me"),
};

export const workspaceApi = {
  list: () => apiRequest("/workspaces"),
  create: (name) =>
    apiRequest("/workspaces", { method: "POST", body: JSON.stringify({ name }) }),
  get: (id) => apiRequest(`/workspaces/${id}`),
  update: (id, name) =>
    apiRequest(`/workspaces/${id}`, { method: "PATCH", body: JSON.stringify({ name }) }),
  members: (id) => apiRequest(`/workspaces/${id}/members`),
  addMember: (id, payload) =>
    apiRequest(`/workspaces/${id}/members`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
};

export const accountApi = {
  list: (workspaceId) => apiRequest(`/accounts?workspaceId=${workspaceId}`),
  create: (payload) =>
    apiRequest("/accounts", { method: "POST", body: JSON.stringify(payload) }),
};

export const categoryApi = {
  list: (workspaceId) => apiRequest(`/categories/${workspaceId}`),
  create: (payload) =>
    apiRequest("/categories", { method: "POST", body: JSON.stringify(payload) }),
};

export const transactionApi = {
  list: (params) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.append(k, v);
    });
    return apiRequest(`/transactions?${qs.toString()}`);
  },
  create: (payload) =>
    apiRequest("/transactions", { method: "POST", body: JSON.stringify(payload) }),
  update: (id, payload) =>
    apiRequest(`/transactions/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  remove: (id) => apiRequest(`/transactions/${id}`, { method: "DELETE" }),
};

export const budgetApi = {
  list: (workspaceId) => apiRequest(`/budgets?workspaceId=${workspaceId}`),
  create: (payload) =>
    apiRequest("/budgets", { method: "POST", body: JSON.stringify(payload) }),
  update: (id, payload) =>
    apiRequest(`/budgets/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  remove: (id) => apiRequest(`/budgets/${id}`, { method: "DELETE" }),
};

export const savingsApi = {
  list: (workspaceId) => apiRequest(`/savings?workspaceId=${workspaceId}`),
  create: (payload) =>
    apiRequest("/savings", { method: "POST", body: JSON.stringify(payload) }),
  contribute: (id, payload) =>
    apiRequest(`/savings/${id}/contribute`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  update: (id, payload) =>
    apiRequest(`/savings/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
  remove: (id) => apiRequest(`/savings/${id}`, { method: "DELETE" }),
};

export const reportApi = {
  dashboard: (workspaceId) => apiRequest(`/reports/dashboard?workspaceId=${workspaceId}`),
  summary: (params) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.append(k, v);
    });
    return apiRequest(`/reports/summary?${qs.toString()}`);
  },
  exportCsv: (params) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== "") qs.append(k, v);
    });
    return apiRequest(`/reports/export?${qs.toString()}`, { rawText: true });
  },
};

export const importApi = {
  preview: (payload) =>
    apiRequest("/imports/preview", { method: "POST", body: JSON.stringify(payload) }),
  commit: (payload) =>
    apiRequest("/imports/commit", { method: "POST", body: JSON.stringify(payload) }),
};

export const aiApi = {
  ask: (workspaceId, question) =>
    apiRequest("/ai/ask", {
      method: "POST",
      body: JSON.stringify({ workspaceId, question }),
    }),
};
