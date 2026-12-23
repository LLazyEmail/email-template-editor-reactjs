export const LOGIN_PATH = "/login";
export const REGISTER_PATH = "/register";

const DEFAULT_PATH = "/templates";

/** The pages that work without signing in. */
export const isAuthPath = (pathname: string | null) =>
  pathname === LOGIN_PATH || pathname === REGISTER_PATH;

/**
 * Where to go after signing in, from the `next` query parameter. Anyone can put anything there, so
 * only paths of this app are accepted (not "https://evil.example", "//evil.example" or "/\evil").
 */
export function safeNextPath(next: unknown): string {
  if (typeof next !== "string" || !next.startsWith("/")) return DEFAULT_PATH;
  // Resolve it the way the browser will, tricks with slashes and control characters included.
  const base = "http://app.invalid";
  if (!URL.canParse(next, base)) return DEFAULT_PATH;
  const url = new URL(next, base);
  if (url.origin !== base || isAuthPath(url.pathname)) return DEFAULT_PATH;
  // The home page only redirects to the default one.
  if (url.pathname === "/") return DEFAULT_PATH;
  // "/.//evil.example" stays on the origin but normalizes to a path that starts with "//".
  if (url.pathname.startsWith("//")) return DEFAULT_PATH;
  return url.pathname + url.search + url.hash;
}

const withNext = (path: string, next: string) =>
  next === DEFAULT_PATH ? path : `${path}?next=${encodeURIComponent(next)}`;

export const loginPath = (next: string) => withNext(LOGIN_PATH, next);
export const registerPath = (next: string) => withNext(REGISTER_PATH, next);
