import { useEffect } from "react";

const GUARD_KEY = "adminBackGuard";

/** Makes the browser Back button on an admin dashboard always go to the
 * admin login page (which shows "You're signed in — Go to dashboard /
 * Sign out" for a signed-in admin), instead of whatever site page came
 * before — e.g. the home page when the dashboard was opened directly.
 *
 * How: an extra history entry for the same URL is pushed on load; pressing
 * Back pops it, and that pop is turned into a visit to /adminlogin. The
 * dashboards don't change the URL when switching sections, so no other Back
 * navigation is affected. */
export const useBackToAdminLogin = (enabled = true) => {
  useEffect(() => {
    if (!enabled || typeof window === "undefined") return;

    // Don't stack a second guard entry (React strict mode runs effects twice,
    // and a reload keeps the state of the entry we're on).
    if (!window.history.state?.[GUARD_KEY]) {
      window.history.pushState(
        { ...(window.history.state || {}), [GUARD_KEY]: true },
        "",
        window.location.href
      );
    }

    const onPopState = (e: PopStateEvent) => {
      if (e.state?.[GUARD_KEY]) return; // moved forward onto the guard entry
      window.location.assign("/adminlogin");
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [enabled]);
};
