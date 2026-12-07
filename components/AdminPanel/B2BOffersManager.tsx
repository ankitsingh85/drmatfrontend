"use client";

import React, { useEffect, useRef, useState } from "react";
import Cookies from "js-cookie";
import { API_URL } from "@/config/api";
import { resolveMediaUrl } from "@/lib/media";
import { useToast } from "@/context/ToastContext";

const REQUIRED_WIDTH = 600;
const REQUIRED_HEIGHT = 400;
const MAX_SIZE_MB = 5;

type Slot = {
  slot: "bulkPurchase" | "coursesTraining" | "hiringStaff";
  label: string;
  imageUrl: string;
  title?: string;
  isActive: boolean;
};

const SLOT_HELP: Record<Slot["slot"], string> = {
  bulkPurchase: "Opens the Bulk Purchase enquiry form for clinics & doctors.",
  coursesTraining: "Opens the Courses & Training enquiry form for clinics & doctors.",
  hiringStaff: "Takes the visitor to the Hiring page.",
};

const authHeader = (): Record<string, string> => {
  const token = Cookies.get("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const readDimensions = (file: File) =>
  new Promise<{ width: number; height: number }>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({ width: img.width, height: img.height });
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Unable to read the selected image."));
    };
    img.src = url;
  });

type Props = { canEdit?: boolean; canDelete?: boolean };

