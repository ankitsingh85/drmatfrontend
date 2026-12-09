"use client";

import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import Cookies from "js-cookie";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  FiArrowUpRight,
  FiCalendar,
  FiCheck,
  FiChevronRight,
  FiClock,
  FiCopy,
  FiCreditCard,
  FiDownload,
  FiHelpCircle,
  FiMapPin,
  FiPackage,
  FiPhone,
  FiStar,
  FiVideo,
  FiXCircle,
} from "react-icons/fi";
import { useUser } from "@/context/UserContext";
import styles from "@/styles/userpanel/myOrderDetail.module.css";
import { API_URL } from "@/config/api";
import FullPageLoader from "@/components/common/FullPageLoader";
import { useToast } from "@/context/ToastContext";
import { useConfirm } from "@/context/ConfirmContext";
import { formatInvoiceDate, printInvoice } from "@/lib/invoiceTemplate";
import { OrderShipment, getShortDeliveryStatus } from "@/lib/shipmentTracking";
import ShipmentTracker from "@/components/UserPanel/ShipmentTracker";
import Topbar from "@/components/Layout/Topbar";
import Footer from "@/components/Layout/Footer";
import ProductReviewModal, {
  isReviewableProductId,
  useReviewedProductIds,
} from "@/components/modal/ProductReviewModal";

interface OrderProduct {
  id: string;
  name: string;
  quantity: number;
  price: number;
  image?: string;
  itemType?: "product" | "treatment" | "consultation";
  clinicId?: string;
  clinicName?: string;
  clinicAddress?: string;
}

interface Order {
  _id: string;
  orderType?: "product" | "treatment" | "consultation";
  products: OrderProduct[];
  totalAmount: number;
  address: {
    type: string;
    address: string;
    fullName?: string;
    phone?: string;
  };
  createdAt: string;
  paymentStatus?: string;
  status?: "Pending" | "Shipped" | "Delivered" | "Cancelled";
  paymentMethod?: string;
  paymentMethodDetails?: string;
  couponCode?: string;
  discountAmount?: number;
  treatmentStartedAt?: string;
  shipment?: OrderShipment | null;
}

interface ResolvedUser {
  id: string;
  name?: string;
  email?: string;
}

interface OrderDetailProps {
  orderKey: string;
}

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Checked before looksLikeTreatmentOrder — online consultation checkout
// also stamps address.type "Other" (no delivery address needed for a video
// call), which would otherwise get swallowed into the treatment heuristic
// below. orderType/itemType "consultation" is an explicit, non-heuristic
// signal, so it takes priority — same rule the backend's categorizeOrder
// uses for the admin Transactions report.
const looksLikeConsultationOrder = (order: Order | null) => {
  if (!order) return false;
  const orderType = String(order.orderType || "").toLowerCase();
  const products = Array.isArray(order.products) ? order.products : [];
  const hasConsultationItem = products.some(
    (item) => String(item.itemType || "").toLowerCase() === "consultation"
  );
  return orderType === "consultation" || hasConsultationItem;
};

const looksLikeTreatmentOrder = (order: Order | null) => {
  if (!order || looksLikeConsultationOrder(order)) return false;
  const orderType = String(order.orderType || "").toLowerCase();
  const products = Array.isArray(order.products) ? order.products : [];
  const hasTreatmentItem = products.some(
    (item) => String(item.itemType || "").toLowerCase() === "treatment"
  );
  const hasTreatmentName = products.some((item) =>
    String(item.name || "").toLowerCase().includes("treatment")
  );
  const addressType = String(order.address?.type || "").toLowerCase();
  const addressText = String(order.address?.address || "").toLowerCase();

  return (
    orderType === "treatment" ||
    hasTreatmentItem ||
    hasTreatmentName ||
    addressType === "other" ||
    addressText.includes("treatment booking") ||
    addressText.includes("treatment")
  );
};

