// src/api.ts
// Simple API client for fetching dashboard data from JSON Server.
// The base URL is taken from VITE_API_URL environment variable (Vite exposes it as import.meta.env.VITE_API_URL).

export async function fetchAdminData() {
  const res = await fetch(`${import.meta.env.VITE_API_URL}/adminData`);
  if (!res.ok) throw new Error('Failed to fetch admin data');
  return res.json();
}

export async function fetchClientData() {
  const res = await fetch(`${import.meta.env.VITE_API_URL}/clientData`);
  if (!res.ok) throw new Error('Failed to fetch client data');
  return res.json();
}

export async function fetchFreelancerData() {
  const res = await fetch(`${import.meta.env.VITE_API_URL}/freelancerData`);
  if (!res.ok) throw new Error('Failed to fetch freelancer data');
  return res.json();
}

// Optionally export a generic helper
export async function fetchJson<T>(endpoint: string): Promise<T> {
  const res = await fetch(`${import.meta.env.VITE_API_URL}/${endpoint}`);
  if (!res.ok) throw new Error(`Failed to fetch ${endpoint}`);
  return res.json();
}
