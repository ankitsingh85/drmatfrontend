"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  onUserLocationChange,
  readUserLocation,
  sameLocation,
} from "@/lib/userLocation";
import ClinicCard from "@/components/Layout/clinicCard";
import SideCategories from "@/components/Layout/SideCategories";
import styles from "@/styles/pages/findClinicsPage.module.css";
import Footer from "@/components/Layout/Footer";
import Topbar from "@/components/Layout/Topbar";
import MobileNavbar from "@/components/Layout/MobileNavbar";
import { API_URL } from "@/config/api";
import FullPageLoader from "@/components/common/FullPageLoader";
import { resolveMediaUrl } from "@/lib/media";

const ITEMS_PER_PAGE = 5;
// Must match the radius used by GET /clinics/nearby on the backend.
const NEARBY_RADIUS_KM = 30;

interface ClinicCategory {
  _id: string;
  categoryId: string;
  name: string;
  imageUrl: string;
}

interface Clinic {
  _id: string;
  slug?: string;
  cuc: string;
  clinicName: string;
  website?: string;
  contactNumber?: string;
  email: string;
  address: string;
  clinicStatus?: string;
  verifiedBadge?: boolean;
  isActive?: boolean;
  dermaCategory?: ClinicCategory;
  doctors?: any[];
  clinicLogo?: string;
  bannerImage?: string;
  photos?: string[];
  // Ranking inputs: subscription plan + add-ons rank above plan-only,
  // which ranks above no plan; distanceKm (only present when the /nearby
  // endpoint was used) orders clinics within each tier, nearest first.
  hasActiveSubscription?: boolean;
  hasSubscriptionAddons?: boolean;
  distanceKm?: number;
}

interface SelectedLocation {
  latitude: number;
  longitude: number;
  label?: string;
}

/** The location saved by the top bar / GPS detection (shared cookies). */
const readSelectedLocation = (): SelectedLocation | null => {
  const stored = readUserLocation();
  return stored
    ? { latitude: stored.latitude, longitude: stored.longitude, label: stored.summary }
    : null;
};

// 0 = plan + add-ons, 1 = plan only, 2 = no plan (free listing).
const subscriptionTierRank = (clinic: Clinic) => {
  if (clinic.hasActiveSubscription && clinic.hasSubscriptionAddons) return 0;
  if (clinic.hasActiveSubscription) return 1;
  return 2;
};

