"use client";

import React, { useEffect, useState } from "react";
import Cookies from "js-cookie";
import { useRouter } from "next/router";
import { API_URL } from "@/config/api";
import { resolveMediaUrl } from "@/lib/media";
import { useToast } from "@/context/ToastContext";

type OfferSlot = {
  slot: "bulkPurchase" | "coursesTraining" | "hiringStaff";
  label: string;
  imageUrl: string;
  title?: string;
};

const TILE_INFO: Record<string, { title: string; text: string; cta: string }> = {
  bulkPurchase: {
    title: "Product Bulk Purchase",
    text: "Buy in bulk and get the best prices with custom quotations.",
    cta: "Enquire now",
  },
  coursesTraining: {
    title: "Courses & Training Enquiry",
    text: "Industry-focused programs to upskill you and your team.",
    cta: "Enquire now",
  },
  hiringStaff: {
    title: "Hiring Staff",
    text: "Find qualified candidates and hire faster for your clinic.",
    cta: "Hire now",
  },
};

const FORM_TITLE: Record<string, string> = {
  bulkPurchase: "Bulk Purchase Enquiry",
  coursesTraining: "Courses & Training Enquiry",
};

const REQUIREMENT_HINT: Record<string, string> = {
  bulkPurchase: "Which products do you want to buy in bulk, and roughly how many?",
  coursesTraining: "Which courses / training are you interested in, and for how many people?",
};

const emptyForm = {
  name: "",
  phone: "",
  email: "",
  clinicName: "",
  city: "",
  quantity: "",
  requirement: "",
};

/**
 * Three offer tiles shown below "B2B Products" on the B2B home page.
 *  1 Bulk Purchase  -> enquiry form
 *  2 Courses & Training -> enquiry form
 *  3 Hiring Staff   -> Hiring page
 */
