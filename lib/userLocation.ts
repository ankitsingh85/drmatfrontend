import Cookies from "js-cookie";

/**
 * Single source of truth for the visitor's location (top-bar selection,
 * browser GPS detection, etc.). Stored in cookies so every page shares it;
 * every save fires LOCATION_CHANGED_EVENT so location-aware pages (e.g.
 * Find Clinics) reload for the new spot.
 */

export const LOCATION_CHANGED_EVENT = "location-changed";

export interface UserLocation {
  latitude: number;
  longitude: number;
  summary?: string;
}

const COOKIE_DAYS = 7;

export const readUserLocation = (): UserLocation | null => {
  const latitude = Number(Cookies.get("latitude"));
  const longitude = Number(Cookies.get("longitude"));
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude === 0 && longitude === 0) return null;
  return { latitude, longitude, summary: Cookies.get("location") || undefined };
};

/** Saves the location and notifies listeners. A missing summary keeps the
 * existing label only if the coordinates are unchanged; otherwise the
 * stale label is cleared so the top bar doesn't show the old city. */
export const saveUserLocation = (location: UserLocation) => {
  const previous = readUserLocation();
  const moved =
    !previous ||
    Math.abs(previous.latitude - location.latitude) > 0.0005 ||
    Math.abs(previous.longitude - location.longitude) > 0.0005;

  try {
    Cookies.set("latitude", String(location.latitude), { expires: COOKIE_DAYS });
    Cookies.set("longitude", String(location.longitude), { expires: COOKIE_DAYS });
    if (location.summary) {
      Cookies.set("location", location.summary, { expires: COOKIE_DAYS });
    } else if (moved) {
      Cookies.remove("location");
    }
  } catch {
    // Cookie writes can fail (blocked storage); listeners still get the event.
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<UserLocation>(LOCATION_CHANGED_EVENT, {
        detail: { ...location, summary: location.summary || (moved ? undefined : previous?.summary) },
      })
    );
  }
};

/** Subscribe to location changes; returns an unsubscribe function. */
export const onUserLocationChange = (callback: (location: UserLocation) => void) => {
  if (typeof window === "undefined") return () => undefined;
  const handler = (event: Event) => {
    const detail = (event as CustomEvent<UserLocation>).detail;
    callback(detail || readUserLocation() || ({} as UserLocation));
  };
  window.addEventListener(LOCATION_CHANGED_EVENT, handler);
  return () => window.removeEventListener(LOCATION_CHANGED_EVENT, handler);
};

export const sameLocation = (a?: UserLocation | null, b?: UserLocation | null) =>
  Boolean(a && b) &&
  Math.abs((a as UserLocation).latitude - (b as UserLocation).latitude) < 0.0005 &&
  Math.abs((a as UserLocation).longitude - (b as UserLocation).longitude) < 0.0005;
