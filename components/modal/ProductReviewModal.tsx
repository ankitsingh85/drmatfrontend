"use client";

import React, { useEffect, useRef, useState } from "react";
import Cookies from "js-cookie";
import { FiCamera, FiX } from "react-icons/fi";
import { FaStar } from "react-icons/fa";
import { API_URL } from "@/config/api";
import { useToast } from "@/context/ToastContext";

const MAX_IMAGES = 5;
const MAX_IMAGE_MB = 5;

/** Product ids the logged-in user has already reviewed (so order pages can
 * show "Reviewed" instead of the write-a-review button). */
export function useReviewedProductIds(kind: "product" | "b2b" = "product") {
  const [ids, setIds] = useState<Set<string>>(new Set());

  const refresh = React.useCallback(async () => {
    const token = Cookies.get("token");
    if (!token) return;
    try {
      const url =
        kind === "b2b"
          ? `${API_URL}/reviews/mine/ids`
          : `${API_URL}/products/reviews/mine/ids`;
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      setIds(new Set<string>(Array.isArray(data?.productIds) ? data.productIds : []));
    } catch {
      /* non-critical */
    }
  }, [kind]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  return { reviewedIds: ids, refreshReviewed: refresh };
}

/** Courses / workshops share the order line list but can't be reviewed here. */
export const isReviewableProductId = (id: string) =>
  /^[a-f\d]{24}$/i.test(String(id || ""));

type Props = {
  productId: string;
  productName: string;
  /** "b2b" = B2B product (clinics / B2B users / doctors); default = shop product. */
  kind?: "product" | "b2b";
  onClose: () => void;
  onSubmitted?: () => void;
};

type Picked = { file: File; url: string };

export default function ProductReviewModal({
  productId,
  productName,
  kind = "product",
  onClose,
  onSubmitted,
}: Props) {
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState("");
  const [images, setImages] = useState<Picked[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Free preview URLs when the modal goes away.
  useEffect(() => {
    return () => images.forEach((img) => URL.revokeObjectURL(img.url));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next: Picked[] = [...images];
    for (const file of Array.from(list)) {
      if (next.length >= MAX_IMAGES) {
        toast.error(`You can add up to ${MAX_IMAGES} photos`);
        break;
      }
      if (!file.type.startsWith("image/")) {
        toast.error(`${file.name} is not an image`);
        continue;
      }
      if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
        toast.error(`${file.name} is larger than ${MAX_IMAGE_MB}MB`);
        continue;
      }
      next.push({ file, url: URL.createObjectURL(file) });
    }
    setImages(next);
    if (fileRef.current) fileRef.current.value = "";
  };

  const removeImage = (index: number) => {
    setImages((prev) => {
      URL.revokeObjectURL(prev[index].url);
      return prev.filter((_, i) => i !== index);
    });
  };

  const handleSubmit = async () => {
    if (!rating || !comment.trim()) {
      toast.error("Please provide a rating and a comment");
      return;
    }

    const token = Cookies.get("token") || "";

    try {
      setSubmitting(true);
      const form = new FormData();
      form.append("rating", String(rating));
      form.append("comment", comment.trim());
      images.forEach((img) => form.append("images", img.file));
      if (kind === "b2b") form.append("productId", productId);

      const url =
        kind === "b2b" ? `${API_URL}/reviews` : `${API_URL}/products/${productId}/reviews`;
      const res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to submit review");

      toast.success("Review submitted — thank you!");
      onSubmitted?.();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to submit review");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed", inset: 0, background: "rgba(15, 23, 42, 0.55)", display: "flex",
        alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16,
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "#fff", borderRadius: 20, padding: 24, width: "100%", maxWidth: 460,
          maxHeight: "92vh", overflowY: "auto", boxShadow: "0 24px 60px rgba(15, 23, 42, 0.25)",
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: "#0f172a" }}>Write a Review</h3>
            <p style={{ margin: "4px 0 0", fontSize: 13, color: "#64748b" }}>{productName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              border: "none", background: "#f1f5f9", borderRadius: 999, width: 30, height: 30,
              display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0,
            }}
          >
            <FiX />
          </button>
        </div>

        <div style={{ display: "flex", gap: 6, marginTop: 18 }}>
          {[1, 2, 3, 4, 5].map((value) => (
            <FaStar
              key={value}
              size={28}
              onClick={() => setRating(value)}
              onMouseEnter={() => setHover(value)}
              onMouseLeave={() => setHover(0)}
              style={{ cursor: "pointer", color: value <= (hover || rating) ? "#facc15" : "#e2e8f0" }}
            />
          ))}
        </div>

        <textarea
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          placeholder="Share your experience with this product..."
          rows={4}
          style={{
            width: "100%", boxSizing: "border-box", marginTop: 14, padding: 12, borderRadius: 12,
            border: "1px solid #e2e8f0", fontSize: 14, fontFamily: "inherit", resize: "vertical",
          }}
        />

        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "#334155", marginBottom: 8 }}>
            Add photos <span style={{ color: "#94a3b8", fontWeight: 400 }}>(optional, up to {MAX_IMAGES})</span>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {images.map((img, i) => (
              <div key={img.url} style={{ position: "relative", width: 74, height: 74 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.url}
                  alt=""
                  style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 12, border: "1px solid #e2e8f0" }}
                />
                <button
                  type="button"
                  onClick={() => removeImage(i)}
                  aria-label="Remove photo"
                  style={{
                    position: "absolute", top: -6, right: -6, width: 22, height: 22, borderRadius: "50%",
                    border: 0, background: "#ef4444", color: "#fff", cursor: "pointer",
                    display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0,
                  }}
                >
                  <FiX size={13} />
                </button>
              </div>
            ))}
            {images.length < MAX_IMAGES && (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                style={{
                  width: 74, height: 74, borderRadius: 12, border: "2px dashed #cbd5e1", background: "#f8fafc",
                  color: "#64748b", cursor: "pointer", display: "flex", flexDirection: "column",
                  alignItems: "center", justifyContent: "center", gap: 4, fontSize: 11, fontWeight: 600,
                }}
              >
                <FiCamera size={20} />
                Add
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            multiple
            style={{ display: "none" }}
            onChange={(e) => addFiles(e.target.files)}
          />
        </div>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={submitting}
          style={{
            width: "100%", marginTop: 18, padding: "12px 16px", border: "none", borderRadius: 12,
            background: "linear-gradient(135deg, #0d5d8f 0%, #14b8a6 100%)", color: "#fff", fontWeight: 800,
            fontSize: 15, cursor: submitting ? "not-allowed" : "pointer", opacity: submitting ? 0.7 : 1,
          }}
        >
          {submitting ? "Submitting..." : "Submit Review"}
        </button>
      </div>
    </div>
  );
}
