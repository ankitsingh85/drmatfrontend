"use client";

import React, { useEffect, useState } from "react";
import axios from "axios";
import Cookies from "js-cookie";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  FiAlertTriangle,
  FiArrowUpRight,
  FiCalendar,
  FiCheckCircle,
  FiChevronRight,
  FiClock,
  FiFileText,
  FiHelpCircle,
  FiMapPin,
  FiPackage,
  FiSearch,
  FiShoppingBag,
  FiStar,
  FiTruck,
  FiVideo,
  FiXCircle,
} from "react-icons/fi";
import { useUser } from "@/context/UserContext";
import { useConfirm } from "@/context/ConfirmContext";
import { useToast } from "@/context/ToastContext";
import styles from "@/styles/userpanel/myOrders.module.css";
import { API_URL } from "@/config/api";
import FullPageLoader from "@/components/common/FullPageLoader";
import {
  OrderShipment,
  getShortDeliveryStatus,
  getTrackingSummary,
} from "@/lib/shipmentTracking";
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
  address: { type: string; address: string };
  createdAt: string;
  paymentStatus?: string;
  status?: "Pending" | "Shipped" | "Delivered" | "Cancelled";
  // Set once the clinic has OTP-verified the patient in person and begun
  // the treatment — same signal the admin Transactions table uses to show
  // "Treatment Started" instead of a generic payment/shipping status.
  treatmentStartedAt?: string;
  shipment?: OrderShipment | null;
}

interface ResolvedUser {
  id: string;
  name?: string;
  email?: string;
}

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

type OrderHistoryMode = "all" | "treatment" | "consultation";
type OrderFilter = "all" | "active" | "done" | "cancelled";

interface OrderHistoryProps {
  mode?: OrderHistoryMode;
}