export default function B2BOffersManager({ canEdit = true, canDelete = true }: Props) {
  const toast = useToast();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const load = async () => {
    try {
      const res = await fetch(`${API_URL}/b2b-offers`, { headers: authHeader() });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Failed to load B2B offers");
      setSlots(data);
      setTitles(Object.fromEntries(data.map((s: Slot) => [s.slot, s.title || ""])));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load B2B offers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (slot: Slot, file?: File | null, isActive?: boolean) => {
    setBusy(slot.slot);
    try {
      const fd = new FormData();
      if (file) fd.append("image", file);
      fd.append("title", titles[slot.slot] ?? "");
      fd.append("isActive", String(isActive ?? slot.isActive));
      const res = await fetch(`${API_URL}/b2b-offers/${slot.slot}`, {
        method: "PUT",
        headers: authHeader(),
        body: fd,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to save offer");
      toast.success(`${slot.label} offer saved`);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save offer");
    } finally {
      setBusy(null);
    }
  };

  const onPick = async (slot: Slot, file?: File) => {
    const input = inputs.current[slot.slot];
    if (!file) return;
    try {
      if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
        throw new Error("Only PNG, JPG or WEBP images are allowed.");
      }
      if (file.size > MAX_SIZE_MB * 1024 * 1024) {
        throw new Error(`Image must be under ${MAX_SIZE_MB}MB.`);
      }
      const { width, height } = await readDimensions(file);
      if (width !== REQUIRED_WIDTH || height !== REQUIRED_HEIGHT) {
        throw new Error(
          `Image must be exactly ${REQUIRED_WIDTH}x${REQUIRED_HEIGHT}px. Selected image is ${width}x${height}px.`
        );
      }
      await save(slot, file);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid image");
    } finally {
      if (input) input.value = "";
    }
  };

  const remove = async (slot: Slot) => {
    if (!window.confirm(`Remove the ${slot.label} banner?`)) return;
    setBusy(slot.slot);
    try {
      const res = await fetch(`${API_URL}/b2b-offers/${slot.slot}`, {
        method: "DELETE",
        headers: authHeader(),
      });
      if (!res.ok) throw new Error("Failed to remove offer");
      toast.success("Offer removed");
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove offer");
    } finally {
      setBusy(null);
    }
  };

  if (loading) return <p>Loading B2B offers...</p>;

  return (
    <div style={{ padding: 8 }}>
      <h1 style={{ marginTop: 0 }}>B2B Offers</h1>
      <div
        style={{
          background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 12,
          padding: "12px 16px", marginBottom: 20, color: "#1e3a8a", fontSize: 14,
        }}
      >
        <p style={{ margin: "0 0 6px" }}>
          Three banners shown below <strong>B2B Products</strong> on the B2B home page.
        </p>
        <ul style={{ margin: 0, paddingLeft: 18 }}>
          <li>
            Required size: <strong>{REQUIRED_WIDTH}px x {REQUIRED_HEIGHT}px</strong> (PNG / JPG / WEBP, max {MAX_SIZE_MB}MB).
          </li>
          <li>Tile 1 — Bulk Purchase and Tile 2 — Courses &amp; Training open an enquiry form.</li>
          <li>Tile 3 — Hiring Staff goes to the Hiring page.</li>
        </ul>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 20 }}>
        {slots.map((slot, index) => (
          <div
            key={slot.slot}
            style={{
              background: "#fff", borderRadius: 16, padding: 16,
              boxShadow: "0 4px 18px rgba(15,23,42,.08)", opacity: busy === slot.slot ? 0.6 : 1,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b" }}>TILE {index + 1}</div>
            <h3 style={{ margin: "2px 0 4px" }}>{slot.label}</h3>
            <p style={{ margin: "0 0 12px", fontSize: 13, color: "#64748b" }}>{SLOT_HELP[slot.slot]}</p>

            <div
              style={{
                aspectRatio: "3 / 2", borderRadius: 12, overflow: "hidden", background: "#f1f5f9",
                border: "1px dashed #cbd5e1", display: "flex", alignItems: "center", justifyContent: "center",
              }}
            >
              {slot.imageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={resolveMediaUrl(slot.imageUrl) || slot.imageUrl}
                  alt={slot.label}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              ) : (
                <span style={{ color: "#94a3b8", fontSize: 13 }}>No banner uploaded</span>
              )}
            </div>

            {canEdit && (
              <>
                <input
                  type="text"
                  placeholder="Title (optional, for accessibility)"
                  value={titles[slot.slot] ?? ""}
                  onChange={(e) => setTitles((p) => ({ ...p, [slot.slot]: e.target.value }))}
                  style={{ width: "100%", marginTop: 12, padding: "8px 10px", borderRadius: 8, border: "1px solid #cbd5e1" }}
                />
                <input
                  ref={(el) => {
                    inputs.current[slot.slot] = el;
                  }}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ display: "none" }}
                  onChange={(e) => onPick(slot, e.target.files?.[0])}
                />
                <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    disabled={busy === slot.slot}
                    onClick={() => inputs.current[slot.slot]?.click()}
                    style={{ background: "#16a34a", color: "#fff", border: 0, borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontWeight: 600 }}
                  >
                    {slot.imageUrl ? "Replace image" : "Upload image"}
                  </button>
                  {slot.imageUrl && (
                    <button
                      type="button"
                      disabled={busy === slot.slot}
                      onClick={() => save(slot, null, slot.isActive)}
                      style={{ background: "#0d5d8f", color: "#fff", border: 0, borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontWeight: 600 }}
                    >
                      Save title
                    </button>
                  )}
                  {slot.imageUrl && (
                    <button
                      type="button"
                      disabled={busy === slot.slot}
                      onClick={() => save(slot, null, !slot.isActive)}
                      style={{ background: slot.isActive ? "#f59e0b" : "#64748b", color: "#fff", border: 0, borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontWeight: 600 }}
                    >
                      {slot.isActive ? "Hide" : "Show"}
                    </button>
                  )}
                  {canDelete && slot.imageUrl && (
                    <button
                      type="button"
                      disabled={busy === slot.slot}
                      onClick={() => remove(slot)}
                      style={{ background: "#ef4444", color: "#fff", border: 0, borderRadius: 8, padding: "8px 14px", cursor: "pointer", fontWeight: 600 }}
                    >
                      Delete
                    </button>
                  )}
                </div>
                {slot.imageUrl && !slot.isActive && (
                  <p style={{ margin: "8px 0 0", fontSize: 12, color: "#b45309" }}>Hidden from the home page.</p>
                )}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
