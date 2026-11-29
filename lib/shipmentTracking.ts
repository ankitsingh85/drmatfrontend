/**
 * Turns an order + its courier shipment (Shiprocket) into customer-facing
 * tracking: the current step, a headline ("Arriving by Thu, 3 Dec"), and a
 * merged timeline. Shared by the order list and the order detail tracker.
 */

export interface ShipmentEvent {
  status?: string;
  activity?: string;
  location?: string;
  date?: string;
}

export interface OrderShipment {
  awbCode?: string;
  courierName?: string;
  status?: string;
  trackingUrl?: string;
  etd?: string;
  pickupScheduledDate?: string;
  createdAt?: string;
  deliveredAt?: string;
  lastSyncedAt?: string;
  history?: ShipmentEvent[];
}

export interface TrackableOrder {
  _id: string;
  createdAt: string;
  status?: "Pending" | "Shipped" | "Delivered" | "Cancelled";
  paymentStatus?: string;
  shipment?: OrderShipment | null;
}

export const TRACKING_STEPS = [
  "Ordered",
  "Packed",
  "Shipped",
  "Out for delivery",
  "Delivered",
] as const;

export type TrackingTone = "progress" | "success" | "warning" | "danger" | "muted";

export interface TrackingSummary {
  stepIndex: number; // index into TRACKING_STEPS, -1 when cancelled
  headline: string; // big line, e.g. "Arriving by Thu, 3 Dec"
  subline?: string; // smaller supporting line
  tone: TrackingTone;
  exception?: string; // delivery problem message, if any
  currentLocation?: string;
  expectedDate?: Date;
  deliveredDate?: Date;
}

const upper = (value?: string) => String(value || "").toUpperCase();

/** Parses the date formats Shiprocket uses ("2026-12-02 23:59:59",
 * "Dec 02, 2026", ISO, ...). */
export const parseCourierDate = (value?: string): Date | undefined => {
  if (!value) return undefined;
  const direct = new Date(value);
  if (!Number.isNaN(direct.getTime())) return direct;
  const isoLike = new Date(String(value).replace(" ", "T"));
  return Number.isNaN(isoLike.getTime()) ? undefined : isoLike;
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

const dayDiff = (target: Date, from = new Date()) =>
  Math.round((startOfDay(target).getTime() - startOfDay(from).getTime()) / 86400000);

export const formatDay = (date: Date) =>
  date.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });

export const formatTime = (date: Date) =>
  date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

/** "Today", "Tomorrow", "Yesterday" or "Thu, 3 Dec". */
export const friendlyDay = (date: Date) => {
  const diff = dayDiff(date);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return formatDay(date);
};

const sortedHistory = (shipment?: OrderShipment | null) =>
  [...(shipment?.history || [])].sort(
    (a, b) =>
      (parseCourierDate(b.date)?.getTime() || 0) - (parseCourierDate(a.date)?.getTime() || 0)
  );

/** Which step the parcel is on, from the courier status + order status. */
const resolveStep = (order: TrackableOrder) => {
  const s = upper(order.shipment?.status);
  const latest = upper(sortedHistory(order.shipment)[0]?.status);
  const combined = `${s} | ${latest}`;

  if (order.status === "Delivered" || (/\bDELIVERED\b/.test(combined) && !/UNDELIVERED|RTO/.test(combined))) {
    return 4;
  }
  if (combined.includes("OUT FOR DELIVERY")) return 3;
  if (
    order.status === "Shipped" ||
    ["PICKED UP", "SHIPPED", "IN TRANSIT", "REACHED", "DESTINATION", "DISPATCHED"].some((k) =>
      combined.includes(k)
    )
  ) {
    return 2;
  }
  if (
    order.shipment?.awbCode ||
    ["AWB", "PICKUP", "MANIFEST", "READY TO SHIP", "PACKED"].some((k) => combined.includes(k))
  ) {
    return 1;
  }
  return 0;
};

const resolveException = (order: TrackableOrder): { message: string; tone: TrackingTone } | null => {
  const s = `${upper(order.shipment?.status)} | ${upper(sortedHistory(order.shipment)[0]?.status)}`;
  if (s.includes("RTO")) {
    return { message: "The parcel is being returned to us. Our team will contact you.", tone: "danger" };
  }
  if (s.includes("LOST") || s.includes("DAMAGED") || s.includes("DESTROYED")) {
    return { message: "There's a problem with this shipment. Our team will contact you.", tone: "danger" };
  }
  if (s.includes("UNDELIVERED") || s.includes("FAILED") || s.includes("NDR")) {
    return {
      message: "The courier couldn't deliver today. They'll try again — keep your phone reachable.",
      tone: "warning",
    };
  }
  return null;
};

