"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Cookies from "js-cookie";
import {
  FiAlertTriangle,
  FiCheckCircle,
  FiExternalLink,
  FiFileText,
  FiPackage,
  FiRefreshCw,
  FiSearch,
  FiTruck,
  FiXCircle,
} from "react-icons/fi";
import styles from "@/styles/Dashboard/shipments.module.css";
import { API_URL } from "@/config/api";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";

interface ShipmentEvent {
  status?: string;
  activity?: string;
  location?: string;
  date?: string;
}

interface Shipment {
  srOrderId?: number;
  shipmentId?: number;
  awbCode?: string;
  courierName?: string;
  status?: string;
  labelUrl?: string;
  invoiceUrl?: string;
  trackingUrl?: string;
  pickupScheduledDate?: string;
  etd?: string;
  weightKg?: number;
  error?: string;
  createdAt?: string;
  deliveredAt?: string;
  lastSyncedAt?: string;
  history?: ShipmentEvent[];
}

interface OrderRow {
  _id: string;
  orderType?: string;
  ownerType?: string;
  products: { id: string; name: string; quantity: number; price: number; itemType?: string }[];
  totalAmount: number;
  paymentStatus?: string;
  status?: string;
  createdAt: string;
  userId?: { name?: string; email?: string } | null;
  clinicId?: { clinicName?: string; email?: string } | null;
  address?: {
    type?: string;
    address?: string;
    fullName?: string;
    phone?: string;
    city?: string;
    state?: string;
    pincode?: string;
  };
  shipment?: Shipment | null;
}

interface ShippingConfig {
  configured: boolean;
  authenticated?: boolean;
  pickupLocation?: string;
  pickupLocationFound?: boolean;
  pickupLocations?: { name: string; pincode: string; city: string }[];
  defaults?: { weightKg: number; lengthCm: number; breadthCm: number; heightCm: number };
  autoCreate?: boolean;
  message?: string;
}

type FilterKey = "all" | "pending" | "inProgress" | "delivered" | "failed" | "cancelled";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "All" },
  { key: "pending", label: "Not shipped yet" },
  { key: "inProgress", label: "In transit" },
  { key: "delivered", label: "Delivered" },
  { key: "failed", label: "Needs attention" },
  { key: "cancelled", label: "Cancelled" },
];

// Mirrors the backend's getShippableItems / eligibility check.
const shippableItems = (order: OrderRow) =>
  (order.products || []).filter((item) => {
    const type = String(item.itemType || "product").toLowerCase();
    const id = String(item.id || "");
    return (
      type !== "treatment" &&
      type !== "consultation" &&
      !id.startsWith("course:") &&
      !id.startsWith("workshop:")
    );
  });

const isShippableOrder = (order: OrderRow) => {
  const type = String(order.orderType || "product").toLowerCase();
  return (
    type !== "treatment" &&
    type !== "consultation" &&
    order.address?.type !== "Other" &&
    shippableItems(order).length > 0 &&
    (!order.paymentStatus || order.paymentStatus === "success")
  );
};

const isShipmentCancelled = (s?: Shipment | null) =>
  String(s?.status || "").toUpperCase().includes("CANCEL");

const shipmentStage = (order: OrderRow): FilterKey => {
  const s = order.shipment;
  if (order.status === "Cancelled" || isShipmentCancelled(s)) return "cancelled";
  if (order.status === "Delivered") return "delivered";
  if (s?.error && !s?.pickupScheduledDate) return "failed";
  if (s?.awbCode) return "inProgress";
  return "pending";
};

const formatMoney = (value: number) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const formatDate = (value?: string) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const buyerName = (order: OrderRow) =>
  order.address?.fullName ||
  order.userId?.name ||
  order.clinicId?.clinicName ||
  (order.ownerType === "b2buser" ? "B2B account" : "Customer");