const FindClinicsPage: React.FC = () => {
  const router = useRouter();
  const categoryQuery = useMemo(() => {
    const value = router.query.category;
    return Array.isArray(value) ? value[0] : value || null;
  }, [router.query.category]);

  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [categories, setCategories] = useState<ClinicCategory[]>([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    categoryQuery
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [clinicError, setClinicError] = useState("");
  // The location the list is filtered by; null = no location known, so the
  // list isn't radius-limited.
  const [activeLocation, setActiveLocation] = useState<SelectedLocation | null>(null);
  // Increments on every load so a slow response for an old location can't
  // overwrite the list for the newer one.
  const requestIdRef = useRef(0);
  const activeLocationRef = useRef<SelectedLocation | null>(null);
  useEffect(() => {
    activeLocationRef.current = activeLocation;
  }, [activeLocation]);

  const getImage = (img?: string) => {
    return resolveMediaUrl(img) || img || "";
  };

  const fetchCategories = async () => {
    try {
      const res = await fetch(`${API_URL}/clinic-categories`);
      if (!res.ok) throw new Error("Failed to load categories");
      const data = await res.json();
      setCategories(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setCategories([]);
    }
  };

  /** No location at all — show every clinic (ranked by plan only). */
  const fetchAllClinics = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    try {
      setLoading(true);
      setClinicError("");
      const res = await fetch(`${API_URL}/clinics`);
      if (!res.ok) throw new Error("Failed to load clinics");
      const data = await res.json();
      if (requestId !== requestIdRef.current) return;
      setClinics(Array.isArray(data) ? data : []);
      setActiveLocation(null);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      console.error(err);
      setClinicError("Failed to load clinics");
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, []);

  /** Only clinics within NEARBY_RADIUS_KM of the given point. */
  const fetchNearbyClinics = useCallback(async (location: SelectedLocation) => {
    const requestId = ++requestIdRef.current;
    try {
      setLoading(true);
      setClinicError("");
      const res = await fetch(
        `${API_URL}/clinics/nearby?lat=${location.latitude}&lng=${location.longitude}`
      );
      if (!res.ok) throw new Error("Nearby API failed");
      const data = await res.json();
      if (requestId !== requestIdRef.current) return;
      setClinics(Array.isArray(data) ? data : []);
      setActiveLocation(location);
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      console.error("Nearby clinics failed", error);
      // Don't silently fall back to every clinic in the country — that's
      // what made far-away clinics show up for a selected city.
      setClinics([]);
      setActiveLocation(location);
      setClinicError("Couldn't load clinics near your location. Please try again.");
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, []);

  /** Selected top-bar location first; device GPS only if none is set. */
  const loadClinicsForLocation = useCallback(() => {
    const selected = readSelectedLocation();
    if (selected) {
      fetchNearbyClinics(selected);
      return;
    }

    if (typeof window === "undefined" || !navigator.geolocation) {
      fetchAllClinics();
      return;
    }

    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) =>
        fetchNearbyClinics({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          label: "your current location",
        }),
      () => fetchAllClinics(),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, [fetchAllClinics, fetchNearbyClinics]);

  useEffect(() => {
    fetchCategories();
    // First load: the saved/default location (or browser GPS if none yet).
    loadClinicsForLocation();

    // Every later change — picked in the top bar, detected by the browser,
    // or set by another component — reloads clinics for the new location.
    const unsubscribe = onUserLocationChange((next) => {
      if (!Number.isFinite(next.latitude) || !Number.isFinite(next.longitude)) return;
      setCurrentPage(1);
      fetchNearbyClinics({
        latitude: next.latitude,
        longitude: next.longitude,
        label: next.summary,
      });
    });

    // Location changed in another tab: re-check when this tab is shown again.
    const handleVisible = () => {
      if (document.visibilityState !== "visible") return;
      const saved = readSelectedLocation();
      if (saved && !sameLocation(saved, activeLocationRef.current)) {
        setCurrentPage(1);
        fetchNearbyClinics(saved);
      }
    };
    document.addEventListener("visibilitychange", handleVisible);

    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", handleVisible);
    };
  }, [loadClinicsForLocation, fetchNearbyClinics]);

  useEffect(() => {
    setSelectedCategoryId(categoryQuery);
  }, [categoryQuery]);

  const filteredClinics = useMemo(() => {
    const term = search.trim().toLowerCase();

    // Search stays inside the same radius as the list itself.
    return clinics
      .filter((clinic) => {
        const matchCategory = selectedCategoryId
          ? clinic.dermaCategory?._id === selectedCategoryId
          : true;
        const matchSearch =
          !term ||
          String(clinic.clinicName || "").toLowerCase().includes(term) ||
          String(clinic.address || "").toLowerCase().includes(term);
        return matchCategory && matchSearch;
      })
      // Plan + add-ons first, then plan only, then free listings;
      // nearest first within each group.
      .sort((a, b) => {
        const tierDiff = subscriptionTierRank(a) - subscriptionTierRank(b);
        if (tierDiff !== 0) return tierDiff;
        return (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity);
      });
  }, [clinics, selectedCategoryId, search]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredClinics.length / ITEMS_PER_PAGE)
  );

  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;
  const paginatedClinics = filteredClinics.slice(
    startIndex,
    startIndex + ITEMS_PER_PAGE
  );

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(1);
  }, [totalPages, currentPage]);

  const emptyMessage = activeLocation
    ? `No clinics found within ${NEARBY_RADIUS_KM} km of ${
        activeLocation.label || "the selected location"
      }${search.trim() ? " matching your search" : ""}. Try another location from the top bar.`
    : "No clinics found.";

  return (
    <>
      <Topbar />
      {loading && <FullPageLoader />}

      <div className={styles.mobileCategories}>
        {categories.map((cat) => (
          <div
            key={cat._id}
            className={`${styles.mobileCategoryItem} ${
              selectedCategoryId === cat._id ? styles.activeCategory : ""
            }`}
            onClick={() => {
              setSelectedCategoryId(cat._id);
              setCurrentPage(1);
            }}
          >
            <img src={getImage(cat.imageUrl)} alt={cat.name} />
            <span>{cat.name}</span>
          </div>
        ))}
      </div>

      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <SideCategories
            categories={categories}
            selectedCategoryId={selectedCategoryId}
            onCategorySelect={(id) => {
              setSelectedCategoryId(id);
              setCurrentPage(1);
            }}
          />
        </aside>

        <main className={styles.main}>
          <div className={styles.headerRow}>
            <div className={styles.searchWrapper}>
              <input
                type="text"
                placeholder="Search clinics by name or address"
                className={styles.searchBarSC}
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setCurrentPage(1);
                }}
              />
              <button className={styles.searchButton}>Search</button>
            </div>
          </div>

          {!loading && activeLocation && (
            <p className={styles.status} style={{ marginTop: 0 }}>
              Showing clinics within {NEARBY_RADIUS_KM} km of{" "}
              <strong>{activeLocation.label || "your location"}</strong>
            </p>
          )}

          {loading
            ? null
            : clinicError
            ? <p className={styles.error}>{clinicError}</p>
            : paginatedClinics.length === 0
            ? <p className={styles.status}>{emptyMessage}</p>
            : paginatedClinics.map((clinic) => (
                <ClinicCard
                  key={clinic._id}
                  clinic={{
                    ...clinic,
                    name: clinic.clinicName,
                    mobile: clinic.contactNumber,
                    photos: clinic.photos || [],
                  }}
                />
              ))}

          <div className={styles.pagination}>
            {Array.from({ length: totalPages }, (_, idx) => (
              <button
                key={idx}
                onClick={() => setCurrentPage(idx + 1)}
                className={`${styles.pageButton} ${
                  currentPage === idx + 1 ? styles.active : ""
                }`}
              >
                {idx + 1}
              </button>
            ))}
          </div>
        </main>
      </div>

      <MobileNavbar />
      <Footer />
    </>
  );
};

export default FindClinicsPage;
