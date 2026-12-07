"use client";

import React from "react";
import { FiTruck } from "react-icons/fi";
import { TrackableOrder, getShortDeliveryStatus } from "@/lib/shipmentTracking";

const TONE: Record<string, { bg: string; fg: string }> = {
  progress: { bg: "#dbeafe", fg: "#1d4ed8" },
  success: { bg: "#dcfce7", fg: "#166534" },
  warning: { bg: "#fef3c7", fg: "#92400e" },
  danger: { bg: "#fee2e2", fg: "#b91c1c" },
  muted: { bg: "#f1f5f9", fg: "#475569" },
};

/** Small "where is my parcel" pill for order lists. Renders nothing for
 * orders that have no courier shipment (treatments, cancelled, not yet shipped). */
export default function DeliveryChip({ order }: { order: any }) {
  if (!order?.shipment?.awbCode || order.status === "Cancelled") return null;
  const info = getShortDeliveryStatus(order as TrackableOrder);
  if (info.stepIndex < 0) return null;
  const tone = TONE[info.tone] || TONE.muted;
  return (
    <span
      title="Delivery status"
      style={{
        display: "inline-flex", alignItems: "center", gap: 6, background: tone.bg, color: tone.fg,
        borderRadius: 999, padding: "4px 10px", fontSize: 12, fontWeight: 700, whiteSpace: "nowrap",
      }}
    >
      <FiTruck size={13} /> {info.text}
    </span>
  );
}