const authHeaders = (): Record<string, string> => {
  const token = Cookies.get("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const ListOfShipments: React.FC = () => {
  const toast = useToast();
  const confirmDialog = useConfirm();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [config, setConfig] = useState<ShippingConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState("");
  const [expandedId, setExpandedId] = useState("");
  const [createFor, setCreateFor] = useState("");
  const [parcel, setParcel] = useState({ weightKg: "", lengthCm: "", breadthCm: "", heightCm: "" });

  const loadConfig = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/shipping/config`, { headers: authHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setConfig({ configured: false, message: data?.message || "Could not reach Shiprocket" });
        return;
      }
      setConfig(data);
    } catch {
      setConfig({ configured: false, message: "Could not reach the server" });
    }
  }, []);

  const loadOrders = useCallback(async (isRefresh = false) => {
    try {
      isRefresh ? setRefreshing(true) : setLoading(true);
      const res = await fetch(`${API_URL}/orders/all`);
      const data = await res.json();
      setOrders(Array.isArray(data) ? data.filter(isShippableOrder) : []);
    } catch (err) {
      console.error("Failed to load orders:", err);
      toast.error("Failed to load orders");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadConfig();
    loadOrders();
  }, [loadConfig, loadOrders]);

  const replaceOrder = (orderId: string, patch: Partial<OrderRow>) =>
    setOrders((prev) => prev.map((o) => (o._id === orderId ? { ...o, ...patch } : o)));

  const counts = useMemo(() => {
    const c: Record<FilterKey, number> = {
      all: orders.length,
      pending: 0,
      inProgress: 0,
      delivered: 0,
      failed: 0,
      cancelled: 0,
    };
    orders.forEach((o) => {
      c[shipmentStage(o)] += 1;
    });
    return c;
  }, [orders]);

  const visibleOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (filter !== "all" && shipmentStage(o) !== filter) return false;
      if (!term) return true;
      return [
        o._id,
        buyerName(o),
        o.address?.phone,
        o.address?.pincode,
        o.address?.city,
        o.shipment?.awbCode,
        o.shipment?.courierName,
        ...shippableItems(o).map((i) => i.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(term);
    });
  }, [orders, filter, search]);

  const openCreate = (order: OrderRow) => {
    const d = config?.defaults;
    const units = shippableItems(order).reduce((sum, i) => sum + (Number(i.quantity) || 1), 0);
    setParcel({
      weightKg: String(order.shipment?.weightKg || (d ? +(d.weightKg * Math.max(1, units)).toFixed(2) : "")),
      lengthCm: String(d?.lengthCm ?? ""),
      breadthCm: String(d?.breadthCm ?? ""),
      heightCm: String(d?.heightCm ?? ""),
    });
    setCreateFor(order._id);
  };

  const handleCreate = async (order: OrderRow) => {
    try {
      setBusyId(order._id);
      const res = await fetch(`${API_URL}/shipping/orders/${order._id}/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          weightKg: Number(parcel.weightKg) || undefined,
          lengthCm: Number(parcel.lengthCm) || undefined,
          breadthCm: Number(parcel.breadthCm) || undefined,
          heightCm: Number(parcel.heightCm) || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.shipment !== undefined) {
        replaceOrder(order._id, { shipment: data.shipment, status: data.orderStatus });
      }
      if (!res.ok) {
        toast.error(data?.message || "Failed to create shipment");
        return;
      }
      toast.success(
        data?.shipment?.awbCode
          ? `Shipment created — AWB ${data.shipment.awbCode}`
          : "Shipment created"
      );
      setCreateFor("");
    } catch {
      toast.error("Failed to create shipment");
    } finally {
      setBusyId("");
    }
  };

  // Resuming an existing shipment: the backend skips steps already done.
  const handleRetry = async (order: OrderRow) => {
    try {
      setBusyId(order._id);
      const res = await fetch(`${API_URL}/shipping/orders/${order._id}/create`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (data?.shipment !== undefined) {
        replaceOrder(order._id, { shipment: data.shipment, status: data.orderStatus });
      }
      if (!res.ok) toast.error(data?.message || "Retry failed");
      else toast.success("Shipment updated");
    } catch {
      toast.error("Retry failed");
    } finally {
      setBusyId("");
    }
  };

  const handleRefreshTracking = async (order: OrderRow) => {
    try {
      setBusyId(order._id);
      const res = await fetch(`${API_URL}/shipping/orders/${order._id}/track?refresh=true`, {
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.message || "Failed to refresh tracking");
        return;
      }
      replaceOrder(order._id, { shipment: data.shipment, status: data.orderStatus });
      toast.success("Tracking updated");
    } catch {
      toast.error("Failed to refresh tracking");
    } finally {
      setBusyId("");
    }
  };

  const handleLabel = async (order: OrderRow) => {
    if (order.shipment?.labelUrl) {
      window.open(order.shipment.labelUrl, "_blank", "noopener,noreferrer");
      return;
    }
    try {
      setBusyId(order._id);
      const res = await fetch(`${API_URL}/shipping/orders/${order._id}/label`, {
        method: "POST",
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.labelUrl) {
        toast.error(data?.message || "Label not available yet");
        return;
      }
      replaceOrder(order._id, { shipment: { ...order.shipment, labelUrl: data.labelUrl } });
      window.open(data.labelUrl, "_blank", "noopener,noreferrer");
    } catch {
      toast.error("Failed to generate label");
    } finally {
      setBusyId("");
    }
  };

  const handleCancelShipment = async (order: OrderRow) => {
    const ok = await confirmDialog(
      "Cancel this Shiprocket shipment? The order itself stays active and you can create a new shipment later.",
      { danger: true }
    );
    if (!ok) return;
    try {
      setBusyId(order._id);
      const res = await fetch(`${API_URL}/shipping/orders/${order._id}/cancel`, {
        method: "POST",
        headers: authHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data?.message || "Failed to cancel shipment");
        return;
      }
      replaceOrder(order._id, { shipment: data.shipment });
      toast.success("Shipment cancelled");
    } catch {
      toast.error("Failed to cancel shipment");
    } finally {
      setBusyId("");
    }
  };

  const renderConfigBanner = () => {
    if (!config) return null;
    if (!config.configured) {
      return (
        <div className={`${styles.banner} ${styles.bannerError}`}>
          <FiAlertTriangle />
          <span>{config.message || "Shiprocket is not connected."}</span>
        </div>
      );
    }
    if (!config.pickupLocationFound) {
      const names = (config.pickupLocations || []).map((l) => `"${l.name}"`).join(", ");
      return (
        <div className={`${styles.banner} ${styles.bannerWarn}`}>
          <FiAlertTriangle />
          <span>
            Shiprocket is connected, but the pickup address <strong>&quot;{config.pickupLocation}&quot;</strong>{" "}
            doesn&apos;t exist in your Shiprocket account, so shipments can&apos;t be created yet.{" "}
            {names
              ? <>Set <code>SHIPROCKET_PICKUP_LOCATION</code> in the server .env to one of: {names}.</>
              : <>Add a pickup address in Shiprocket (Settings → Pickup Addresses) named &quot;{config.pickupLocation}&quot;.</>}
          </span>
        </div>
      );
    }
    return (
      <div className={`${styles.banner} ${styles.bannerOk}`}>
        <FiCheckCircle />
        <span>
          Connected to Shiprocket · pickup from <strong>{config.pickupLocation}</strong>
          {config.autoCreate ? " · new paid orders are sent to Shiprocket automatically" : ""}
        </span>
      </div>
    );
  };

  const renderShipmentCell = (order: OrderRow) => {
    const s = order.shipment;
    if (!s?.srOrderId && !s?.error) return <span className={styles.muted}>Not created</span>;
    return (
      <div>
        <span
          className={`${styles.pill} ${
            shipmentStage(order) === "delivered"
              ? styles.pillGreen
              : shipmentStage(order) === "cancelled"
              ? styles.pillRed
              : shipmentStage(order) === "failed"
              ? styles.pillAmber
              : styles.pillBlue
          }`}
        >
          {s?.status || (s?.error ? "FAILED" : "NEW")}
        </span>
        {s?.error && <div className={styles.errorText}>{s.error}</div>}
        {s?.etd && shipmentStage(order) === "inProgress" && (
          <div className={styles.subText}>ETA {s.etd}</div>
        )}
      </div>
    );
  };

  if (loading) return <div className={styles.loading}>Loading shipments…</div>;

  return (
    <div className={styles.container}>
      {renderConfigBanner()}

      <div className={styles.toolbar}>
        <div className={styles.searchWrap}>
          <FiSearch />
          <input
            className={styles.search}
            placeholder="Search by order, customer, phone, pincode, AWB…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <button
          type="button"
          className={styles.toolbarBtn}
          onClick={() => {
            loadConfig();
            loadOrders(true);
          }}
          disabled={refreshing}
        >
          <FiRefreshCw className={refreshing ? styles.spin : ""} /> Refresh
        </button>
      </div>

      <div className={styles.filters}>
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            className={`${styles.filterBtn} ${filter === f.key ? styles.filterBtnActive : ""}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label} <span className={styles.filterCount}>{counts[f.key]}</span>
          </button>
        ))}
      </div>

      {visibleOrders.length === 0 ? (
        <div className={styles.empty}>
          <FiPackage /> No orders here.
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Deliver to</th>
                <th>Items</th>
                <th>Amount</th>
                <th>Order status</th>
                <th>Shipment</th>
                <th>Courier / AWB</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((order) => {
                const s = order.shipment;
                const stage = shipmentStage(order);
                const busy = busyId === order._id;
                const orderCancelled = order.status === "Cancelled";
                const canCreate =
                  !orderCancelled &&
                  order.status !== "Delivered" &&
                  (!s?.srOrderId || isShipmentCancelled(s));
                const canRetry = !canCreate && !orderCancelled && Boolean(s?.srOrderId) &&
                  !isShipmentCancelled(s) && (!s?.awbCode || !s?.pickupScheduledDate);
                const canCancel =
                  Boolean(s?.srOrderId) && !isShipmentCancelled(s) && order.status === "Pending";
                const isExpanded = expandedId === order._id;

                return (
                  <React.Fragment key={order._id}>
                    <tr>
                      <td>
                        <div className={styles.mono}>#{order._id.slice(-8).toUpperCase()}</div>
                        <div className={styles.subText}>{formatDate(order.createdAt)}</div>
                      </td>
                      <td>
                        <div className={styles.strong}>{buyerName(order)}</div>
                        <div className={styles.subText}>{order.address?.phone || "—"}</div>
                      </td>
                      <td className={styles.wrapCell}>
                        {order.address?.city || order.address?.pincode ? (
                          <>
                            <div>
                              {[order.address?.city, order.address?.state].filter(Boolean).join(", ")}
                            </div>
                            <div className={styles.subText}>{order.address?.pincode}</div>
                          </>
                        ) : (
                          <div className={styles.subText}>{order.address?.address || "—"}</div>
                        )}
                      </td>
                      <td className={styles.wrapCell}>
                        {shippableItems(order)
                          .map((i) => `${i.name} ×${i.quantity}`)
                          .join(", ")}
                      </td>
                      <td className={styles.strong}>{formatMoney(order.totalAmount)}</td>
                      <td>{order.status || "Pending"}</td>
                      <td>{renderShipmentCell(order)}</td>
                      <td>
                        {s?.awbCode ? (
                          <>
                            <div>{s.courierName || "—"}</div>
                            {s.trackingUrl ? (
                              <a
                                href={s.trackingUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={styles.link}
                              >
                                {s.awbCode} <FiExternalLink />
                              </a>
                            ) : (
                              <div className={styles.mono}>{s.awbCode}</div>
                            )}
                          </>
                        ) : (
                          <span className={styles.muted}>—</span>
                        )}
                      </td>
                      <td>
                        <div className={styles.actions}>
                          {canCreate && (
                            <button
                              type="button"
                              className={styles.primaryBtn}
                              disabled={busy || config?.pickupLocationFound === false}
                              onClick={() =>
                                createFor === order._id ? setCreateFor("") : openCreate(order)
                              }
                            >
                              <FiTruck /> {isShipmentCancelled(s) ? "Re-ship" : "Ship"}
                            </button>
                          )}
                          {canRetry && (
                            <button
                              type="button"
                              className={styles.primaryBtn}
                              disabled={busy}
                              onClick={() => handleRetry(order)}
                            >
                              <FiRefreshCw /> {s?.awbCode ? "Schedule pickup" : "Assign courier"}
                            </button>
                          )}
                          {s?.awbCode && !isShipmentCancelled(s) && (
                            <button
                              type="button"
                              className={styles.ghostBtn}
                              disabled={busy}
                              onClick={() => handleLabel(order)}
                            >
                              <FiFileText /> Label
                            </button>
                          )}
                          {s?.awbCode && (
                            <button
                              type="button"
                              className={styles.ghostBtn}
                              disabled={busy}
                              onClick={() => handleRefreshTracking(order)}
                            >
                              <FiRefreshCw /> Track
                            </button>
                          )}
                          {(s?.history?.length || 0) > 0 && (
                            <button
                              type="button"
                              className={styles.ghostBtn}
                              onClick={() => setExpandedId(isExpanded ? "" : order._id)}
                            >
                              {isExpanded ? "Hide history" : "History"}
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              className={styles.dangerBtn}
                              disabled={busy}
                              onClick={() => handleCancelShipment(order)}
                            >
                              <FiXCircle /> Cancel
                            </button>
                          )}
                          {busy && <span className={styles.subText}>Working…</span>}
                          {!canCreate && !canRetry && !s?.awbCode && stage !== "cancelled" && !busy && (
                            <span className={styles.muted}>—</span>
                          )}
                        </div>
                      </td>
                    </tr>

                    {createFor === order._id && (
                      <tr className={styles.detailRow}>
                        <td colSpan={9}>
                          <div className={styles.createPanel}>
                            <strong>Parcel details</strong>
                            {(["weightKg", "lengthCm", "breadthCm", "heightCm"] as const).map((key) => (
                              <label key={key} className={styles.parcelField}>
                                {key === "weightKg"
                                  ? "Weight (kg)"
                                  : key === "lengthCm"
                                  ? "Length (cm)"
                                  : key === "breadthCm"
                                  ? "Breadth (cm)"
                                  : "Height (cm)"}
                                <input
                                  type="number"
                                  min="0"
                                  step={key === "weightKg" ? "0.01" : "1"}
                                  value={parcel[key]}
                                  onChange={(e) => setParcel((p) => ({ ...p, [key]: e.target.value }))}
                                />
                              </label>
                            ))}
                            <button
                              type="button"
                              className={styles.primaryBtn}
                              disabled={busy}
                              onClick={() => handleCreate(order)}
                            >
                              {busy ? "Creating…" : "Create shipment & assign courier"}
                            </button>
                            <button
                              type="button"
                              className={styles.ghostBtn}
                              onClick={() => setCreateFor("")}
                            >
                              Close
                            </button>
                            <span className={styles.subText}>
                              Shiprocket picks the recommended courier and charges your Shiprocket wallet.
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}

                    {isExpanded && (
                      <tr className={styles.detailRow}>
                        <td colSpan={9}>
                          <ol className={styles.timeline}>
                            {(s?.history || []).map((e, idx) => (
                              <li key={idx}>
                                <strong>{e.status || e.activity}</strong>
                                {e.activity && e.status && <span> — {e.activity}</span>}
                                <div className={styles.subText}>
                                  {[e.location, formatDate(e.date)].filter(Boolean).join(" · ")}
                                </div>
                              </li>
                            ))}
                          </ol>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default ListOfShipments;
