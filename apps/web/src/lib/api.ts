import { handleDemoRequest } from "../demo/handle";
import { isDemoMode } from "../demo/mode";

export const TOKEN_KEY = "sgi_token";

const baseUrl = import.meta.env.VITE_API_URL ?? "";

export function apiUrl(path: string): string {
  return `${baseUrl}${path}`;
}

export type ApiFetchInit = RequestInit & {
  redirectOn401?: boolean;
};

function demoResponse(result: {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}): Response {
  if (result.status === 204) {
    return new Response(null, { status: 204 });
  }
  const headers = new Headers(result.headers);
  if (!headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return new Response(JSON.stringify(result.body ?? null), {
    status: result.status,
    headers,
  });
}

export async function apiFetch(
  path: string,
  init: ApiFetchInit = {},
): Promise<Response> {
  const { redirectOn401 = true, ...options } = init;

  if (isDemoMode()) {
    const headers = new Headers(options.headers);
    const token = localStorage.getItem(TOKEN_KEY);
    if (token && !headers.has("Authorization")) {
      headers.set("Authorization", `Bearer ${token}`);
    }
    const result = await handleDemoRequest(path, { ...options, headers });
    const res = demoResponse(result);
    if (res.status === 401 && redirectOn401) {
      localStorage.removeItem(TOKEN_KEY);
      if (window.location.pathname !== "/login") {
        window.location.assign("/login");
      }
      throw new Error("Unauthorized");
    }
    return res;
  }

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