export const getTrackingSummary = (order: TrackableOrder): TrackingSummary => {
  if (order.status === "Cancelled") {
    return { stepIndex: -1, headline: "Order cancelled", tone: "muted" };
  }

  const shipment = order.shipment;
  const stepIndex = resolveStep(order);
  const history = sortedHistory(shipment);
  const currentLocation = history.find((e) => e.location)?.location;
  const expectedDate = parseCourierDate(shipment?.etd);
  const deliveredDate =
    parseCourierDate(shipment?.deliveredAt) ||
    (stepIndex === 4
      ? parseCourierDate(history.find((e) => /\bDELIVERED\b/i.test(e.status || ""))?.date)
      : undefined);
  const exception = resolveException(order);

  if (stepIndex === 4) {
    return {
      stepIndex,
      headline: !deliveredDate
        ? "Delivered"
        : dayDiff(deliveredDate) === 0
        ? "Delivered today"
        : `Delivered on ${formatDay(deliveredDate)}`,
      subline: deliveredDate ? `at ${formatTime(deliveredDate)}` : undefined,
      tone: "success",
      currentLocation,
      deliveredDate,
    };
  }

  if (exception) {
    return {
      stepIndex,
      headline: exception.tone === "danger" ? "Delivery problem" : "Delivery attempt failed",
      exception: exception.message,
      tone: exception.tone,
      currentLocation,
      expectedDate,
    };
  }

  if (stepIndex === 3) {
    return {
      stepIndex,
      headline: "Out for delivery",
      subline: "Your order will reach you today",
      tone: "progress",
      currentLocation,
      expectedDate,
    };
  }

  const arriving = expectedDate
    ? dayDiff(expectedDate) <= 1 && dayDiff(expectedDate) >= 0
      ? `Arriving ${friendlyDay(expectedDate).toLowerCase()}`
      : `Arriving by ${formatDay(expectedDate)}`
    : undefined;

  if (stepIndex === 2) {
    return {
      stepIndex,
      headline: arriving || "Shipped",
      subline: currentLocation ? `Last seen at ${currentLocation}` : "Your order is on the way",
      tone: "progress",
      currentLocation,
      expectedDate,
    };
  }

  if (stepIndex === 1) {
    const pickup = parseCourierDate(shipment?.pickupScheduledDate);
    return {
      stepIndex,
      headline: arriving || "Packed and ready to ship",
      subline: pickup
        ? `Courier pickup ${friendlyDay(pickup).toLowerCase()}`
        : `Handed over to ${shipment?.courierName || "the courier"} soon`,
      tone: "progress",
      currentLocation,
      expectedDate,
    };
  }

  return {
    stepIndex: 0,
    headline: "Order confirmed",
    subline: "We're getting your order ready",
    tone: "progress",
    expectedDate,
  };
};

export interface TimelineEntry {
  title: string;
  detail?: string;
  location?: string;
  date?: Date;
}

/** Courier scans plus our own milestones (order placed, shipment created,
 * pickup scheduled), newest first. */
export const buildTimeline = (order: TrackableOrder): TimelineEntry[] => {
  const shipment = order.shipment;
  const entries: TimelineEntry[] = sortedHistory(shipment).map((e) => ({
    title: e.status || e.activity || "Update",
    detail: e.activity && e.status && e.activity.toUpperCase() !== e.status.toUpperCase() ? e.activity : undefined,
    location: e.location,
    date: parseCourierDate(e.date),
  }));

  const hasCourierScans = entries.length > 0;
  if (!hasCourierScans && shipment?.awbCode) {
    entries.push({
      title: "Packed and handed to courier",
      detail: `${shipment.courierName || "Courier"} · AWB ${shipment.awbCode}`,
      date: parseCourierDate(shipment.pickupScheduledDate) || parseCourierDate(shipment.createdAt),
    });
  }
  entries.push({ title: "Order placed", detail: "Payment received", date: parseCourierDate(order.createdAt) });

  return entries.sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0));
};

/** Groups timeline entries by calendar day for display. */
export const groupTimelineByDay = (entries: TimelineEntry[]) => {
  const groups: { day: string; entries: TimelineEntry[] }[] = [];
  for (const entry of entries) {
    const day = entry.date ? friendlyDay(entry.date) : "Earlier";
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.entries.push(entry);
    else groups.push({ day, entries: [entry] });
  }
  return groups;
};

/** Short text for order cards, e.g. "Arriving by Thu, 3 Dec". */
export const getShortDeliveryStatus = (order: TrackableOrder) => {
  const summary = getTrackingSummary(order);
  return { text: summary.headline, tone: summary.tone, stepIndex: summary.stepIndex };
};
