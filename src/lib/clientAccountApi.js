const API_URL = process.env.NODE_ENV === "development"
  ? process.env.API_SERVER_URL || process.env.NEXT_PUBLIC_API_URL || "https://mtechbenin-backend-xp3i.onrender.com"
  : "";
const ACCESS_TOKEN_KEY = "mtechbenin_client_access_token";
const CLIENT_CACHE_KEY = "mtechbenin_client_account";

function cacheClient(client) {
  if (typeof window === "undefined" || !client?.name || !client?.whatsapp) return;
  try {
    // Keep only identity fields locally; orders and rewards always come from the API.
    window.localStorage.setItem(CLIENT_CACHE_KEY, JSON.stringify({
      name: client.name,
      whatsapp: client.whatsapp,
    }));
  } catch {
    // Storage can be disabled in private browsing; live authentication still works.
  }
}

function getCachedClient() {
  if (typeof window === "undefined") return null;
  try {
    const client = JSON.parse(window.localStorage.getItem(CLIENT_CACHE_KEY) || "null");
    return client?.name && client?.whatsapp ? client : null;
  } catch {
    return null;
  }
}

function clearCachedClient() {
  if (typeof window === "undefined") return;
  try { window.localStorage.removeItem(CLIENT_CACHE_KEY); } catch {}
}

function getToken() {
  return typeof window === "undefined" ? null : window.sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

function setToken(token) {
  if (typeof window === "undefined") return;
  if (token) window.sessionStorage.setItem(ACCESS_TOKEN_KEY, token);
  else window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
}

async function refresh() {
  const response = await fetch(`${API_URL}/api/client-account/refresh`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
  });
  if (!response.ok) {
    setToken(null);
    return false;
  }
  const data = await response.json();
  setToken(data.accessToken);
  return true;
}

async function request(path, options = {}, retry = true, basePath = "/api/client-account") {
  const headers = { "Content-Type": "application/json", ...options.headers };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${API_URL}${basePath}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });
  if (response.status === 401 && retry && await refresh()) {
    return request(path, options, false, basePath);
  }
  const data = await response.json();
  if (!response.ok) {
    const error = new Error(data.error || "Une erreur est survenue.");
    error.status = response.status;
    throw error;
  }
  if (data.accessToken) setToken(data.accessToken);
  if (data.client) cacheClient(data.client);
  return data;
}

const post = (path, data) => request(path, { method: "POST", body: JSON.stringify(data) }, false);

export const clientAccountApi = {
  requestCode: (data) => post("/request-code", data),
  verifyCode: (data) => post("/verify-code", data),
  me: () => request("/me"),
  getCachedClient,
  cacheClient,
  clearCachedClient,
  orders: () => request("/orders"),
  rewards: () => request("", {}, true, "/api/rewards"),
  requestWithdrawal: (data) => request("/withdrawals", { method: "POST", body: JSON.stringify(data) }, true, "/api/rewards"),
  logout: async () => {
    try { await post("/logout", {}); } finally { setToken(null); clearCachedClient(); }
  },
};
