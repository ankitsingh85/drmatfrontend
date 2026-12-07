// pages/index.tsx
"use client";
import { API_URL } from "@/config/api";
import Cookies from "js-cookie";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Topbar from "@/components/Layout/Topbar";
import Footer from "@/components/Layout/Footer";
import styles from "@/styles/Home.module.css";
import SearchBar from "@/components/Layout/SearchBar";
import "swiper/css";
import "swiper/css/pagination";
import "swiper/css/navigation";
import ProductCard from "@/components/Layout/ProductCard";
import ClinicCategories from "@/components/homePage/categories";
import OfferCard from "@/components/homePage/offerCard";
import FeaturedSection from "@/components/Layout/FeaturedSection";
import B2BBanner from "@/components/Layout/B2BBanner";
import ProductOffer from "./ProductOffer";
// import Offer3 from "./ClinicOffer";
import TreatmentOffer from "./TreatmentOffer";

import Treatment from "./Treatment";
import TreatmentPlans from "./TreatmentPlans";
import HappyStories from "./HappyStories";
import Link from "next/link";
import TopProducts from "@/components/Layout/TopProducts";
import ProductCategory from "@/components/homePage/productCategories";
import FullPageLoader from "@/components/common/FullPageLoader";
import ClinicOffer from "./ClinicOffer";
import RecommendedClinicsSection from "@/components/homePage/RecommendedClinicsSection";
import B2BProductCategories from "@/components/homePage/B2BProductCategories";
import B2BOffers from "@/components/homePage/B2BOffers";
import WorkshopTrainingCategories from "@/components/homePage/WorkshopTrainingCategories";
import CourseTypeCategories from "@/components/homePage/CourseTypeCategories";
import ClinicHiringPortal from "./ClinicHiringPortal";

const defaultFeaturedSlides = [
  {
    url: "/card-1.png",
    heading: "Book A Clinic Appointment",
    link: "/home/findClinicsPage",
  },
  { url: "/card-2.png", heading: "Book A Video Consultation", link: "/video-consultation" },
  { url: "/card-3.png", heading: "Take Free Hair & Skin Test", link: "/#" },
];

// No built-in fallback: the full-width banner only shows once admin uploads one.
const defaultB2BFeaturedSlides: { url: string; heading: string; link: string }[] = [];