const B2BOffers = () => {
  const router = useRouter();
  const toast = useToast();
  const [offers, setOffers] = useState<OfferSlot[]>([]);
  const [openSlot, setOpenSlot] = useState<"bulkPurchase" | "coursesTraining" | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState<string>("");

  useEffect(() => {
    let active = true;
    fetch(`${API_URL}/b2b-offers/active`)
      .then((res) => res.json())
      .then((data) => {
        if (active && Array.isArray(data)) setOffers(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const openForm = (slot: "bulkPurchase" | "coursesTraining") => {
    const digits = (Cookies.get("contactNo") || "").replace(/\D/g, "").slice(-10);
    setForm({
      ...emptyForm,
      name: Cookies.get("username") || "",
      phone: digits,
      email: Cookies.get("email") || "",
      clinicName: Cookies.get("clinicName") || "",
    });
    setDone("");
    setOpenSlot(slot);
  };

  const handleTile = (slot: OfferSlot["slot"]) => {
    if (slot === "hiringStaff") {
      router.push("/home/ClinicHiringPortal");
      return;
    }
    openForm(slot);
  };

  const set = (key: keyof typeof emptyForm, value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openSlot) return;
    if (!form.name.trim()) return toast.error("Please enter your name");
    if (form.phone.replace(/\D/g, "").length !== 10) return toast.error("Enter a valid 10-digit contact number");
    if (form.requirement.trim().length < 5) return toast.error("Please describe your requirement");

    setSubmitting(true);
    try {
      const token = Cookies.get("token");
      const res = await fetch(`${API_URL}/b2b-enquiries`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          ...form,
          type: openSlot,
          requesterRole: (Cookies.get("role") || "").toLowerCase(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to raise enquiry");
      setDone(data?.enquiryCode || "submitted");
      toast.success("Enquiry raised. Our team will contact you soon.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to raise enquiry");
    } finally {
      setSubmitting(false);
    }
  };

  if (offers.length === 0) return null;

  const input: React.CSSProperties = {
    width: "100%", padding: "11px 13px", borderRadius: 10, border: "1px solid #cbd5e1",
    fontSize: 15, background: "#fff", boxSizing: "border-box",
  };
  const label: React.CSSProperties = { fontSize: 13, fontWeight: 600, color: "#334155", marginBottom: 4, display: "block" };

  return (
    <section style={{ margin: "44px 0 12px" }}>
      <style>{`
        .b2bOfferCard { transition: transform .22s ease, box-shadow .22s ease; }
        .b2bOfferCard:hover { transform: translateY(-6px); box-shadow: 0 18px 40px rgba(15,23,42,.18); }
        .b2bOfferCard:hover .b2bOfferImg { transform: scale(1.04); }
        .b2bOfferCard:hover .b2bOfferCta { background: linear-gradient(135deg,#0d5d8f,#14b8a6); color:#fff; border-color: transparent; }
        .b2bOfferImg { transition: transform .35s ease; }
      `}</style>

      <div style={{ textAlign: "center", marginBottom: 26 }}>
        <h2 style={{ margin: 0, fontSize: 30, fontWeight: 800, color: "#0f172a" }}>B2B Offers</h2>
        <div style={{ width: 64, height: 4, borderRadius: 4, margin: "10px auto 8px", background: "linear-gradient(90deg,#0d5d8f,#14b8a6)" }} />
        <p style={{ margin: 0, color: "#64748b", fontSize: 15 }}>
          Special services for clinics, doctors and business partners
        </p>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 26,
        }}
      >
        {offers.map((offer) => {
          const info = TILE_INFO[offer.slot];
          return (
            <div
              key={offer.slot}
              className="b2bOfferCard"
              role="button"
              tabIndex={0}
              onClick={() => handleTile(offer.slot)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") handleTile(offer.slot);
              }}
              style={{
                cursor: "pointer", borderRadius: 22, overflow: "hidden", background: "#fff",
                boxShadow: "0 8px 24px rgba(15,23,42,.10)", border: "1px solid #e2e8f0",
                display: "flex", flexDirection: "column",
              }}
            >
              <div style={{ aspectRatio: "3 / 2", overflow: "hidden", background: "#f1f5f9" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="b2bOfferImg"
                  src={resolveMediaUrl(offer.imageUrl) || offer.imageUrl}
                  alt={offer.title || info.title}
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              </div>
              <div style={{ padding: "18px 20px 20px", display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
                <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800, color: "#0f172a" }}>
                  {offer.title || info.title}
                </h3>
                <p style={{ margin: 0, fontSize: 14, color: "#64748b", lineHeight: 1.5, flex: 1 }}>{info.text}</p>
                <span
                  className="b2bOfferCta"
                  style={{
                    alignSelf: "flex-start", marginTop: 10, padding: "9px 20px", borderRadius: 999,
                    border: "2px solid #0d5d8f", color: "#0d5d8f", fontWeight: 700, fontSize: 14,
                    transition: "all .2s ease",
                  }}
                >
                  {info.cta} →
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {openSlot && (
        <div
          onClick={() => !submitting && setOpenSlot(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.6)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2000, padding: 16 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 20, padding: 26, width: "100%", maxWidth: 560, maxHeight: "92vh", overflowY: "auto" }}
          >
            {done ? (
              <div style={{ textAlign: "center", padding: "16px 4px" }}>
                <div style={{ fontSize: 46 }}>✅</div>
                <h2 style={{ margin: "6px 0" }}>Enquiry raised!</h2>
                <p style={{ color: "#475569", margin: "0 0 4px" }}>
                  Your reference number is <strong>{done}</strong>.
                </p>
                <p style={{ color: "#475569", margin: "0 0 18px" }}>Our team will contact you shortly.</p>
                <button
                  type="button"
                  onClick={() => setOpenSlot(null)}
                  style={{ background: "#0d5d8f", color: "#fff", border: 0, borderRadius: 999, padding: "10px 28px", fontWeight: 700, cursor: "pointer" }}
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={submit}>
                <h2 style={{ margin: "0 0 4px" }}>{FORM_TITLE[openSlot]}</h2>
                <p style={{ margin: "0 0 16px", color: "#64748b", fontSize: 14 }}>
                  Tell us what you need and our team will get back to you.
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                  <div>
                    <label style={label}>Name *</label>
                    <input style={input} value={form.name} onChange={(e) => set("name", e.target.value)} />
                  </div>
                  <div>
                    <label style={label}>Contact number *</label>
                    <input
                      style={input}
                      inputMode="numeric"
                      maxLength={10}
                      value={form.phone}
                      onChange={(e) => set("phone", e.target.value.replace(/\D/g, ""))}
                    />
                  </div>
                  <div>
                    <label style={label}>Email</label>
                    <input style={input} type="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
                  </div>
                  <div>
                    <label style={label}>Clinic / Business name</label>
                    <input style={input} value={form.clinicName} onChange={(e) => set("clinicName", e.target.value)} />
                  </div>
                  <div>
                    <label style={label}>City</label>
                    <input style={input} value={form.city} onChange={(e) => set("city", e.target.value)} />
                  </div>
                  <div>
                    <label style={label}>{openSlot === "bulkPurchase" ? "Quantity" : "No. of people"}</label>
                    <input style={input} value={form.quantity} onChange={(e) => set("quantity", e.target.value)} />
                  </div>
                </div>
                <div style={{ marginTop: 14 }}>
                  <label style={label}>Your requirement *</label>
                  <textarea
                    style={{ ...input, resize: "vertical" }}
                    rows={4}
                    placeholder={REQUIREMENT_HINT[openSlot]}
                    value={form.requirement}
                    onChange={(e) => set("requirement", e.target.value)}
                  />
                </div>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setOpenSlot(null)}
                    style={{ padding: "11px 22px", borderRadius: 999, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer", fontWeight: 600 }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    style={{
                      padding: "11px 28px", borderRadius: 999, border: 0, color: "#fff", fontWeight: 800, cursor: "pointer",
                      background: "linear-gradient(135deg, #0d5d8f 0%, #14b8a6 100%)", opacity: submitting ? 0.7 : 1,
                    }}
                  >
                    {submitting ? "Submitting..." : "Raise Enquiry"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

export default B2BOffers;
