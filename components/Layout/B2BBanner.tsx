"use client";

import React, { useEffect, useState } from "react";
import Cookies from "js-cookie";
import { useRouter } from "next/router";
import { FiArrowRight } from "react-icons/fi";
import { resolveMediaUrl } from "@/lib/media";

type B2BBannerProps = {
  banner: { url: string; heading: string; link?: string } | null;
  loading?: boolean;
};

/**
 * The single full-width B2B home-page banner + a "Subscribe Now" button.
 * Where it leads depends on who is signed in:
 *  - clinic    -> their Subscription Plan page (current plan + add-ons, or pricing)
 *  - B2B user  -> the "Become a Clinic" application form
 *  - anyone else (doctor / guest) -> the link set by the admin
 */
const B2BBanner = ({ banner, loading }: B2BBannerProps) => {
  const router = useRouter();
  const [role, setRole] = useState("");

  useEffect(() => {
    setRole((Cookies.get("role") || "").toLowerCase());
  }, []);

  if (loading || !banner) return null;

  const handleClick = () => {
    const currentRole = (Cookies.get("role") || "").toLowerCase();
    if (currentRole === "clinic") {
      router.push("/ClinicSubscription");
      return;
    }
    if (currentRole === "b2buser") {
      router.push("/B2BUserDashboard?openBecomeClinic=1");
      return;
    }
    router.push(banner.link || "/#");
  };

  const label = role === "b2buser" ? "Become a Clinic" : "Subscribe Now";

  return (
    <div style={{ position: "relative", width: "100%", marginBottom: 34 }}>
      <style>{`
        @keyframes b2bBtnGlow {
          0%, 100% { box-shadow: 0 10px 26px rgba(13,93,143,.35), 0 0 0 0 rgba(20,184,166,.45); }
          50% { box-shadow: 0 12px 30px rgba(13,93,143,.45), 0 0 0 10px rgba(20,184,166,0); }
        }
        .b2bSubscribeBtn { transition: transform .2s ease, filter .2s ease; }
        .b2bSubscribeBtn:hover { transform: translate(-50%, -3px) scale(1.04); filter: brightness(1.08); }
        .b2bSubscribeBtn:hover .b2bArrow { transform: translateX(4px); }
        .b2bArrow { transition: transform .2s ease; }
        @media (max-width: 600px) {
          .b2bSubscribeBtn { padding: 10px 20px !important; font-size: 14px !important; }
        }
      `}</style>

      <div
        role="button"
        tabIndex={0}
        onClick={handleClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") handleClick();
        }}
        style={{
          width: "100%",
          aspectRatio: "1920 / 500",
          overflow: "hidden",
          cursor: "pointer",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={resolveMediaUrl(banner.url) || banner.url}
          alt={banner.heading || "Banner"}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      </div>

      {/* Straddles the banner's bottom edge so it never covers the artwork. */}
      <button
        type="button"
        className="b2bSubscribeBtn"
        onClick={handleClick}
        style={{
          position: "absolute",
          left: "50%",
          bottom: -26,
          transform: "translateX(-50%)",
          display: "inline-flex",
          alignItems: "center",
          gap: 10,
          padding: "14px 34px",
          border: "3px solid #ffffff",
          borderRadius: 999,
          background: "linear-gradient(135deg, #0d5d8f 0%, #0e8f9e 55%, #14b8a6 100%)",
          color: "#ffffff",
          fontSize: 17,
          fontWeight: 800,
          letterSpacing: 0.4,
          cursor: "pointer",
          whiteSpace: "nowrap",
          animation: "b2bBtnGlow 2.4s ease-in-out infinite",
        }}
      >
        {label}
        <span
          className="b2bArrow"
          style={{
            display: "inline-flex", alignItems: "center", justifyContent: "center",
            width: 26, height: 26, borderRadius: "50%", background: "rgba(255,255,255,.22)",
          }}
        >
          <FiArrowRight />
        </span>
      </button>
    </div>
  );
};

export default B2BBanner;
