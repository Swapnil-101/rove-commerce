"use client";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
let refreshing: Promise<void> | null = null;
async function refresh() {
  if (!refreshing)
    refreshing = (async () => {
      const run = async () => {
        // Another tab may have refreshed while this tab waited for the lock.
        const check = await fetch("/api/auth/me", {
          credentials: "include",
          cache: "no-store",
        });
        if (check.ok) return;
        const result = await fetch("/api/auth/refresh", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: "{}",
        });
        if (!result.ok)
          throw new ApiError(
            result.status,
            result.status === 401
              ? "Please sign in again"
              : "Session refresh is temporarily unavailable",
          );
      };
      if (navigator.locks)
        await navigator.locks.request("rove-session-refresh", run);
      else await run();
    })().finally(() => {
      refreshing = null;
    });
  return refreshing;
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData))
    headers.set("Content-Type", "application/json");
  const request = () =>
    fetch("/api" + path, {
      ...options,
      headers,
      credentials: "include",
      cache: "no-store",
    });
  let res = await request();
  if (
    res.status === 401 &&
    !path.startsWith("/auth/login") &&
    !path.startsWith("/auth/refresh")
  ) {
    try {
      await refresh();
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 401 &&
        window.location.pathname !== "/login"
      )
        window.location.replace("/login");
      throw error;
    }
    res = await request();
  }
  const body = await res.json().catch(() => ({ message: "Request failed" }));
  if (!res.ok)
    throw new ApiError(
      res.status,
      Array.isArray(body.message)
        ? body.message.join(". ")
        : body.message || "Request failed",
    );
  return body as T;
}