const Index = () => {
  const router = useRouter();
  const [isHydrated, setIsHydrated] = useState(false);

  // The browser's own scroll-restoration remembers the last scroll offset
  // on this URL and reapplies it on a hard reload — as the page's section
  // heights change over time, that same remembered pixel offset can land
  // in a completely different section than before. The home page should
  // always open at the top on a fresh load, so force that explicitly.
  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
    window.scrollTo(0, 0);
  }, []);
  const currentRole = isHydrated ? Cookies.get("role")?.toLowerCase() : null;
  const isBusinessMode =
    currentRole === "clinic" || currentRole === "doctor" || currentRole === "b2buser";
  const isClinicMode = currentRole === "clinic";

  // loader / prefetch state
  const [appReady, setAppReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("Preparing...");
  const [featuredSlides, setFeaturedSlides] = useState(defaultFeaturedSlides);
  const [b2bFeaturedSlides, setB2BFeaturedSlides] = useState(defaultB2BFeaturedSlides);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (isBusinessMode) {
      setAppReady(true);
      return;
    }

    let mounted = true;

    // const API_BASE =
    //   process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";

    const endpoints = [
      "/api/clinic-categories",
      "/api/top-products",
      "/api/offers",
      "/api/latest-offers",
      "/api/categories",
      "/api/treatment-shorts",
      "/api/latest-shorts",
    ];

    const fetchWithTimeout = async (url: string, ms = 10000) => {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), ms);
      try {
        const res = await fetch(url, { signal: controller.signal });
        return res;
      } finally {
        clearTimeout(id);
      }
    };

    (async () => {
      try {
        setMessage("Loading homepage data...");
        for (let i = 0; i < endpoints.length; i++) {
          if (!mounted) return;
          const ep = endpoints[i];
          setMessage(`Loading ${ep.replace("/api/", "")}...`);
          try {
            const res = await fetchWithTimeout(`${API_URL}${ep}`, 10_000);
            try {
              await res?.json();
            } catch {
              // ignore JSON parse errors
            }
          } catch (err) {
            console.warn(`Prefetch failed for ${ep}`, err);
          }
          setProgress(Math.round(((i + 1) / endpoints.length) * 100));
        }

        if (!mounted) return;
        setMessage("Finalizing...");
        await new Promise((r) => setTimeout(r, 200));
        setAppReady(true);
      } catch (err) {
        console.error("Prefetch error", err);
        if (!mounted) return;
        setMessage("Some data failed to load — opening page");
        setAppReady(true);
      }
    })();

    const safetyTimeout = setTimeout(() => {
      if (mounted && !appReady) {
        console.warn("Safety timeout reached, opening page anyway.");
        setMessage("Taking too long — opening the page");
        setAppReady(true);
      }
    }, 20_000);

    return () => {
      mounted = false;
      clearTimeout(safetyTimeout);
    };
  }, [isBusinessMode]);

  useEffect(() => {
    if (isBusinessMode) return;

    let mounted = true;

    const fetchFeaturedSlides = async () => {
      try {
        const res = await fetch(`${API_URL}/featured-section/active`);
        const data = await res.json();

        if (!res.ok || !Array.isArray(data) || data.length === 0) return;

        const slides = data.map((item: any) => ({
          url: item.imageUrl,
          heading: item.heading,
          link: item.link || "/#",
        }));

        if (mounted) setFeaturedSlides(slides);
      } catch (err) {
        console.warn("Failed to load featured section", err);
      }
    };

    fetchFeaturedSlides();

    return () => {
      mounted = false;
    };
  }, [isBusinessMode]);

  useEffect(() => {
    if (!isBusinessMode) return;

    let mounted = true;

    const fetchB2BFeaturedSlides = async () => {
      try {
        const res = await fetch(`${API_URL}/b2b-featured-section/active`);
        const data = await res.json();

        if (!res.ok || !Array.isArray(data) || data.length === 0) return;

        const slides = data.map((item: any) => ({
          url: item.imageUrl,
          heading: item.heading,
          link: item.link || "/#",
        }));

        if (mounted) setB2BFeaturedSlides(slides);
      } catch (err) {
        console.warn("Failed to load B2B featured section", err);
      }
    };

    fetchB2BFeaturedSlides();

    return () => {
      mounted = false;
    };
  }, [isBusinessMode]);

  if (isBusinessMode) {
    return (
      <>
        <Topbar />
        <div style={{ position: "relative" }}>
          <B2BBanner banner={b2bFeaturedSlides[0] || null} loading={!appReady} />
        </div>
        <div style={{ backgroundColor: "#ffffff" }}>
          <div style={{ padding: "30px 60px" }}>
                      <B2BProductCategories/>
            <B2BOffers />


            <WorkshopTrainingCategories/>
            <CourseTypeCategories/>
            {/* {isClinicMode && <ClinicHiringPortal />} */}
          </div>
        </div>
        <Footer />
      </>
    );
  }

  return (
    <>
      {/* Loader overlay */}
      {!appReady && <FullPageLoader />}

      {/* Main page */}
      <Topbar />

      <div className={styles.blueBackground}>
        <SearchBar />
        <div style={{ position: "relative" }}>
          <FeaturedSection
            slides={featuredSlides}
            loading={!appReady} // 👈 pass loader state
          />
        </div>
      </div>

      <div className={styles.bgcolor}>
        <ClinicCategories
          title="Find Top Derma Clinic"
          backgroundColor="white"
          textBg="#D9EBFD"
          border="2px solid #D9EBFD"
        />

        <RecommendedClinicsSection />

<h2
          style={{
            textAlign: "center",
            margin: "20px",
            fontWeight: "700",
            fontSize: "26px",
            textDecoration:"underline",
          }}
        >
         Latest Coupon Offer
        </h2>
        <div
          style={{
            display: "flex",
            gap: "20px",
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
          <ClinicOffer/>
        </div>
 <TreatmentPlans />

<div
            style={{
              padding: "0px 0px",
              backgroundColor: "#ffffff",
              marginTop: "0px",
            }}
          >
            <h2
              style={{
                textAlign: "center",
                marginBottom: "20px",
                fontWeight: "700",
                fontSize: "26px",
                            textDecoration:"underline",

              }}
            >
             Best Treatment Offers
            </h2>
            <div
              style={{
                display: "flex",
                gap: "20px",
                justifyContent: "center",
                flexWrap: "nowrap",
              }}
            >
              <TreatmentOffer/>
            </div>
          </div>


 <div style={{ padding: "0px 0 0px 0" }}>
          <ProductCategory
            title="Popular Product Categories"
            backgroundColor="#ffffff"
            textBg="white"
            border="7px solid white"
          />
        </div>


        <div
          style={{
            padding: "16px 0px",
            backgroundColor: "#ffffff",
            marginTop: "1rem",
          }}
        >
          <h1
            style={{
              textAlign: "center",
              marginBottom: "30px",
              fontWeight: "700",
              fontSize: "26px",
                          textDecoration:"underline",

            }}
          >
           Top Hair & Skin Products recommended by Dermatologist
          </h1>
          {<TopProducts />}
          {/* <Link href="/product-listing">
            <h5
              style={{
                textAlign: "center",
                marginBottom: "40px",
                textDecoration: "underline",
              }}
            >
              Show More
            </h5>
          </Link> */}
          
        </div>

       

       

        <div style={{ padding: "8px 0 18px", backgroundColor: "#ffffff" }}>
         
        </div>
      </div>

      <div
        style={{
          padding: "10px 0px",
          backgroundColor: "#ffffff",
          marginTop: "-40px",
        }}
      >
        <h2
          style={{
            textAlign: "center",
            margin: "20px",
            fontWeight: "700",
            fontSize: "26px",
                        textDecoration:"underline",

          }}
        >
          Special Offers on Products      </h2>
        <div
          style={{
            display: "flex",
            gap: "20px",
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
           <ProductOffer/>
        </div>
      </div>
      <div
        style={{
          padding: "10px 20px",
          backgroundColor: "#ffffff",
          marginTop: "-40px",
        }}
      >
        <h2
          style={{
            textAlign: "center",
            marginBottom: "14px",
            marginTop: "32px",
            fontWeight: "700",
            fontSize: "26px",
                        textDecoration:"underline",

          }}
        >
          Treatment Procedure
        </h2>
        <div
          style={{
            display: "flex",
            gap: "20px",
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
          <Treatment />
        </div>
      </div>
{/* <h2
          style={{
            textAlign: "center",
            margin: "20px",
            fontWeight: "700",
            fontSize: "26px",
          }}
        >
          Offer4
        </h2>
        <div
          style={{
            display: "flex",
            gap: "20px",
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
          <Offer4/>
        </div> */}
      <div
        style={{
          padding: "10px 20px",
          backgroundColor: "#ffffff",
          marginTop: "-40px",
        }}
      >
        <h2
          style={{
            textAlign: "center",
            marginBottom: "14px",
            marginTop: "32px",
            fontWeight: "700",
            fontSize: "26px",
                        textDecoration:"underline",

          }}
        >
          Happy Stories
        </h2>
        <div
          style={{
            display: "flex",
            gap: "20px",
            justifyContent: "center",
            flexWrap: "wrap",
          }}
        >
          <HappyStories />
        </div>
      </div>
      <Footer />
    </>
  );
};

export default Index;
