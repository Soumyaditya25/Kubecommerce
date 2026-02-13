const API_BASE = import.meta.env.VITE_API_URL || '/api';
const API_KEY = import.meta.env.VITE_API_KEY || 'changeme-api-key-for-dev';



if (!API_KEY) console.warn('[API] Warning: VITE_API_KEY is missing!');

async function request(path, options = {}) {
    const headers = {
        'Content-Type': 'application/json',
        ...(API_KEY ? { 'X-API-Key': API_KEY } : {}),
        ...options.headers,
    };

    const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers,
    });

    if (!res.ok) {
        const error = await res.json().catch(() => ({ error: res.statusText }));
        throw new Error(error.message || error.error || `HTTP ${res.status}`);
    }

    return res.json();
}

export const api = {
    // Stores
    listStores: () => request('/stores'),
    getStore: (id) => request(`/stores/${id}`),
    createStore: (data) => request('/stores', { method: 'POST', body: JSON.stringify(data) }),
    deleteStore: (id, purge = false) => request(`/stores/${id}?purge=${purge}`, { method: 'DELETE' }),
};
