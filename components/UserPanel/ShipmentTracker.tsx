"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  FiAlertTriangle,
  FiCheck,
  FiCopy,
  FiExternalLink,
  FiMapPin,
  FiPackage,
  FiRefreshCw,
  FiTruck,
} from "react-icons/fi";
import styles from "@/styles/userpanel/shipmentTracker.module.css";
import { API_URL } from "@/config/api";
import {
  OrderShipment,
  TRACKING_STEPS,
  TrackableOrder,
  buildTimeline,
  formatTime,
  getTrackingSummary,
  groupTimelineByDay,
} from "@/lib/shipmentTracking";

interface ShipmentTrackerProps {
  order: TrackableOrder & { address?: { address?: string } };
  /** Identity header for GET /shipping/orders/:id/track. */
  ownerHeaders: Record<string, string>;
  /** Called when tracking reports a newer order status (e.g. Delivered). */
  onOrderStatusChange?: (status: TrackableOrder["status"]) => void;
}

// While the parcel is moving, check for updates this often (the backend
// itself only asks Shiprocket when its copy is older than its own limit).
const AUTO_REFRESH_MS = 5 * 60 * 1000;
const COLLAPSED_EVENTS = 4;

const ShipmentTracker: React.FC<ShipmentTrackerProps> = ({
  order,
  ownerHeaders,
  onOrderStatusChange,
}) => {
  const [shipment, setShipment] = useState<OrderShipment | null>(order.shipment || null);
  const [status, setStatus] = useState(order.status);
  const [refreshing, setRefreshing] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);

  const trackedOrder: TrackableOrder = useMemo(
    () => ({ ...order, status, shipment }),
    [order, status, shipment]
  );
  const summary = useMemo(() => getTrackingSummary(trackedOrder), [trackedOrder]);
  const timeline = useMemo(() => buildTimeline(trackedOrder), [trackedOrder]);
  const groups = useMemo(
    () =>
      groupTimelineByDay(showAll ? timeline : timeline.slice(0, COLLAPSED_EVENTS)),
    [timeline, showAll]
  );

  const headerKey = JSON.stringify(ownerHeaders);
  const refresh = useCallback(
    async (force = false) => {
      try {
        setRefreshing(true);
        const res = await axios.get(
          `${API_URL}/shipping/orders/${order._id}/track${force ? "?refresh=true" : ""}`,
          { headers: ownerHeaders }
        );
        if (res.data?.shipment !== undefined) setShipment(res.data.shipment);
        if (res.data?.orderStatus) {
          setStatus(res.data.orderStatus);
          if (res.data.orderStatus !== order.status) onOrderStatusChange?.(res.data.orderStatus);
        }
      } catch {
        // Keep showing the last known tracking.
      } finally {
        setRefreshing(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [order._id, headerKey]
  );

  // Initial load + periodic refresh while in transit and the tab is visible.
  useEffect(() => {
    if (!order.shipment?.awbCode) return;
    refresh();
    if (summary.stepIndex >= 4 || summary.stepIndex < 0) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order._id, order.shipment?.awbCode]);

  const copyAwb = async () => {
    if (!shipment?.awbCode) return;
    try {
      await navigator.clipboard.writeText(shipment.awbCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked — the number is visible anyway.
    }
  };

  if (summary.stepIndex < 0) return null; // cancelled orders show their own notice

  const lastUpdated = shipment?.lastSyncedAt ? new Date(shipment.lastSyncedAt) : null;

  return (
    <section className={styles.card} aria-label="Delivery tracking">
      {/* Headline */}
      <div className={`${styles.hero} ${styles[`tone_${summary.tone}`]}`}>
        <div className={styles.heroIcon}>
          {summary.stepIndex === 4 ? (
            <FiCheck />
          ) : summary.exception ? (
            <FiAlertTriangle />
          ) : summary.stepIndex >= 2 ? (
            <FiTruck />
          ) : (
            <FiPackage />
          )}
        </div>
        <div className={styles.heroText}>
          <h2>{summary.headline}</h2>
          {summary.subline && <p>{summary.subline}</p>}
          {summary.exception && <p className={styles.exception}>{summary.exception}</p>}
        </div>
        {shipment?.awbCode && (
          <button
            type="button"
            className={styles.refreshBtn}
            onClick={() => refresh(true)}
            disabled={refreshing}
            aria-label="Refresh tracking"
          >
            <FiRefreshCw className={refreshing ? styles.spin : ""} />
            <span>{refreshing ? "Updating" : "Refresh"}</span>
          </button>
        )}
      </div>

      {/* Step bar */}
      <ol className={styles.steps}>
        {TRACKING_STEPS.map((step, index) => {
          const done = index < summary.stepIndex || summary.stepIndex === 4;
          const current = index === summary.stepIndex && summary.stepIndex !== 4;
          return (
            <li
              key={step}
              className={`${styles.step} ${done ? styles.stepDone : ""} ${
                current ? styles.stepCurrent : ""
              } ${current && summary.exception ? styles.stepAlert : ""}`}
            >
              <span className={styles.stepDot}>{done ? <FiCheck /> : index + 1}</span>
              <span className={styles.stepLabel}>{step}</span>
            </li>
          );
        })}
      </ol>

      {/* Key facts */}
      <div className={styles.facts}>
        {summary.currentLocation && summary.stepIndex < 4 && (
          <div className={styles.fact}>
            <FiMapPin />
            <div>
              <span>Current location</span>
              <strong>{summary.currentLocation}</strong>
            </div>
          </div>
        )}
        {shipment?.awbCode ? (
          <div className={styles.fact}>
            <FiTruck />
            <div>
              <span>{shipment.courierName || "Courier"} · Tracking ID</span>
              <strong className={styles.awb}>
                {shipment.awbCode}
                <button type="button" onClick={copyAwb} className={styles.copyBtn} aria-label="Copy tracking ID">
                  {copied ? <FiCheck /> : <FiCopy />}
                </button>
              </strong>
            </div>
          </div>
        ) : (
          <div className={styles.fact}>
            <FiPackage />
            <div>
              <span>Courier</span>
              <strong>Assigned once your order is packed</strong>
            </div>
          </div>
        )}
        {order.address?.address && (
          <div className={styles.fact}>
            <FiMapPin />
            <div>
              <span>Delivering to</span>
              <strong className={styles.address}>{order.address.address}</strong>
            </div>
          </div>
        )}
      </div>

      {/* Timeline */}
      <div className={styles.timeline}>
        <h3>Shipment updates</h3>
        {groups.map((group) => (
          <div key={group.day} className={styles.dayGroup}>
            <div className={styles.dayLabel}>{group.day}</div>
            <ul>
              {group.entries.map((entry, idx) => (
                <li key={`${group.day}-${idx}`} className={styles.event}>
                  <span className={styles.eventDot} />
                  <div>
                    <strong>{entry.title}</strong>
                    {entry.detail && <p>{entry.detail}</p>}
                    <small>
                      {[entry.date ? formatTime(entry.date) : "", entry.location]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {timeline.length > COLLAPSED_EVENTS && (
          <button type="button" className={styles.linkBtn} onClick={() => setShowAll((v) => !v)}>
            {showAll ? "Show fewer updates" : `See all ${timeline.length} updates`}
          </button>
        )}
      </div>

      <div className={styles.footer}>
        {lastUpdated && (
          <span>
            Updated {lastUpdated.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
          </span>
        )}
        {shipment?.trackingUrl && (
          <a href={shipment.trackingUrl} target="_blank" rel="noopener noreferrer" className={styles.linkBtn}>
            Track on courier website <FiExternalLink />
          </a>
        )}
      </div>
    </section>
  );
};

export default ShipmentTracker;
