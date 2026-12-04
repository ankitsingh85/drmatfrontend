import Cookies from "js-cookie";

/** Every cookie that is part of a signed-in session (user, clinic, doctor,
 * B2B user or admin). */
export const SESSION_COOKIE_NAMES = [
  "token",
  "role",
  "email",
  "username",
  "name",
  "contactNo",
  "userId",
  "clinicId",
  "clinicName",
  "doctorId",
  "b2bUserId",
  "cartScope",
  "profileImage",
  "adminName",
];

export const SESSION_DAYS = 30;

/** Cookie options for anything that belongs to a login: kept for 30 days
 * (without `expires` the browser deletes them when it closes). */
export const sessionCookieOptions = (): Cookies.CookieAttributes => ({
  path: "/",
  sameSite: "lax",
  expires: SESSION_DAYS,
  secure: typeof window !== "undefined" && window.location.protocol === "https:",
});

type TokenInfo = { exp?: number; role?: string; id?: string };

export const readToken = (): TokenInfo | null => {
  const token = Cookies.get("token");
  if (!token) return null;
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(part)) as TokenInfo;
  } catch {
    return null;
  }
};

const isExpired = (info: TokenInfo | null) => !!info?.exp && info.exp * 1000 <= Date.now();

export const clearSessionCookies = () => {
  SESSION_COOKIE_NAMES.forEach((name) => Cookies.remove(name, { path: "/" }));
};

/** Re-saves every session cookie that exists so it lasts until the login
 * token itself expires (30 days from login). Cookies written elsewhere
 * without an expiry would otherwise vanish when the browser closes, logging
 * the person out early. Clears the session once the token has expired. */
export const keepSessionAlive = () => {
  if (typeof window === "undefined") return;
  const info = readToken();
  if (!Cookies.get("token")) return;

  if (!info || isExpired(info)) {
    clearSessionCookies();
    window.dispatchEvent(new CustomEvent("user-logged-out"));
    return;
  }

  const expires = info.exp ? new Date(info.exp * 1000) : SESSION_DAYS;
  const options = { ...sessionCookieOptions(), expires };
  SESSION_COOKIE_NAMES.forEach((name) => {
    const value = Cookies.get(name);
    if (value !== undefined) Cookies.set(name, value, options);
  });
};

// Dashboards and the login page + role each one needs.
const PROTECTED: { prefix: string; login: string; allowed: (role: string) => boolean }[] = [
  { prefix: "/userdashboard", login: "/Login", allowed: (r) => r === "user" },
  { prefix: "/clinicdashboard", login: "/businesslogin", allowed: (r) => r === "clinic" },
  { prefix: "/doctordashboard", login: "/businesslogin", allowed: (r) => r === "doctor" },
  { prefix: "/b2buserdashboard", login: "/businesslogin", allowed: (r) => r === "b2buser" },
  { prefix: "/dashboard", login: "/adminlogin", allowed: (r) => r === "superadmin" },
  {
    prefix: "/admindashboard",
    login: "/adminlogin",
    allowed: (r) => !!r && !["user", "doctor", "clinic", "b2buser"].includes(r),
  },
];

/** If the current page is a dashboard and there's no valid session for it
 * any more (logged out in another tab, token expired, or another account
 * type signed in), send the person to the right login page. */
export const enforceDashboardSession = () => {
  if (typeof window === "undefined") return;
  const path = window.location.pathname.toLowerCase();
  const page = PROTECTED.find((p) => path === p.prefix || path.startsWith(`${p.prefix}/`));
  if (!page) return;

  const info = readToken();
  const role = (Cookies.get("role") || info?.role || "").toLowerCase();
  const valid = !!Cookies.get("token") && !!info && !isExpired(info) && page.allowed(role);
  if (!valid) {
    if (info && isExpired(info)) clearSessionCookies();
    window.location.replace(page.login);
  }
};
