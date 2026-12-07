"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Cookies from "js-cookie";
import { jwtDecode } from "jwt-decode";
import Topbar from "@/components/Layout/Topbar";
import Footer from "@/components/Layout/Footer";
import SubscriptionPlan from "@/components/ClinicAdmin/SubscriptionPlan";

/**
 * Standalone Subscription Plan page for clinics (opened from the B2B home
 * banner). Shows the active plan + add-ons, or the pricing if no plan yet —
 * the same component the clinic dashboard uses, but outside the dashboard.
 */
export default function ClinicSubscriptionPage() {
  const router = useRouter();
  const [clinicId, setClinicId] = useState("");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = Cookies.get("token");
    const role = (Cookies.get("role") || "").toLowerCase();
    if (!token || role !== "clinic") {
      router.replace("/businesslogin");
      return;
    }
    try {
      const decoded: any = jwtDecode(token);
      if (!decoded?.id) throw new Error("bad token");
      setClinicId(decoded.id);
      setReady(true);
    } catch {
      router.replace("/businesslogin");
    }
  }, [router]);

  return (
    <>
      <Topbar />
      <main
        style={{
          minHeight: "70vh",
          padding: "24px 16px 48px",
          background: "linear-gradient(180deg, #eef5ff 0%, #ffffff 60%)",
        }}
      >
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <button
            type="button"
            onClick={() => router.push("/")}
            style={{
              background: "none", border: 0, color: "#0d5d8f", fontWeight: 600,
              cursor: "pointer", marginBottom: 12, fontSize: 14,
            }}
          >
            ← Back to home
          </button>
          <div
            style={{
              background: "#fff", borderRadius: 24, padding: 24,
              boxShadow: "0 10px 40px rgba(15, 23, 42, 0.08)",
            }}
          >
            {ready ? <SubscriptionPlan clinicId={clinicId} /> : <p>Loading...</p>}
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