const UserOrderDetail: React.FC<OrderDetailProps> = ({ orderKey }) => {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { user, loading } = useUser();
  const [reviewTarget, setReviewTarget] = useState<{ id: string; name: string } | null>(null);
  const { reviewedIds, refreshReviewed } = useReviewedProductIds();
  const [order, setOrder] = useState<Order | null>(null);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");
  const [resolvedUser, setResolvedUser] = useState<ResolvedUser | null>(null);
  const [matchedKind, setMatchedKind] = useState<
    "product" | "treatment" | "consultation" | "unknown"
  >("unknown");

  const token = Cookies.get("token") || "";
  const storedUserId =
    typeof window !== "undefined"
      ? Cookies.get("userId") || localStorage.getItem("userId")
      : null;

  useEffect(() => {
    if (loading) return;

    if (user?._id) {
      setResolvedUser({
        id: user._id,
        name: user.name,
        email: user.email,
      });
      return;
    }

    if (storedUserId) {
      setResolvedUser({
        id: storedUserId,
        name: Cookies.get("username") || undefined,
        email: Cookies.get("email") || undefined,
      });
      return;
    }

    if (!token) {
      setResolvedUser(null);
      return;
    }

    const fetchMe = async () => {
      try {
        const res = await fetch(`${API_URL}/users/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          setResolvedUser(null);
          return;
        }
        const data = await res.json();
        const id = data._id || data.id;
        if (!id) {
          setResolvedUser(null);
          return;
        }
        Cookies.set("userId", id);
        localStorage.setItem("userId", id);
        setResolvedUser({
          id,
          name: data.name,
          email: data.email,
        });
      } catch {
        setResolvedUser(null);
      }
    };

    fetchMe();
  }, [loading, user?._id, user?.name, user?.email, token, storedUserId]);

  useEffect(() => {
    if (!resolvedUser?.id || !orderKey) {
      return;
    }

    const fetchOrder = async () => {
      try {
        setFetching(true);
        setError("");

        const res = await axios.get(`${API_URL}/orders/my`, {
          headers: {
            "x-user-id": resolvedUser.id,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });

        if (!Array.isArray(res.data)) {
          setOrder(null);
          setMatchedKind("unknown");
          return;
        }

        const normalizedKey = slugify(String(orderKey));
        let found: Order | null = null;
        let nextMatchedKind: "product" | "treatment" | "consultation" | "unknown" = "unknown";

        for (const item of [...res.data].sort((a: Order, b: Order) => {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        })) {
          const products = Array.isArray(item.products) ? item.products : [];
          const consultationItem = products.find(
            (product: OrderProduct) => product.itemType === "consultation"
          );
          const treatmentItem = products.find(
            (product: OrderProduct) => product.itemType === "treatment"
          );
          const productItem = products.find(
            (product: OrderProduct) =>
              product.itemType !== "treatment" && product.itemType !== "consultation"
          );
          const itemType = String(item.orderType || "").toLowerCase();
          const consultationSlug = slugify(consultationItem?.name || "online consultation");
          const treatmentSlug = slugify(treatmentItem?.name || "treatment booking");
          const productSlug = slugify(productItem?.name || item.products?.[0]?.name || "order");

          if (String(item._id) === String(orderKey) || String(item._id) === normalizedKey) {
            found = item;
            nextMatchedKind =
              itemType === "consultation" || consultationItem
                ? "consultation"
                : itemType === "treatment" || treatmentItem
                ? "treatment"
                : productItem
                ? "product"
                : "unknown";
            break;
          }

          if (
            consultationItem &&
            (consultationSlug === normalizedKey || consultationSlug === String(orderKey))
          ) {
            found = item;
            nextMatchedKind = "consultation";
            break;
          }

          if (treatmentItem && (treatmentSlug === normalizedKey || treatmentSlug === String(orderKey))) {
            found = item;
            nextMatchedKind = "treatment";
            break;
          }

          if (productItem && (productSlug === normalizedKey || productSlug === String(orderKey))) {
            found = item;
            nextMatchedKind = "product";
            break;
          }
        }
        setMatchedKind(nextMatchedKind);
        setOrder(found || null);
      } catch (err: any) {
        console.error("Failed to fetch order details:", err);
        setError(err.response?.data?.message || "Failed to fetch order details");
      } finally {
        setFetching(false);
      }
    };

    fetchOrder();
  }, [orderKey, resolvedUser?.id, token]);

  const isConsultation = matchedKind === "consultation" || looksLikeConsultationOrder(order);
  const isTreatment = !isConsultation && (matchedKind === "treatment" || looksLikeTreatmentOrder(order));
  const treatmentClinicItem = isTreatment
    ? order?.products.find((item) => item.itemType === "treatment" && item.clinicName)
    : undefined;
  // Clinic details are only ever linked for treatment orders — product
  // orders have no associated clinic to visit.
  const clinicHref = (clinicId?: string) =>
    isTreatment && clinicId ? `/clinics/${clinicId}?tab=Services` : undefined;
  // Lets a shopper jump from an order line item to that product's or
  // treatment's own page, then use the browser back button to return here.
  const itemDetailHref = (item: OrderProduct) => {
    if (!item.name) return undefined;
    if (item.itemType === "treatment") return `/treatment-plans/${slugify(item.name)}`;
    if (item.itemType === "consultation") return undefined;
    return `/product/${slugify(item.name)}`;
  };
  const invoiceRef = order ? `INV-${order._id.slice(-8).toUpperCase()}` : "";
  const [cancelling, setCancelling] = useState(false);
  const [copied, setCopied] = useState(false);

  // Steps for orders that aren't shipped by courier (product orders use
  // the ShipmentTracker instead).
  const steps = isConsultation
    ? ["Booking placed", "Payment confirmed", "Consult with doctor"]
    : ["Booking placed", "Payment confirmed", "Visit clinic", "Treatment started"];

  const isPaid = ["paid", "success", "completed"].includes(
    String(order?.paymentStatus || "").toLowerCase()
  );
  const isCancelled = order?.status === "Cancelled";

  const progressStage = useMemo(() => {
    if (!order) return 0;
    if (isCancelled) return -1;
    if (isTreatment && order.treatmentStartedAt) return 3;
    if (isPaid) return 2;
    return 0;
  }, [order, isCancelled, isPaid, isTreatment]);

  const formatMoney = (value: number) => `₹${Number(value || 0).toLocaleString("en-IN")}`;
  const formatDate = (value: string) =>
    new Date(value).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  const orderTypeLabel = isConsultation
    ? "Online consultation"
    : isTreatment
    ? "Treatment booking"
    : "Product order";

  const backSection = isConsultation ? "consultationorders" : isTreatment ? "treatmentorders" : "orderhistory";
  const backLabel = isConsultation ? "My consultations" : isTreatment ? "My treatments" : "My orders";

  const itemsTotal = order
    ? order.products.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 1), 0)
    : 0;
  const discount = Number(order?.discountAmount || 0);

  const canCancel =
    Boolean(order) &&
    !isTreatment &&
    !isConsultation &&
    !isCancelled &&
    order?.status !== "Delivered" &&
    order?.status !== "Shipped" &&
    getShortDeliveryStatus(order as Order).stepIndex < 2;

  const handleCancel = async () => {
    if (!order || !resolvedUser?.id) return;
    const ok = await confirm("Cancel this order? This cannot be undone.", {
      title: "Cancel order",
      confirmLabel: "Cancel Order",
      danger: true,
    });
    if (!ok) return;
    try {
      setCancelling(true);
      await axios.put(
        `${API_URL}/orders/${order._id}/cancel`,
        {},
        {
          headers: {
            "x-user-id": resolvedUser.id,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        }
      );
      setOrder((prev) => (prev ? { ...prev, status: "Cancelled" } : prev));
      toast.success("Order cancelled successfully");
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to cancel order");
    } finally {
      setCancelling(false);
    }
  };

  const copyOrderId = async () => {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(order._id);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked — the short id is visible anyway.
    }
  };

  const handlePrintInvoice = () => {
    if (!order) return;

    const shippingAddress = order.address?.address || "-";
    const ok = printInvoice({
      invoiceNo: invoiceRef,
      orderNo: order._id.slice(-8),
      invoiceDate: formatInvoiceDate(new Date()),
      orderDate: formatInvoiceDate(order.createdAt),
      docSubtitle: "Customer order invoice",
      orderTypeLabel,
      paymentStatus: order.paymentStatus || "Pending",
      paymentMethod: order.paymentMethodDetails || order.paymentMethod || "Online payment",
      logoUrl: `${window.location.origin}/logo.jpeg`,
      billTo: {
        name: resolvedUser?.name || "Customer",
        email: resolvedUser?.email,
        address: shippingAddress,
      },
      shipTo: isConsultation
        ? { name: resolvedUser?.name || "Customer", address: "Online — no delivery address required" }
        : { name: order.address?.fullName || resolvedUser?.name || "Customer", address: shippingAddress },
      items: order.products.map((item) => ({
        name: item.name,
        meta:
          item.itemType === "treatment" && item.clinicName
            ? `Clinic: ${item.clinicName}${item.clinicAddress ? ` — ${item.clinicAddress}` : ""}`
            : undefined,
        unitPrice: item.price,
        quantity: item.quantity,
        amount: item.price * item.quantity,
      })),
      total: order.totalAmount,
      footerNote:
        "This invoice is generated for your order records. Shipping and billing details are shown above for convenience. Please keep this copy for future reference.",
    });

    if (!ok) {
      toast.error("Unable to open print window. Please allow popups.");
    }
  };

  const renderState = (title: string, text: string, action?: React.ReactNode) => (
    <>
      <Topbar />
      <div className={styles.page}>
        <div className={styles.state}>
          <h3>{title}</h3>
          <p>{text}</p>
          {action}
        </div>
      </div>
    </>
  );

  if (loading || fetching || !orderKey) {
    return <FullPageLoader />;
  }

  if (!resolvedUser?.id) {
    return renderState(
      "Login required",
      "Please log in to view order details.",
      <Link href="/Login" className={styles.primaryBtn}>
        Log in
      </Link>
    );
  }

  if (error) {
    return renderState("Couldn't load this order", error);
  }

  if (!order) {
    return renderState(
      "Order not found",
      "We could not find this order in your account.",
      <Link href={`/UserDashboard?section=${backSection}`} className={styles.primaryBtn}>
        Back to {backLabel.toLowerCase()}
      </Link>
    );
  }

  const deliveryName = order.address?.fullName || resolvedUser?.name;
  const deliveryPhone = order.address?.phone;

  return (
    <>
      <Topbar />
      <div className={styles.page}>
        <div className={styles.container}>
          <nav className={styles.breadcrumb} aria-label="Breadcrumb">
            <Link href="/UserDashboard">My account</Link>
            <FiChevronRight />
            <Link href={`/UserDashboard?section=${backSection}`}>{backLabel}</Link>
            <FiChevronRight />
            <span>#{order._id.slice(-8).toUpperCase()}</span>
          </nav>

          <div className={styles.header}>
            <div>
              <h1>{isConsultation ? "Consultation details" : isTreatment ? "Treatment details" : "Order details"}</h1>
              <div className={styles.headerMeta}>
                <span>
                  {isTreatment || isConsultation ? "Booked on" : "Ordered on"}{" "}
                  <strong>{formatDate(order.createdAt)}</strong>
                </span>
                <span className={styles.dotSep} />
                <span className={styles.orderId}>
                  Order #{order._id.slice(-8).toUpperCase()}
                  <button type="button" className={styles.iconBtn} onClick={copyOrderId} aria-label="Copy order ID">
                    {copied ? <FiCheck /> : <FiCopy />}
                  </button>
                </span>
              </div>
            </div>
            <div className={styles.headerActions}>
              <button type="button" className={styles.secondaryBtn} onClick={handlePrintInvoice}>
                <FiDownload /> Invoice
              </button>
              <button
                type="button"
                className={styles.secondaryBtn}
                onClick={() => router.push("/UserDashboard?section=helpcenter")}
              >
                <FiHelpCircle /> Need help?
              </button>
            </div>
          </div>

          <div className={styles.layout}>
            <div className={styles.main}>
              {/* Status */}
              {!isConsultation && !isTreatment && !isCancelled ? (
                <ShipmentTracker
                  order={order}
                  ownerHeaders={{ "x-user-id": resolvedUser.id }}
                  onOrderStatusChange={(next) =>
                    setOrder((prev) => (prev ? { ...prev, status: next } : prev))
                  }
                />
              ) : (
                <div className={styles.card}>
                  <div
                    className={`${styles.banner} ${
                      styles[
                        isCancelled
                          ? "tone_muted"
                          : progressStage >= steps.length - 1
                          ? "tone_success"
                          : "tone_progress"
                      ]
                    }`}
                  >
                    <div className={styles.bannerIcon}>
                      {isCancelled ? (
                        <FiXCircle />
                      ) : isConsultation ? (
                        <FiVideo />
                      ) : progressStage >= 3 ? (
                        <FiCheck />
                      ) : (
                        <FiCalendar />
                      )}
                    </div>
                    <div>
                      <h2>
                        {isCancelled
                          ? "This order was cancelled"
                          : isConsultation
                          ? "Consultation booked"
                          : progressStage >= 3
                          ? "Treatment started"
                          : "Booking confirmed"}
                      </h2>
                      <p>
                        {isCancelled
                          ? "If you were charged, the refund is processed to your original payment method."
                          : isConsultation
                          ? "Join the video call from your dashboard when the doctor connects."
                          : progressStage >= 3 && order.treatmentStartedAt
                          ? `Started on ${formatDate(order.treatmentStartedAt)}`
                          : treatmentClinicItem?.clinicName
                          ? `Visit ${treatmentClinicItem.clinicName} to begin your treatment.`
                          : "Your clinic will begin your treatment."}
                      </p>
                    </div>
                  </div>
                  {!isCancelled && (
                    <ol
                      className={styles.steps}
                      style={{ ["--count" as string]: steps.length } as React.CSSProperties}
                    >
                      {steps.map((step, index) => {
                        const done = index < progressStage || progressStage >= steps.length - 1;
                        const current = index === progressStage && !done;
                        return (
                          <li
                            key={step}
                            className={`${styles.step} ${done ? styles.stepDone : ""} ${
                              current ? styles.stepCurrent : ""
                            }`}
                          >
                            <span className={styles.stepDot}>{done ? <FiCheck /> : index + 1}</span>
                            <span className={styles.stepLabel}>{step}</span>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              )}

              {/* Items */}
              <div className={styles.card}>
                <div className={styles.cardHead}>
                  <h2>
                    <FiPackage /> {isTreatment ? "Treatment" : isConsultation ? "Consultation" : "Items"}
                  </h2>
                  <span>
                    {order.products.length} item{order.products.length > 1 ? "s" : ""}
                  </span>
                </div>
                <div className={styles.cardBody}>
                  {order.products.map((item) => (
                    <div key={`${order._id}-${item.id}`} className={styles.item}>
                      {item.image ? (
                        <img src={item.image} alt={item.name} className={styles.thumb} />
                      ) : (
                        <div className={`${styles.thumb} ${styles.thumbFallback}`}>
                          <FiPackage />
                        </div>
                      )}
                      <div className={styles.itemInfo}>
                        <p className={styles.itemName}>{item.name}</p>
                        <div className={styles.itemMeta}>
                          Qty {item.quantity} × {formatMoney(item.price)}
                        </div>
                        {item.itemType === "treatment" &&
                          item.clinicName &&
                          (clinicHref(item.clinicId) ? (
                            <Link href={clinicHref(item.clinicId)!} className={styles.clinicChip}>
                              <FiMapPin />
                              <span>
                                {item.clinicName}
                                {item.clinicAddress ? ` — ${item.clinicAddress}` : ""}
                              </span>
                            </Link>
                          ) : (
                            <span className={styles.clinicChip}>
                              <FiMapPin />
                              <span>
                                {item.clinicName}
                                {item.clinicAddress ? ` — ${item.clinicAddress}` : ""}
                              </span>
                            </span>
                          ))}
                        <div className={styles.itemLinks}>
                          {itemDetailHref(item) && (
                            <Link href={itemDetailHref(item)!} className={styles.textLink}>
                              {item.itemType === "treatment" ? "View treatment" : "Buy it again"}
                              <FiArrowUpRight />
                            </Link>
                          )}
                          {isPaid &&
                            !isCancelled &&
                            item.itemType !== "treatment" &&
                            item.itemType !== "consultation" &&
                            isReviewableProductId(item.id) &&
                            (order?.status !== "Delivered" ? (
                              <span className={styles.textLink} style={{ color: "#94a3b8", cursor: "default" }} title="You can review this product once the order is delivered">
                                <FiStar /> Review after delivery
                              </span>
                            ) : reviewedIds.has(String(item.id)) ? (
                              <span className={styles.textLink} style={{ color: "#15803d", cursor: "default" }}>
                                <FiStar /> Reviewed
                              </span>
                            ) : (
                              <button
                                type="button"
                                className={styles.textLink}
                                onClick={() => setReviewTarget({ id: item.id, name: item.name })}
                              >
                                <FiStar /> Write a review
                              </button>
                            ))}
                        </div>
                      </div>
                      <div className={styles.itemPrice}>{formatMoney(item.price * item.quantity)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <aside className={styles.side}>
              {/* Where */}
              <div className={styles.card}>
                <div className={styles.cardHead}>
                  <h2>
                    {isConsultation ? <FiVideo /> : <FiMapPin />}
                    {isConsultation ? "Consultation" : isTreatment ? "Clinic" : "Delivery address"}
                  </h2>
                </div>
                <div className={styles.cardBody}>
                  {isConsultation ? (
                    <>
                      <p className={styles.addressName}>Online video consultation</p>
                      <p className={styles.addressText}>No visit or delivery needed.</p>
                    </>
                  ) : isTreatment ? (
                    <>
                      <p className={styles.addressName}>{treatmentClinicItem?.clinicName || "Clinic"}</p>
                      <p className={styles.addressText}>
                        {treatmentClinicItem?.clinicAddress || order.address?.address}
                      </p>
                      {clinicHref(treatmentClinicItem?.clinicId) && (
                        <Link
                          href={clinicHref(treatmentClinicItem?.clinicId)!}
                          className={styles.textLink}
                          style={{ marginTop: 10 }}
                        >
                          View clinic <FiArrowUpRight />
                        </Link>
                      )}
                    </>
                  ) : (
                    <>
                      {deliveryName && <p className={styles.addressName}>{deliveryName}</p>}
                      <p className={styles.addressText}>{order.address?.address}</p>
                      {deliveryPhone && (
                        <div className={styles.addressPhone}>
                          <FiPhone /> {deliveryPhone}
                        </div>
                      )}
                      {order.address?.type && <span className={styles.tag}>{order.address.type}</span>}
                    </>
                  )}
                </div>
              </div>

              {/* Payment */}
              <div className={styles.card}>
                <div className={styles.cardHead}>
                  <h2>
                    <FiCreditCard /> Payment summary
                  </h2>
                </div>
                <div className={styles.cardBody}>
                  <div className={styles.rows}>
                    <div className={styles.row}>
                      <span>
                        Item total ({order.products.reduce((n, i) => n + Number(i.quantity || 1), 0)})
                      </span>
                      <strong>{formatMoney(itemsTotal)}</strong>
                    </div>
                    {discount > 0 && (
                      <div className={`${styles.row} ${styles.discount}`}>
                        <span>Coupon{order.couponCode ? ` (${order.couponCode})` : ""}</span>
                        <strong>− {formatMoney(discount)}</strong>
                      </div>
                    )}
                    {!isTreatment && !isConsultation && (
                      <div className={styles.row}>
                        <span>Delivery</span>
                        <strong className={styles.free}>Free</strong>
                      </div>
                    )}
                    <div className={`${styles.row} ${styles.totalRow}`}>
                      <span>Total paid</span>
                      <strong>{formatMoney(order.totalAmount)}</strong>
                    </div>
                  </div>
                  <div className={`${styles.payNote} ${isPaid ? "" : styles.payNotePending}`}>
                    {isPaid ? <FiCheck /> : <FiClock />}
                    <span>
                      {isPaid
                        ? `Paid${
                            order.paymentMethodDetails || order.paymentMethod
                              ? ` via ${order.paymentMethodDetails || order.paymentMethod}`
                              : " online"
                          }`
                        : `Payment ${order.paymentStatus || "pending"}`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Help / actions */}
              <div className={styles.card}>
                <div className={styles.cardBody}>
                  <p className={styles.helpText}>
                    {canCancel
                      ? "Changed your mind? You can cancel until the order is shipped."
                      : "Questions about this order? Our support team is happy to help."}
                  </p>
                  <div className={styles.helpActions}>
                    {canCancel && (
                      <button
                        type="button"
                        className={`${styles.dangerBtn} ${styles.fullWidth}`}
                        onClick={handleCancel}
                        disabled={cancelling}
                      >
                        <FiXCircle /> {cancelling ? "Cancelling..." : "Cancel order"}
                      </button>
                    )}
                    <button
                      type="button"
                      className={`${styles.secondaryBtn} ${styles.fullWidth}`}
                      onClick={() => router.push("/UserDashboard?section=helpcenter")}
                    >
                      <FiHelpCircle /> Contact support
                    </button>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        </div>
      </div>
      <Footer />

      {reviewTarget && (
        <ProductReviewModal
          productId={reviewTarget.id}
          productName={reviewTarget.name}
          onClose={() => setReviewTarget(null)}
          onSubmitted={refreshReviewed}
        />
      )}
    </>
  );
};

export default UserOrderDetail;