const UserOrderHistory: React.FC<OrderHistoryProps> = ({ mode = "all" }) => {
  const router = useRouter();
  const { user, loading } = useUser();
  const confirm = useConfirm();
  const toast = useToast();
  const [orders, setOrders] = useState<Order[]>([]);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState<string>("");
  const [resolvedUser, setResolvedUser] = useState<ResolvedUser | null>(null);
  const [cancellingId, setCancellingId] = useState("");
  const [reviewTarget, setReviewTarget] = useState<{ id: string; name: string } | null>(null);
  const { reviewedIds, refreshReviewed } = useReviewedProductIds();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<OrderFilter>("all");

  const token = Cookies.get("token") || "";
  const storedUserId =
    typeof window !== "undefined"
      ? Cookies.get("userId") || localStorage.getItem("userId")
      : null;

  const hasConsultationItems = (order: Order) =>
    Array.isArray(order.products) &&
    order.products.some((item) => item.itemType === "consultation");

  const isConsultationOrder = (order: Order) => {
    const orderType = String(order.orderType || "").toLowerCase();
    return orderType === "consultation" || hasConsultationItems(order);
  };

  const hasTreatmentItems = (order: Order) =>
    Array.isArray(order.products) &&
    order.products.some((item) => item.itemType === "treatment");

  const hasProductItems = (order: Order) =>
    Array.isArray(order.products) &&
    order.products.some((item) => item.itemType !== "treatment" && item.itemType !== "consultation");

  const hasTreatmentName = (order: Order) =>
    Array.isArray(order.products) &&
    order.products.some((item) =>
      String(item.name || "").toLowerCase().includes("treatment")
    );

  // Checked before the treatment heuristic — online consultation checkout
  // also stamps address.type "Other" (no delivery address needed), which
  // the legacy treatment fallback below would otherwise swallow.
  const isTreatmentOrder = (order: Order) => {
    if (isConsultationOrder(order)) return false;
    const orderType = String(order.orderType || "").toLowerCase();
    if (orderType === "treatment" || hasTreatmentItems(order) || hasTreatmentName(order))
      return true;

    const type = String(order.address?.type || "").toLowerCase();
    const addressText = String(order.address?.address || "").toLowerCase().trim();
    return (
      type === "other" ||
      addressText.includes("treatment booking") ||
      addressText.includes("treatment")
    );
  };

  const isProductOrder = (order: Order) => {
    const orderType = String(order.orderType || "").toLowerCase();
    if (isTreatmentOrder(order) || isConsultationOrder(order)) return false;
    return orderType === "product" || hasProductItems(order);
  };

  const getVisibleProducts = (order: Order) => {
    const products = Array.isArray(order.products) ? order.products : [];
    if (mode === "treatment") {
      const treatmentItems = products.filter((item) => item.itemType === "treatment");
      if (treatmentItems.length > 0) return treatmentItems;
    }
    if (mode === "consultation") {
      const consultationItems = products.filter((item) => item.itemType === "consultation");
      if (consultationItems.length > 0) return consultationItems;
    }
    const productItems = products.filter(
      (item) => item.itemType !== "treatment" && item.itemType !== "consultation"
    );
    return productItems.length > 0 ? productItems : products;
  };

  const getOrderTitle = (order: Order) => {
    const visibleItems = getVisibleProducts(order);
    if (mode === "treatment") {
      return visibleItems[0]?.name || "treatment booking";
    }
    if (mode === "consultation") {
      return visibleItems[0]?.name || "online consultation";
    }
    return visibleItems[0]?.name || order.products?.[0]?.name || "order";
  };

  // Lets a shopper jump from an order line item to that product's or
  // treatment's own page, then use the browser back button to return here.
  const getItemDetailHref = (item: OrderProduct) => {
    if (!item.name) return undefined;
    if (item.itemType === "treatment") return `/treatment-plans/${slugify(item.name)}`;
    if (item.itemType === "consultation") return undefined;
    return `/product/${slugify(item.name)}`;
  };

  const formatOrderDate = (value: string) =>
    new Date(value).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const shortOrderId = (id: string) => `#${id.slice(-6).toUpperCase()}`;

  // The "where/what" chip under the order title changes meaning per mode —
  // a delivery address for products, the clinic visited for treatments, and
  // a fixed "online" label for consultations (there's no address to show).
  // Clicking it jumps straight to the clinic's own page (same destination
  // the order-detail/summary page already links to) instead of only being
  // reachable after drilling into the summary first.
  const getOrderLocationChip = (order: Order) => {
    if (mode === "treatment") {
      const treatmentItem = order.products.find(
        (item) => item.itemType === "treatment" && item.clinicName
      );
      if (treatmentItem?.clinicName) {
        return {
          icon: <FiMapPin />,
          text: treatmentItem.clinicAddress
            ? `${treatmentItem.clinicName} — ${treatmentItem.clinicAddress}`
            : treatmentItem.clinicName,
          href: treatmentItem.clinicId ? `/clinics/${treatmentItem.clinicId}?tab=Services` : undefined,
        };
      }
    }
    if (mode === "consultation") {
      return { icon: <FiVideo />, text: "Online video consultation", href: undefined };
    }
    if (order.address?.address) {
      return { icon: <FiMapPin />, text: order.address.address, href: undefined };
    }
    return null;
  };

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
    if (!resolvedUser?.id) {
      setOrders([]);
      return;
    }

    const fetchOrders = async () => {
      try {
        setFetching(true);
        setError("");
        setOrders([]);

        const res = await axios.get(`${API_URL}/orders/my`, {
          params: {
            orderType:
              mode === "treatment" ? "treatment" : mode === "consultation" ? "consultation" : "product",
          },
          headers: {
            "x-user-id": resolvedUser.id,
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
        });

        if (Array.isArray(res.data)) {
          const nextOrders =
            mode === "treatment"
              ? res.data.filter((order: Order) => isTreatmentOrder(order))
              : mode === "consultation"
              ? res.data.filter((order: Order) => isConsultationOrder(order))
              : res.data.filter((order: Order) => isProductOrder(order));
          setOrders(nextOrders);
        } else {
          setOrders([]);
        }
      } catch (err: any) {
        console.error("Failed to fetch orders:", err);
        setError(err.response?.data?.message || "Failed to fetch orders");
      } finally {
        setFetching(false);
      }
    };

    fetchOrders();
  }, [mode, resolvedUser?.id, token]);

  if (loading) {
    return <FullPageLoader />;
  }

  if (!resolvedUser?.id) {
    return (
      <div className={styles.state}>
        <div className={styles.stateIcon}>
          <FiPackage />
        </div>
        <h3>Login required</h3>
        <p>Please log in to view your orders.</p>
      </div>
    );
  }

  if (fetching) {
    return <FullPageLoader />;
  }

  if (error) {
    return (
      <div className={styles.state}>
        <div className={styles.stateIcon}>
          <FiAlertTriangle />
        </div>
        <h3>Couldn&apos;t load your orders</h3>
        <p className={styles.error}>{error}</p>
      </div>
    );
  }

  const handleOrderClick = (order: Order) => {
    // Open by id: several orders can share a product name (and so a slug).
    router.push(`/user/order/${order._id}`);
  };

  const handleOrderKeyDown = (event: React.KeyboardEvent<HTMLDivElement>, order: Order) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleOrderClick(order);
    }
  };

  // Once the courier has the parcel it can't be cancelled from here (the
  // backend refuses too) — the customer is pointed to support instead.
  const canCancelOrder = (order: Order) =>
    order.status !== "Cancelled" &&
    order.status !== "Delivered" &&
    order.status !== "Shipped" &&
    getShortDeliveryStatus(order).stepIndex < 2;

  const handleCancelOrder = async (event: React.MouseEvent, order: Order) => {
    event.stopPropagation();
    if (!resolvedUser?.id) return;

    const ok = await confirm("Cancel this order? This cannot be undone.", {
      title: "Cancel order",
      confirmLabel: "Cancel Order",
      danger: true,
    });
    if (!ok) return;

    try {
      setCancellingId(order._id);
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
      setOrders((prev) =>
        prev.map((o) => (o._id === order._id ? { ...o, status: "Cancelled" } : o))
      );
      toast.success("Order cancelled successfully");
    } catch (err: any) {
      toast.error(err.response?.data?.message || "Failed to cancel order");
    } finally {
      setCancellingId("");
    }
  };

  const isPaidOrder = (order: Order) =>
    ["paid", "success", "completed"].includes(String(order.paymentStatus || "").toLowerCase());

  /** Status headline shown at the top of each card. */
  const getCardStatus = (
    order: Order
  ): { text: string; sub?: string; tone: string; icon: React.ReactNode } => {
    if (order.status === "Cancelled") {
      return { text: "Cancelled", sub: "This order was cancelled", tone: "muted", icon: <FiXCircle /> };
    }
    if (!isPaidOrder(order)) {
      return { text: "Payment pending", tone: "warning", icon: <FiClock /> };
    }
    if (mode === "treatment") {
      const clinic = order.products.find((p) => p.itemType === "treatment" && p.clinicName)?.clinicName;
      return order.treatmentStartedAt
        ? {
            text: "Treatment started",
            sub: `Started on ${formatOrderDate(order.treatmentStartedAt)}`,
            tone: "success",
            icon: <FiCheckCircle />,
          }
        : {
            text: "Booking confirmed",
            sub: clinic ? `Visit ${clinic} to begin your treatment` : "Your clinic will begin your treatment",
            tone: "progress",
            icon: <FiCalendar />,
          };
    }
    if (mode === "consultation") {
      return {
        text: "Consultation booked",
        sub: "Online video consultation",
        tone: "success",
        icon: <FiVideo />,
      };
    }
    const summary = getTrackingSummary(order);
    return {
      text: summary.headline,
      sub: summary.exception || summary.subline,
      tone: summary.tone,
      icon:
        summary.stepIndex >= 4 ? (
          <FiCheckCircle />
        ) : summary.exception ? (
          <FiAlertTriangle />
        ) : summary.stepIndex >= 2 ? (
          <FiTruck />
        ) : (
          <FiPackage />
        ),
    };
  };

  /** Bucket used by the filter pills. */
  const getOrderBucket = (order: Order): "active" | "done" | "cancelled" => {
    if (order.status === "Cancelled") return "cancelled";
    if (mode === "treatment") return order.treatmentStartedAt ? "done" : "active";
    if (mode === "consultation") return "done";
    return order.status === "Delivered" || getShortDeliveryStatus(order).stepIndex >= 4
      ? "done"
      : "active";
  };

  const doneLabel = mode === "treatment" ? "Started" : mode === "consultation" ? "Booked" : "Delivered";
  const activeLabel = mode === "treatment" ? "Upcoming" : "On the way";
  const filterOptions: { key: OrderFilter; label: string }[] =
    mode === "consultation"
      ? [
          { key: "all", label: "All" },
          { key: "done", label: doneLabel },
          { key: "cancelled", label: "Cancelled" },
        ]
      : [
          { key: "all", label: "All" },
          { key: "active", label: activeLabel },
          { key: "done", label: doneLabel },
          { key: "cancelled", label: "Cancelled" },
        ];

  const counts = orders.reduce(
    (acc, order) => {
      acc[getOrderBucket(order)] += 1;
      return acc;
    },
    { active: 0, done: 0, cancelled: 0 }
  );

  const term = search.trim().toLowerCase();
  const visibleOrders = orders
    .filter((order) => filter === "all" || getOrderBucket(order) === filter)
    .filter(
      (order) =>
        !term ||
        order._id.toLowerCase().includes(term) ||
        order.products.some((p) => String(p.name || "").toLowerCase().includes(term))
    )
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const title =
    mode === "treatment" ? "My Treatments" : mode === "consultation" ? "My Consultations" : "My Orders";
  const subtitle =
    mode === "treatment"
      ? "Your treatment bookings, clinic details and progress."
      : mode === "consultation"
      ? "Your online consultation bookings."
      : "Track deliveries, download invoices and manage your purchases.";
  const shopHref =
    mode === "treatment" ? "/treatment-plans" : mode === "consultation" ? "/video-consultation" : "/product-listing";
  const shopLabel =
    mode === "treatment" ? "Browse treatment plans" : mode === "consultation" ? "Book a consultation" : "Shop products";

  const MAX_ITEMS_SHOWN = 3;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        {orders.length > 0 && (
          <div className={styles.stats}>
            <div className={styles.stat}>
              <span>Total</span>
              <strong>{orders.length}</strong>
            </div>
            {mode !== "consultation" && (
              <div className={styles.stat}>
                <span>{activeLabel}</span>
                <strong>{counts.active}</strong>
              </div>
            )}
            <div className={styles.stat}>
              <span>{doneLabel}</span>
              <strong>{counts.done}</strong>
            </div>
          </div>
        )}
      </div>

      {orders.length === 0 ? (
        <div className={styles.state}>
          <div className={styles.stateIcon}>
            {mode === "consultation" ? <FiVideo /> : mode === "treatment" ? <FiCalendar /> : <FiShoppingBag />}
          </div>
          <h3>
            {mode === "treatment"
              ? "No treatment bookings yet"
              : mode === "consultation"
              ? "No consultations yet"
              : "You haven't placed any orders yet"}
          </h3>
          <p>
            {mode === "treatment"
              ? "Once you book a treatment plan, it will appear here."
              : mode === "consultation"
              ? "Once you book an online consultation, it will appear here."
              : "When you buy something, you'll be able to track it here."}
          </p>
          <Link href={shopHref} className={styles.primaryBtn}>
            {shopLabel}
          </Link>
        </div>
      ) : (
        <>
          <div className={styles.toolbar}>
            <div className={styles.searchWrap}>
              <FiSearch />
              <input
                type="search"
                placeholder="Search by product or order ID"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Search orders"
              />
            </div>
            <div className={styles.filters} role="tablist" aria-label="Filter orders">
              {filterOptions.map((option) => (
                <button
                  key={option.key}
                  type="button"
                  role="tab"
                  aria-selected={filter === option.key}
                  className={`${styles.filterBtn} ${filter === option.key ? styles.filterActive : ""}`}
                  onClick={() => setFilter(option.key)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          {visibleOrders.length === 0 ? (
            <div className={styles.state}>
              <div className={styles.stateIcon}>
                <FiSearch />
              </div>
              <h3>No matching orders</h3>
              <p>Try a different search or filter.</p>
            </div>
          ) : (
            <div className={styles.list}>
              {visibleOrders.map((order) => {
                const where = getOrderLocationChip(order);
                const isCancelled = order.status === "Cancelled";
                const isPaid = isPaidOrder(order);
                const status = getCardStatus(order);
                const items = getVisibleProducts(order);
                const extraItems = Math.max(0, items.length - MAX_ITEMS_SHOWN);
                const isProductMode = mode !== "treatment" && mode !== "consultation";

                return (
                  <div
                    key={order._id}
                    className={styles.card}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleOrderClick(order)}
                    onKeyDown={(event) => handleOrderKeyDown(event, order)}
                    aria-label={`Open order ${getOrderTitle(order)}`}
                  >
                    <div className={styles.cardTop}>
                      <div className={styles.meta}>
                        <span>{isProductMode ? "Order placed" : "Booked on"}</span>
                        <strong>{formatOrderDate(order.createdAt)}</strong>
                      </div>
                      <div className={styles.meta}>
                        <span>Total</span>
                        <strong>₹{Number(order.totalAmount || 0).toLocaleString("en-IN")}</strong>
                      </div>
                      <div className={styles.meta}>
                        <span>Order #</span>
                        <strong>{shortOrderId(order._id)}</strong>
                      </div>
                      <span className={styles.metaRight}>
                        View details <FiChevronRight />
                      </span>
                    </div>

                    <div className={styles.cardBody}>
                      <div>
                        <div className={`${styles.status} ${styles[`tone_${status.tone}`]}`}>
                          <span className={styles.statusIcon}>{status.icon}</span>
                          <span className={styles.statusText}>{status.text}</span>
                        </div>
                        {status.sub ? (
                          <p className={`${styles.statusSub} ${styles[`tone_${status.tone}`]}`}>
                            {status.sub}
                          </p>
                        ) : (
                          <div style={{ height: 12 }} />
                        )}

                        <div className={styles.items}>
                          {items.slice(0, MAX_ITEMS_SHOWN).map((p) => (
                            <div key={`${order._id}-${p.id}`} className={styles.item}>
                              {p.image ? (
                                <img src={p.image} alt={p.name} className={styles.thumb} />
                              ) : (
                                <div className={`${styles.thumb} ${styles.thumbFallback}`}>
                                  <FiPackage />
                                </div>
                              )}
                              <div className={styles.itemInfo}>
                                <p className={styles.itemName}>{p.name}</p>
                                <div className={styles.itemMeta}>
                                  Qty {p.quantity} · ₹{(p.price * p.quantity).toLocaleString("en-IN")}
                                </div>
                                <div className={styles.itemLinks}>
                                  {getItemDetailHref(p) && (
                                    <Link
                                      href={getItemDetailHref(p)!}
                                      className={styles.textLink}
                                      onClick={(event) => event.stopPropagation()}
                                    >
                                      {p.itemType === "treatment" ? "View treatment" : "Buy it again"}
                                      <FiArrowUpRight />
                                    </Link>
                                  )}
                                  {isPaid &&
                                    !isCancelled &&
                                    p.itemType !== "treatment" &&
                                    p.itemType !== "consultation" &&
                                    isReviewableProductId(p.id) &&
                                    (order.status !== "Delivered" ? (
                                      <span className={styles.textLink} style={{ color: "#94a3b8", cursor: "default" }} title="You can review this product once the order is delivered">
                                        <FiStar /> Review after delivery
                                      </span>
                                    ) : reviewedIds.has(String(p.id)) ? (
                                      <span className={styles.textLink} style={{ color: "#15803d", cursor: "default" }}>
                                        <FiStar /> Reviewed
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        className={styles.textLink}
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          setReviewTarget({ id: p.id, name: p.name });
                                        }}
                                      >
                                        <FiStar /> Write a review
                                      </button>
                                    ))}
                                </div>
                              </div>
                            </div>
                          ))}
                          {extraItems > 0 && (
                            <span className={styles.moreItems}>
                              + {extraItems} more item{extraItems > 1 ? "s" : ""}
                            </span>
                          )}
                        </div>

                        {where &&
                          (where.href ? (
                            <Link
                              href={where.href}
                              className={styles.where}
                              onClick={(event) => event.stopPropagation()}
                            >
                              {where.icon}
                              <span>{where.text}</span>
                            </Link>
                          ) : (
                            <p className={styles.where}>
                              {where.icon}
                              <span>
                                {isProductMode ? "Delivering to: " : ""}
                                {where.text}
                              </span>
                            </p>
                          ))}
                      </div>

                      <div className={styles.actions}>
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          onClick={(event) => {
                            event.stopPropagation();
                            handleOrderClick(order);
                          }}
                        >
                          {isProductMode && isPaid && !isCancelled ? (
                            <>
                              <FiTruck /> Track package
                            </>
                          ) : (
                            <>
                              <FiFileText /> View details
                            </>
                          )}
                        </button>
                        {isProductMode && canCancelOrder(order) && (
                          <button
                            type="button"
                            className={styles.dangerBtn}
                            onClick={(event) => handleCancelOrder(event, order)}
                            disabled={cancellingId === order._id}
                          >
                            <FiXCircle />
                            {cancellingId === order._id ? "Cancelling..." : "Cancel order"}
                          </button>
                        )}
                        <button
                          type="button"
                          className={styles.secondaryBtn}
                          onClick={(event) => {
                            event.stopPropagation();
                            router.push("/UserDashboard?section=helpcenter");
                          }}
                        >
                          <FiHelpCircle /> Need help?
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {reviewTarget && (
        <ProductReviewModal
          productId={reviewTarget.id}
          productName={reviewTarget.name}
          onClose={() => setReviewTarget(null)}
          onSubmitted={refreshReviewed}
        />
      )}
    </div>
  );
};

export default UserOrderHistory;
