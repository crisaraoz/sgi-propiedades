export const TOKEN_KEY = "sgi_token";

const baseUrl = import.meta.env.VITE_API_URL ?? "";

export function apiUrl(path: string): string {
  return `${baseUrl}${path}`;
}

export type ApiFetchInit = RequestInit & {
  redirectOn401?: boolean;
};

export async function apiFetch(
  path: string,
  init: ApiFetchInit = {},
): Promise<Response> {
  const { redirectOn401 = true, ...options } = init;
  const headers = new Headers(options.headers);

  if (
    !headers.has("Content-Type") &&
    options.body &&
    !(options.body instanceof FormData)
  ) {
    headers.set("Content-Type", "application/json");
  }

  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const res = await fetch(apiUrl(path), { ...options, headers });

  if (res.status === 401 && redirectOn401) {
    localStorage.removeItem(TOKEN_KEY);
    if (window.location.pathname !== "/login") {
      window.location.assign("/login");
    }
    throw new Error("Unauthorized");
  }

  return res;
}