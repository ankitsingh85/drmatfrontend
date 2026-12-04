"use client";

import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  FiBarChart2,
  FiBookOpen,
  FiBriefcase,
  FiCalendar,
  FiClipboard,
  FiCreditCard,
  FiDownload,
  FiFileText,
  FiGrid,
  FiHeart,
  FiInbox,
  FiPackage,
  FiPercent,
  FiRefreshCw,
  FiSearch,
  FiTrendingUp,
  FiUserPlus,
  FiUsers,
  FiVideo,
} from "react-icons/fi";
import styles from "@/styles/Dashboard/transactions.module.css";
import { API_URL } from "@/config/api";
import { useToast } from "@/context/ToastContext";
import { formatInvoiceDate, printInvoice } from "@/lib/invoiceTemplate";
import { resolveMediaUrl } from "@/lib/media";

type TransactionCategory =
  | "product"
  | "treatment"
  | "b2b"
  | "consultation"
  | "course"
  | "workshop"
  | "clinicSubscription"
  | "hiringFee"
  | "onlinetest";

type TabKey = TransactionCategory | "all";

interface OrderProductLine {
  id: string;
  name: string;
  quantity: number;
  price: number;
  itemType?: string;
}

interface PopulatedUser {
  _id: string;
  name?: string;
  email?: string;
  contactNo?: string;
}

interface PopulatedClinic {
  _id: string;
  clinicName?: string;
  email?: string;
  contactNumber?: string;
}

interface PopulatedB2BUser {
  _id: string;
  name?: string;
  contactPerson?: string;
  email?: string;
  contactNo?: string;
}

interface TransactionOrder {
  _id: string;
  orderType?: string;
  ownerType?: "user" | "clinic" | "b2buser" | "doctor";
  products: OrderProductLine[];
  totalAmount: number;
  couponCode?: string;
  couponId?: string | null;
  couponName?: string | null;
  discountAmount?: number;
  // Amount paid without GST (prices are GST-inclusive), from the backend.
  taxableAmount?: number;
  gstAmount?: number;
  gstRates?: number[];
  gstBreakdown?: { rate: number; taxable: number; gst: number }[];
  paymentMethod?: string;
  paymentMethodDetails?: string;
  paymentStatus?: string;
  status?: string;
  createdAt: string;
  category: TransactionCategory;
  userId?: PopulatedUser | null;
  clinicId?: PopulatedClinic | null;
  b2bUserId?: PopulatedB2BUser | null;
  doctorId?: PopulatedUser | null;
  // Added by the backend for GST reporting.
  section?: string;
  buyerCode?: string | null;
  buyerGstNumber?: string | null;
  itemCategories?: { id: string | null; name: string }[];
  // True when none of the items bought exist in the catalog any more.
  itemsMissing?: boolean;
  // One entry per item bought (from the backend).
  lineItems?: {
    code: string | null;
    name: string;
    quantity: number;
    unitPrice: number;
    mrp: number;
    discount: number;
    hsnCode?: string | null;
    gstRate?: number | null;
  }[];
  itemCount?: number;
  invoiceNumber?: string | null;
  invoiceDate?: string | null;
  // Free Hair/Skin online test (category "onlinetest").
  onlineTestMeta?: {
    reportId?: string;
    testType?: "hair" | "skin";
    startedAt?: string;
    completedAt?: string;
    result?: string;
    mainConcerns?: string[];
    reportUrl?: string;
  };
  mrpTotal?: number;
  mrpDiscount?: number;
  razorpayPaymentId?: string | null;
  paidOnline?: number;
  deliveryStatus?: string;
  delivery?: {
    courier: string | null;
    awbCode: string | null;
    trackingUrl: string | null;
    deliveredAt: string | null;
    lastUpdate: string | null;
    error: string | null;
  } | null;
  deliveryAddress?: string | null;
  deliveryAddressType?: string | null;
  address?: { type?: string; address?: string };
  subscriptionMeta?: {
    planName?: string;
    addons?: { name: string; price: number }[];
    billingCycle?: string;
    startDate?: string;
    endDate?: string;
  };
  // Buying clinic, or the clinic chosen for a treatment.
  clinicName?: string | null;
  hiringMeta?: {
    requestNumber?: string;
    requesterType?: string;
    roleRequired?: string;
    razorpayPaymentId?: string;
    source?: string;
  };
  treatmentStartedAt?: string;
  // Consultation-only — every doctor connection this patient has for the
  // ordered service (re-derived from the chat, since there's no direct
  // order→doctor link) — a patient can have more than one if they connected
  // with different doctors from the same service's pool on separate
  // occasions, so all of them are surfaced rather than picking just one.
  connections?: {
    doctorId?: string | null;
    doctorCode?: string | null;
    doctorName: string | null;
    connectedAt: string | null;
    prescriptionUrl: string | null;
    prescriptionDate: string | null;
  }[];
  // First connection by time, kept for simple consumers.
  connectedDoctor?: string | null;
  connectedAt?: string | null;
  prescriptionUrl?: string | null;
  prescriptionDate?: string | null;
}

type CategoryMeta = {
  label: string;
  icon: React.ReactNode;
  color: string;
  colorDark: string;
  badgeBg: string;
  badgeColor: string;
};

const CATEGORY_META: Record<TabKey, CategoryMeta> = {
  all: {
    label: "All",
    icon: <FiGrid />,
    color: "#2981b7",
    colorDark: "#10678c",
    badgeBg: "#eef2ff",
    badgeColor: "#4338ca",
  },
  product: {
    label: "Product",
    icon: <FiPackage />,
    color: "#2563eb",
    colorDark: "#1d4ed8",
    badgeBg: "#dbeafe",
    badgeColor: "#1d4ed8",
  },
  treatment: {
    label: "Treatment",
    icon: <FiHeart />,
    color: "#db2777",
    colorDark: "#be185d",
    badgeBg: "#fce7f3",
    badgeColor: "#be185d",
  },
  b2b: {
    label: "B2B Product",
    icon: <FiBriefcase />,
    color: "#7c3aed",
    colorDark: "#6d28d9",
    badgeBg: "#ede9fe",
    badgeColor: "#6d28d9",
  },
  course: {
    label: "Courses",
    icon: <FiBookOpen />,
    color: "#ea580c",
    colorDark: "#c2410c",
    badgeBg: "#ffedd5",
    badgeColor: "#c2410c",
  },
  workshop: {
    label: "Workshop",
    icon: <FiUsers />,
    color: "#0d9488",
    colorDark: "#0f766e",
    badgeBg: "#ccfbf1",
    badgeColor: "#0f766e",
  },
  consultation: {
    label: "Online Consultation",
    icon: <FiVideo />,
    color: "#4f46e5",
    colorDark: "#4338ca",
    badgeBg: "#e0e7ff",
    badgeColor: "#4338ca",
  },
  clinicSubscription: {
    label: "Clinic Subscription",
    icon: <FiCreditCard />,
    color: "#0891b2",
    colorDark: "#0e7490",
    badgeBg: "#cffafe",
    badgeColor: "#0e7490",
  },
  hiringFee: {
    label: "Hiring Fee",
    icon: <FiUserPlus />,
    color: "#059669",
    colorDark: "#047857",
    badgeBg: "#d1fae5",
    badgeColor: "#047857",
  },
  onlinetest: {
    label: "Online Test",
    icon: <FiClipboard />,
    color: "#64748b",
    colorDark: "#475569",
    badgeBg: "#e2e8f0",
    badgeColor: "#475569",
  },
};

const TAB_ORDER: TabKey[] = [
  "all",
  "product",
  "treatment",
  "b2b",
  "course",
  "workshop",
  "consultation",
  "clinicSubscription",
  "hiringFee",
  "onlinetest",
];

const formatMoney = (value: number) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

const getBuyerName = (order: TransactionOrder) => {
  if (order.ownerType === "b2buser") {
    return order.b2bUserId?.name || order.b2bUserId?.contactPerson || "B2B account";
  }
  if (order.ownerType === "clinic") {
    return order.clinicId?.clinicName || "Clinic";
  }
  if (order.ownerType === "doctor") return order.doctorId?.name || "Doctor";
  return order.userId?.name || "Customer";
};

const BUYER_TYPE_LABEL: Record<string, string> = {
  user: "User",
  clinic: "Clinic",
  b2buser: "B2B user",
  doctor: "Doctor",
};
const getBuyerType = (order: TransactionOrder) => BUYER_TYPE_LABEL[order.ownerType || "user"] || "User";

const getSection = (order: TransactionOrder) =>
  order.section || CATEGORY_META[order.category]?.label || "";

const getCategoryIds = (order: TransactionOrder) =>
  (order.itemCategories || []).length
    ? (order.itemCategories || []).map((c) => c.id || "—").join(", ")
    : order.itemsMissing
    ? "Item deleted"
    : "";

const getCategoryNames = (order: TransactionOrder) =>
  (order.itemCategories || []).length
    ? (order.itemCategories || []).map((c) => c.name).join(", ")
    : order.itemsMissing
    ? "Item deleted"
    : "";

const getBuyerEmail = (order: TransactionOrder) => {
  if (order.ownerType === "b2buser") return order.b2bUserId?.email || "";
  if (order.ownerType === "clinic") return order.clinicId?.email || "";
  if (order.ownerType === "doctor") return order.doctorId?.email || "";
  return order.userId?.email || "";
};

const getBuyerPhone = (order: TransactionOrder) => {
  if (order.ownerType === "b2buser") return order.b2bUserId?.contactNo || "";
  if (order.ownerType === "clinic") return order.clinicId?.contactNumber || "";
  if (order.ownerType === "doctor") return order.doctorId?.contactNo || "";
  return order.userId?.contactNo || "";
};

const getItemsSummary = (order: TransactionOrder) =>
  (order.products || []).map((p) => `${p.name} x${p.quantity}`).join(", ");

type LineItem = {
  code: string | null;
  name: string;
  quantity: number;
  unitPrice: number;
  mrp: number;
  discount: number;
  hsnCode?: string | null;
  gstRate?: number | null;
};

// One column of the transactions table (and the CSV/PDF exports).
type TxColumn = {
  key: string;
  label: string;
  minWidth?: number;
  // Sections this column means something for.
  tabs: TransactionCategory[];
  tdClass?: string;
  tdStyle?: React.CSSProperties;
  text: (o: TransactionOrder) => string | string[];
  cell: (o: TransactionOrder) => React.ReactNode;
  // Exported in the CSV but not shown as a table column.
  exportOnly?: boolean;
  tableOnly?: boolean;
};

// ---- which sections each group of columns applies to ----
const EVERY: TransactionCategory[] = [
  "product", "treatment", "b2b", "consultation", "course", "workshop",
  "clinicSubscription", "hiringFee", "onlinetest",
];
// Anything paid for (everything except the free online test).
const PAID: TransactionCategory[] = EVERY.filter((c) => c !== "onlinetest");
// Bought from the catalog through the cart — has MRP, categories, coupons.
const CART: TransactionCategory[] = ["product", "b2b", "treatment", "course", "workshop", "consultation"];
// Can be bought in quantities.
const QTY: TransactionCategory[] = ["product", "b2b", "treatment", "course", "workshop"];
// Items that carry an HSN code.
const HSN: TransactionCategory[] = ["product", "b2b", "course", "workshop"];
// Physically delivered.
const SHIPPED: TransactionCategory[] = ["product", "b2b"];
// Has an order / plan status worth showing.
const ORDER_STATUS: TransactionCategory[] = ["product", "b2b", "treatment", "course", "workshop", "clinicSubscription"];

// Falls back to the raw order lines if the backend didn't send lineItems.
const getLineItems = (order: TransactionOrder): LineItem[] =>
  order.lineItems ||
  (order.products || []).map((p) => ({
    code: null as string | null,
    name: p.name,
    quantity: Number(p.quantity) || 1,
    unitPrice: Number(p.price) || 0,
    mrp: Number(p.price) || 0,
    discount: 0,
    hsnCode: null as string | null,
    gstRate: null as number | null,
  }));

const joinLines = (order: TransactionOrder, pick: (l: ReturnType<typeof getLineItems>[number]) => string) =>
  getLineItems(order).map(pick).join("; ");

// Each item on its own fixed-height line so the item columns stay aligned.
const LINE_STYLE: React.CSSProperties = {
  height: 24,
  lineHeight: "24px",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

const DELIVERY_COLORS: Record<string, { bg: string; color: string }> = {
  Delivered: { bg: "#dcfce7", color: "#166534" },
  "Not applicable": { bg: "#f1f5f9", color: "#64748b" },
  "Not shipped yet": { bg: "#fef9c3", color: "#854d0e" },
  "Shipment failed": { bg: "#fee2e2", color: "#991b1b" },
  Cancelled: { bg: "#fee2e2", color: "#991b1b" },
  Canceled: { bg: "#fee2e2", color: "#991b1b" },
};
const deliveryColors = (status?: string) =>
  DELIVERY_COLORS[status || ""] || { bg: "#e0f2fe", color: "#075985" };

const formatShortDate = (value?: string) =>
  value ? new Date(value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "";

const getPlanName = (o: TransactionOrder) =>
  o.category === "clinicSubscription" && o.subscriptionMeta?.planName
    ? `${o.subscriptionMeta.planName}${o.subscriptionMeta.billingCycle ? ` (${o.subscriptionMeta.billingCycle})` : ""}`
    : "";

const getPlanAddons = (o: TransactionOrder) =>
  o.category === "clinicSubscription"
    ? (o.subscriptionMeta?.addons || []).map((a) => `${a.name} (₹${Number(a.price || 0).toLocaleString("en-IN")})`).join(", ")
    : "";

const getPlanValidity = (o: TransactionOrder) =>
  o.category === "clinicSubscription" && o.subscriptionMeta?.startDate
    ? `${formatShortDate(o.subscriptionMeta.startDate)} – ${formatShortDate(o.subscriptionMeta.endDate)}`
    : "";

const getDoctorCodes = (o: TransactionOrder) =>
  (o.connections || []).map((c) => c.doctorCode || "—").join(", ");

const getDoctorNames = (o: TransactionOrder) =>
  (o.connections || []).map((c) => c.doctorName || "—").join(", ");

const formatGstRates = (order: TransactionOrder) =>
  (order.gstRates || []).length ? `${(order.gstRates || []).join(" / ")}%` : "";

const getSubtotal = (order: TransactionOrder) =>
  (order.products || []).reduce((sum, p) => sum + Number(p.price || 0) * Number(p.quantity || 0), 0);

const formatDateTime = (value?: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const buildTransactionInvoice = (order: TransactionOrder) => {
  const meta = CATEGORY_META[order.category];
  const billTo = {
    name: getBuyerName(order),
    email: getBuyerEmail(order) || undefined,
    phone: getBuyerPhone(order) || undefined,
    address: order.address?.address,
  };

  return {
    invoiceNo: order.invoiceNumber || `INV-${order._id.slice(-8).toUpperCase()}`,
    orderNo: order._id.slice(-8).toUpperCase(),
    // Dated when the purchase was made, not when the copy is downloaded.
    invoiceDate: formatInvoiceDate(order.invoiceDate || order.createdAt),
    orderDate: formatInvoiceDate(order.createdAt),
    docSubtitle: `${meta.label} invoice`,
    orderTypeLabel: meta.label,
    paymentStatus: order.paymentStatus || "Pending",
    paymentMethod: order.paymentMethodDetails || "Online payment",
    logoUrl: `${typeof window !== "undefined" ? window.location.origin : ""}/logo.jpeg`,
    billTo,
    shipTo:
      order.category === "clinicSubscription" ||
      order.category === "consultation" ||
      order.category === "hiringFee"
        ? { name: billTo.name, address: "Service — no delivery address required" }
        : billTo,
    items: (order.products || []).map((p) => ({
      name: p.name,
      unitPrice: p.price,
      quantity: p.quantity,
      amount: p.price * p.quantity,
    })),
    total: order.totalAmount,
    footerNote: "This invoice is generated for platform records. Please keep this copy for future reference.",
  };
};

const getPaymentStatusClass = (status?: string) => {
  const s = (status || "pending").toLowerCase();
  if (["success", "paid", "completed"].includes(s)) return styles.statusSuccess;
  if (["failed", "cancelled", "declined"].includes(s)) return styles.statusFailed;
  return styles.statusPending;
};

// A treatment booking's real-world progress is tracked via the clinic's
// OTP-verified "start treatment" flow (treatmentStartedAt), not the
// generic product-shipping status values — so once that's set, it takes
// over as the order status shown here, same as the clinic's own booking
// list and the Treatment Commission report.
const getDisplayOrderStatus = (order: TransactionOrder) => {
  if (order.status === "Cancelled") return "Cancelled";
  if (order.category === "treatment" && order.treatmentStartedAt) return "Treatment Started";
  return order.status || "Pending";
};

const getOrderStatusClass = (status?: string) => {
  const s = (status || "Pending").toLowerCase();
  if (["delivered", "completed", "active", "treatment started"].includes(s)) return styles.statusSuccess;
  if (["cancelled", "expired"].includes(s)) return styles.statusFailed;
  if (["shipped", "paused"].includes(s)) return styles.statusInfo;
  return styles.statusPending;
};

const ListOfTransactions: React.FC = () => {
  const toast = useToast();
  const [orders, setOrders] = useState<TransactionOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<TabKey>("all");
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const fetchTransactions = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      const res = await axios.get(`${API_URL}/orders/admin/transactions`);
      setOrders(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error("Failed to fetch transactions:", err);
      toast.error("Failed to load transactions");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchTransactions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleDownloadInvoice = (order: TransactionOrder) => {
    const ok = printInvoice(buildTransactionInvoice(order));
    if (!ok) {
      toast.error("Unable to open print window. Please allow popups.");
    }
  };

  const categoryCounts = useMemo(() => {
    const counts: Record<TransactionCategory, number> = {
      product: 0,
      treatment: 0,
      b2b: 0,
      consultation: 0,
      course: 0,
      workshop: 0,
      clinicSubscription: 0,
      hiringFee: 0,
      onlinetest: 0,
    };
    orders.forEach((o) => {
      counts[o.category] = (counts[o.category] || 0) + 1;
    });
    return counts;
  }, [orders]);

  const tabOrders = useMemo(() => {
    if (activeTab === "all") return orders;
    return orders.filter((o) => o.category === activeTab);
  }, [orders, activeTab]);

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase();
    const from = fromDate ? new Date(`${fromDate}T00:00:00`) : null;
    const to = toDate ? new Date(`${toDate}T23:59:59.999`) : null;

    return tabOrders.filter((o) => {
      if (term) {
        const matchesSearch =
          o._id.toLowerCase().includes(term) ||
          getBuyerName(o).toLowerCase().includes(term) ||
          getBuyerEmail(o).toLowerCase().includes(term) ||
          getBuyerPhone(o).toLowerCase().includes(term) ||
          getItemsSummary(o).toLowerCase().includes(term);
        if (!matchesSearch) return false;
      }

      const createdAt = new Date(o.createdAt);
      if (from && createdAt < from) return false;
      if (to && createdAt > to) return false;

      return true;
    });
  }, [tabOrders, search, fromDate, toDate]);

  // Free online tests are listed but aren't sales, so they're left out of
  // the revenue, average and success-rate figures.
  const paidOrders = useMemo(
    () => filteredOrders.filter((o) => o.category !== "onlinetest"),
    [filteredOrders]
  );

  const totalAmount = useMemo(
    () => paidOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0),
    [paidOrders]
  );

  const successRate = useMemo(() => {
    if (paidOrders.length === 0) return 0;
    const successCount = paidOrders.filter((o) =>
      ["success", "paid", "completed"].includes((o.paymentStatus || "").toLowerCase())
    ).length;
    return Math.round((successCount / paidOrders.length) * 100);
  }, [paidOrders]);

  const avgValue = paidOrders.length ? totalAmount / paidOrders.length : 0;

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / itemsPerPage));

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, search, fromDate, toDate]);

  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);

  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return filteredOrders.slice(start, start + itemsPerPage);
  }, [filteredOrders, currentPage]);

  const activeMeta = CATEGORY_META[activeTab];

  // ===== Columns: one list drives the table, CSV and PDF =====
  // Each column lists the sections it applies to. A section's tab shows only
  // its own columns; the "All" tab shows every column and leaves a cell blank
  // where that column doesn't apply to the row.
  const columns: TxColumn[] = useMemo(() => {
    const stack = (
      o: TransactionOrder,
      render: (l: LineItem) => React.ReactNode,
      style?: (l: LineItem) => React.CSSProperties
    ) =>
      getLineItems(o).map((l, i) => (
        <div key={i} style={{ ...LINE_STYLE, ...(style ? style(l) : {}) }}>
          {render(l)}
        </div>
      ));
    const lineText = (o: TransactionOrder, pick: (l: LineItem) => string) => getLineItems(o).map(pick);
    const categoryCell = (o: TransactionOrder, pick: (c: { id: string | null; name: string }) => string) =>
      (o.itemCategories || []).length ? (
        (o.itemCategories || []).map((c) => <div key={c.name}>{pick(c)}</div>)
      ) : o.itemsMissing ? (
        <span
          style={{ fontSize: 12, color: "#94a3b8", fontStyle: "italic" }}
          title="This item has been deleted from the catalog, so its category can't be looked up"
        >
          Item deleted
        </span>
      ) : (
        "—"
      );

    return [
      // ---- buyer ----
      {
        key: "buyerCode", label: "Buyer ID", minWidth: 150, tabs: EVERY,
        tdStyle: { fontWeight: 600 },
        text: (o) => o.buyerCode || "",
        cell: (o) => o.buyerCode || "—",
      },
      {
        key: "buyerGst", label: "Buyer GST No.", minWidth: 170, tabs: PAID,
        tdStyle: { fontFamily: "monospace", fontSize: 13 },
        text: (o) => o.buyerGstNumber || "",
        cell: (o) => o.buyerGstNumber || "—",
      },
      {
        key: "email", label: "Email", minWidth: 210, tabs: EVERY, tdClass: styles.contactCell,
        text: (o) => getBuyerEmail(o),
        cell: (o) => getBuyerEmail(o) || "—",
      },
      {
        key: "phone", label: "Phone", minWidth: 130, tabs: EVERY, tdClass: styles.contactCell,
        text: (o) => getBuyerPhone(o),
        cell: (o) => getBuyerPhone(o) || "—",
      },

      // ---- items ----
      {
        key: "itemCode", label: "Item ID", minWidth: 150, tabs: EVERY, tdStyle: { fontWeight: 600 },
        text: (o) => lineText(o, (l) => l.code || ""),
        cell: (o) => stack(o, (l) => l.code || "—"),
      },
      {
        key: "itemName", label: "Item Name", minWidth: 220, tabs: EVERY, tdStyle: { maxWidth: 260 },
        text: (o) => lineText(o, (l) => l.name),
        cell: (o) =>
          getLineItems(o).map((l, i) => (
            <div key={i} style={LINE_STYLE} title={l.name}>
              {l.name}
            </div>
          )),
      },
      {
        key: "count", label: "Count", tabs: QTY, tdStyle: { textAlign: "center" },
        text: (o) => lineText(o, (l) => String(l.quantity)),
        cell: (o) => stack(o, (l) => l.quantity),
      },
      {
        key: "unitPrice", label: "Unit Price", minWidth: 110, tabs: QTY, tdClass: styles.amountCell,
        text: (o) => lineText(o, (l) => String(l.unitPrice)),
        cell: (o) => stack(o, (l) => formatMoney(l.unitPrice)),
      },
      {
        key: "mrp", label: "MRP", minWidth: 110, tabs: CART, tdClass: styles.amountCell,
        text: (o) => lineText(o, (l) => String(l.mrp)),
        cell: (o) => stack(o, (l) => formatMoney(l.mrp), () => ({ color: "#64748b" })),
      },
      {
        key: "mrpDiscount", label: "MRP Discount", minWidth: 120, tabs: CART, tdClass: styles.amountCell,
        text: (o) => lineText(o, (l) => String(l.discount)),
        cell: (o) =>
          stack(
            o,
            (l) => (l.discount ? `- ${formatMoney(l.discount)}` : "—"),
            (l) => ({ color: l.discount ? "#166534" : undefined })
          ),
      },
      {
        key: "hsn", label: "HSN Code", minWidth: 100, tabs: HSN,
        text: (o) => lineText(o, (l) => l.hsnCode || ""),
        cell: (o) => stack(o, (l) => l.hsnCode || "—"),
      },
      {
        key: "gstRate", label: "GST Rate", minWidth: 90, tabs: PAID, tdStyle: { textAlign: "center" },
        text: (o) => lineText(o, (l) => (l.gstRate == null ? "" : `${l.gstRate}%`)),
        cell: (o) => stack(o, (l) => (l.gstRate == null ? "—" : `${l.gstRate}%`)),
      },
      {
        key: "catId", label: "Item Category ID", minWidth: 160, tabs: CART,
        text: (o) => getCategoryIds(o),
        cell: (o) => categoryCell(o, (c) => c.id || "—"),
      },
      {
        key: "catName", label: "Item Category Name", minWidth: 200, tabs: [...CART, "onlinetest"],
        text: (o) => getCategoryNames(o),
        cell: (o) => categoryCell(o, (c) => c.name),
      },

      // ---- amounts ----
      {
        key: "salePrice", label: "Sale Price", minWidth: 110, tabs: CART, tdClass: styles.amountCell,
        text: (o) => String(getSubtotal(o)),
        cell: (o) => formatMoney(getSubtotal(o)),
      },
      {
        key: "couponId", label: "Coupon ID", minWidth: 130, tabs: CART,
        text: (o) => (o.couponCode && o.couponId) || "",
        cell: (o) => (o.couponCode && o.couponId) || "—",
      },
      {
        key: "couponName", label: "Coupon Name", minWidth: 150, tabs: CART,
        text: (o) => (o.couponCode ? o.couponName || "Deleted coupon" : ""),
        cell: (o) =>
          o.couponCode
            ? o.couponName || <span title="This coupon has since been deleted">Deleted coupon</span>
            : "—",
      },
      {
        key: "couponCode", label: "Coupon Code", minWidth: 120, tabs: CART,
        text: (o) => o.couponCode || "",
        cell: (o) => (o.couponCode ? <strong>{o.couponCode}</strong> : "—"),
      },
      {
        key: "couponAmount", label: "Coupon Amount", minWidth: 120, tabs: CART, tdClass: styles.amountCell,
        text: (o) => String(o.discountAmount || 0),
        cell: (o) => (o.discountAmount ? `- ${formatMoney(o.discountAmount)}` : "—"),
      },
      {
        key: "final", label: "Final Amount", minWidth: 110, tabs: PAID, tdClass: styles.amountCell,
        text: (o) => String(o.totalAmount),
        cell: (o) => formatMoney(o.totalAmount),
      },
      {
        key: "taxable", label: "Taxable (before GST)", minWidth: 150, tabs: PAID, tdClass: styles.amountCell,
        text: (o) => String(o.taxableAmount ?? o.totalAmount),
        cell: (o) => formatMoney(o.taxableAmount ?? o.totalAmount),
      },
      {
        key: "totalGst", label: "Total GST", minWidth: 110, tabs: PAID, tdClass: styles.amountCell,
        text: (o) => String(o.gstAmount ?? 0),
        cell: (o) => (
          <>
            {formatMoney(o.gstAmount ?? 0)}
            {o.gstAmount ? (
              <span style={{ display: "block", fontSize: 11, fontWeight: 500, color: "#64748b" }}>
                {formatGstRates(o)}
              </span>
            ) : null}
          </>
        ),
      },

      // ---- payment ----
      {
        key: "paidOnline", label: "Paid Online (Razorpay)", minWidth: 160, tabs: PAID, tdClass: styles.amountCell,
        text: (o) => String(o.paidOnline ?? 0),
        cell: (o) =>
          o.paidOnline ? (
            formatMoney(o.paidOnline)
          ) : (
            <span
              style={{ fontSize: 12, fontWeight: 500, color: "#94a3b8" }}
              title="No Razorpay payment for this transaction (offline or admin-recorded)"
            >
              —
            </span>
          ),
      },
      {
        key: "paymentStatus", label: "Payment Status", minWidth: 130, tabs: PAID,
        text: (o) => o.paymentStatus || "pending",
        cell: (o) => (
          <span className={`${styles.statusPill} ${getPaymentStatusClass(o.paymentStatus)}`}>
            {o.paymentStatus || "pending"}
          </span>
        ),
      },
      {
        key: "razorpayId", label: "Razorpay Payment ID", minWidth: 190, tabs: PAID,
        tdStyle: { fontFamily: "monospace", fontSize: 12.5 },
        text: (o) => o.razorpayPaymentId || "",
        cell: (o) => o.razorpayPaymentId || "—",
      },
      {
        key: "paymentMode", label: "Payment Mode", minWidth: 150, tabs: PAID,
        text: (o) => o.paymentMethodDetails || o.paymentMethod || "",
        cell: (o) => o.paymentMethodDetails || o.paymentMethod || "—",
      },

      // ---- order ----
      {
        key: "orderStatus", label: "Order Status", minWidth: 120, tabs: ORDER_STATUS,
        text: (o) => getDisplayOrderStatus(o),
        cell: (o) => (
          <span className={`${styles.statusPill} ${getOrderStatusClass(getDisplayOrderStatus(o))}`}>
            {getDisplayOrderStatus(o)}
          </span>
        ),
      },
      {
        key: "orderDate", label: "Order Date & Time", minWidth: 170, tabs: PAID,
        text: (o) => new Date(o.createdAt).toLocaleString("en-IN"),
        cell: (o) => formatDateTime(o.createdAt),
      },
      {
        key: "invoiceNo", label: "Invoice Number", minWidth: 140, tabs: PAID, tdStyle: { fontWeight: 600 },
        text: (o) => o.invoiceNumber || "",
        cell: (o) => o.invoiceNumber || "—",
      },
      {
        key: "invoiceDate", label: "Invoice Date", minWidth: 120, tabs: PAID,
        text: (o) => formatShortDate(o.invoiceDate || o.createdAt),
        cell: (o) => formatShortDate(o.invoiceDate || o.createdAt) || "—",
      },

      // ---- delivery (physical products) ----
      {
        key: "deliveryStatus", label: "Delivery Status", minWidth: 170, tabs: SHIPPED,
        text: (o) =>
          [o.deliveryStatus || "", [o.delivery?.courier, o.delivery?.awbCode].filter(Boolean).join(" / ")]
            .filter(Boolean)
            .join(" — "),
        cell: (o) => (
          <>
            <span
              className={styles.statusPill}
              style={{ background: deliveryColors(o.deliveryStatus).bg, color: deliveryColors(o.deliveryStatus).color }}
              title={o.delivery?.error || undefined}
            >
              {o.deliveryStatus || "—"}
            </span>
            {o.delivery?.awbCode && (
              <div style={{ fontSize: 11, color: "#64748b", marginTop: 4 }}>
                {[o.delivery.courier, o.delivery.awbCode].filter(Boolean).join(" · ")}
                {o.delivery.trackingUrl && (
                  <>
                    {" · "}
                    <a href={o.delivery.trackingUrl} target="_blank" rel="noreferrer">
                      Track
                    </a>
                  </>
                )}
              </div>
            )}
          </>
        ),
      },
      {
        key: "deliveryAddress", label: "Delivery Address", minWidth: 260, tabs: SHIPPED,
        tdStyle: { maxWidth: 320, whiteSpace: "normal", lineHeight: 1.4 },
        text: (o) => o.deliveryAddress || "",
        cell: (o) =>
          o.deliveryAddress ? (
            <>
              {o.deliveryAddressType && (
                <span style={{ fontSize: 11, fontWeight: 700, color: "#64748b" }}>
                  {o.deliveryAddressType}
                  <br />
                </span>
              )}
              {o.deliveryAddress}
            </>
          ) : (
            "—"
          ),
      },

      // ---- section-specific ----
      {
        key: "clinicName", label: "Clinic Name", minWidth: 200, tabs: ["treatment"],
        tdStyle: { whiteSpace: "normal" },
        text: (o) => o.clinicName || "",
        cell: (o) => o.clinicName || "—",
      },
      {
        key: "planName", label: "Subscription Plan", minWidth: 200, tabs: ["clinicSubscription"],
        tdStyle: { fontWeight: 600 },
        text: (o) => getPlanName(o),
        cell: (o) => getPlanName(o) || "—",
      },
      {
        key: "planAddons", label: "Plan Add-ons", minWidth: 200, tabs: ["clinicSubscription"],
        tdStyle: { whiteSpace: "normal" },
        text: (o) => getPlanAddons(o) || "None",
        cell: (o) =>
          (o.subscriptionMeta?.addons || []).length
            ? (o.subscriptionMeta?.addons || []).map((a) => (
                <div key={a.name}>
                  {a.name} <span style={{ color: "#64748b", fontSize: 12 }}>{formatMoney(a.price)}</span>
                </div>
              ))
            : "None",
      },
      {
        key: "planValidity", label: "Plan Validity", minWidth: 210, tabs: ["clinicSubscription"],
        text: (o) => getPlanValidity(o),
        cell: (o) =>
          o.subscriptionMeta?.startDate ? (
            <>
              <div>From {formatShortDate(o.subscriptionMeta.startDate)}</div>
              <div>To {formatShortDate(o.subscriptionMeta.endDate)}</div>
            </>
          ) : (
            "—"
          ),
      },
      {
        key: "doctorId", label: "Doctor ID", minWidth: 130, tabs: ["consultation"], tdStyle: { fontWeight: 600 },
        text: (o) => (o.connections || []).map((c) => c.doctorCode || ""),
        cell: (o) =>
          (o.connections || []).length
            ? (o.connections || []).map((c, idx) => <div key={idx}>{c.doctorCode || "—"}</div>)
            : "—",
      },
      {
        key: "doctorName", label: "Doctor Name", minWidth: 180, tabs: ["consultation"],
        text: (o) => (o.connections || []).map((c) => c.doctorName || ""),
        cell: (o) =>
          (o.connections || []).length
            ? (o.connections || []).map((c, idx) => <div key={idx}>{c.doctorName || "—"}</div>)
            : "Not connected yet",
      },
      {
        key: "connectedOn", label: "Connected On", minWidth: 170, tabs: ["consultation"],
        text: (o) =>
          (o.connections || []).map((c) => (c.connectedAt ? new Date(c.connectedAt).toLocaleString("en-IN") : "")),
        cell: (o) =>
          (o.connections || []).length
            ? (o.connections || []).map((c, idx) => <div key={idx}>{formatDateTime(c.connectedAt)}</div>)
            : "—",
      },
      {
        key: "prescription", label: "Prescription", tabs: ["consultation"],
        text: (o) =>
          (o.connections || []).map((c) => (c.prescriptionUrl ? resolveMediaUrl(c.prescriptionUrl) || "" : "")),
        cell: (o) =>
          (o.connections || []).some((c) => c.prescriptionUrl)
            ? (o.connections || []).map((c, idx) =>
                c.prescriptionUrl ? (
                  <div key={idx}>
                    <a
                      href={resolveMediaUrl(c.prescriptionUrl) || "#"}
                      target="_blank"
                      rel="noreferrer"
                      className={styles.invoiceBtn}
                    >
                      <FiDownload /> Rx
                    </a>
                  </div>
                ) : (
                  <div key={idx}>—</div>
                )
              )
            : "—",
      },
      {
        key: "testTaken", label: "Online Test Taken", minWidth: 170, tabs: ["onlinetest"],
        text: (o) =>
          o.onlineTestMeta?.completedAt ? new Date(o.onlineTestMeta.completedAt).toLocaleString("en-IN") : "",
        cell: (o) =>
          o.onlineTestMeta?.completedAt ? (
            <>
              {formatDateTime(o.onlineTestMeta.completedAt)}
              {o.onlineTestMeta.startedAt && (
                <div style={{ fontSize: 11, color: "#64748b" }}>
                  Took{" "}
                  {Math.max(
                    1,
                    Math.round(
                      (new Date(o.onlineTestMeta.completedAt).getTime() -
                        new Date(o.onlineTestMeta.startedAt).getTime()) /
                        60000
                    )
                  )}{" "}
                  min
                </div>
              )}
            </>
          ) : (
            "—"
          ),
      },
      {
        key: "testResult", label: "Test Result", minWidth: 200, tabs: ["onlinetest"],
        tdStyle: { whiteSpace: "normal" },
        text: (o) => o.onlineTestMeta?.result || "",
        cell: (o) => o.onlineTestMeta?.result || "—",
      },
      {
        key: "testReport", label: "Test Report", tabs: ["onlinetest"], tableOnly: false, exportOnly: true,
        text: (o) => (o.onlineTestMeta?.reportUrl ? resolveMediaUrl(o.onlineTestMeta.reportUrl) || "" : ""),
        cell: () => null,
      },
    ];
  }, []);

  const visibleColumns = useMemo(
    () => (activeTab === "all" ? columns : columns.filter((c) => c.tabs.includes(activeTab))),
    [columns, activeTab]
  );
  const appliesTo = (c: TxColumn, o: TransactionOrder) => c.tabs.includes(o.category);
  const cellText = (c: TxColumn, o: TransactionOrder) => {
    if (!appliesTo(c, o)) return [] as string[];
    const value = c.text(o);
    return (Array.isArray(value) ? value : [value]).filter((v) => v !== "");
  };

  const handleDownloadCSV = () => {
    const exportCols = visibleColumns;
    const rows = [
      ["Order ID", "Category / Section", "Buyer", "Buyer Type", ...exportCols.map((c) => c.label)],
      ...filteredOrders.map((o) => [
        o._id,
        getSection(o),
        getBuyerName(o),
        getBuyerType(o),
        ...exportCols.map((c) => cellText(c, o).join("; ")),
      ]),
    ];

    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `transactions-${activeTab}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPDF = () => {
    const printable = window.open("", "_blank");
    if (!printable) {
      toast.error("Unable to open print window. Please allow popups.");
      return;
    }

    const escapeHtml = (value: string) =>
      value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");

    const exportCols = visibleColumns.filter((c) => c.key !== "testReport");
    const rowsHtml = filteredOrders
      .map(
        (o) => `<tr>
          <td>${escapeHtml(`#${o._id.slice(-8).toUpperCase()}`)}</td>
          <td>${escapeHtml(getSection(o))}</td>
          <td>${escapeHtml(getBuyerName(o))}<br/><small>${escapeHtml(getBuyerType(o))}</small></td>
          ${exportCols
            .map((c) => {
              if (!appliesTo(c, o)) return "<td></td>";
              const lines = cellText(c, o);
              return `<td>${lines.length ? lines.map(escapeHtml).join("<br/>") : "—"}</td>`;
            })
            .join("")}
        </tr>`
      )
      .join("");

    printable.document.write(`
      <html>
        <head>
          <title>${escapeHtml(activeMeta.label)} Transactions</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h2 { margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #ccc; padding: 8px; text-align: left; font-size: 12px; }
            th { background: #f4f4f4; }
          </style>
        </head>
        <body>
          <h2>${escapeHtml(activeMeta.label)} Transactions</h2>
          <table>
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Category / Section</th>
                <th>Buyer</th>
                ${exportCols.map((c) => `<th>${escapeHtml(c.label)}</th>`).join("")}
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
    printable.document.close();
    printable.focus();
    printable.print();
  };

  if (loading) {
    return (
      <div className={styles.page}>
        <p className={styles.loading}>Loading transactions...</p>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <p className={styles.headerKicker}>Revenue Overview</p>
          <h2 className={styles.headerTitle}>Transactions</h2>
          <p className={styles.headerSubtitle}>
            Every order across the platform, split by category — search, filter by date, and
            export whatever you need.
          </p>
        </div>
        <button
          type="button"
          className={`${styles.refreshBtn} ${refreshing ? styles.refreshBtnSpinning : ""}`}
          onClick={() => fetchTransactions(true)}
          disabled={refreshing}
        >
          <FiRefreshCw /> Refresh
        </button>
      </div>

      <div className={styles.statGrid}>
        <div className={styles.statCard} style={{ ["--stat-color" as string]: "#2981b7" }}>
          <span className={styles.statIcon} style={{ ["--stat-color" as string]: "#2981b7" }}>
            <FiBarChart2 />
          </span>
          <p className={styles.statLabel}>{activeMeta.label} Transactions</p>
          <p className={styles.statValue}>{filteredOrders.length}</p>
        </div>
        <div className={styles.statCard} style={{ ["--stat-color" as string]: "#16a34a" }}>
          <span className={styles.statIcon} style={{ ["--stat-color" as string]: "#16a34a" }}>
            <FiTrendingUp />
          </span>
          <p className={styles.statLabel}>Total Revenue</p>
          <p className={styles.statValue}>{formatMoney(totalAmount)}</p>
        </div>
        <div className={styles.statCard} style={{ ["--stat-color" as string]: "#ea580c" }}>
          <span className={styles.statIcon} style={{ ["--stat-color" as string]: "#ea580c" }}>
            <FiCalendar />
          </span>
          <p className={styles.statLabel}>Avg. Order Value</p>
          <p className={styles.statValue}>{formatMoney(avgValue)}</p>
        </div>
        <div className={styles.statCard} style={{ ["--stat-color" as string]: "#4f46e5" }}>
          <span className={styles.statIcon} style={{ ["--stat-color" as string]: "#4f46e5" }}>
            <FiPercent />
          </span>
          <p className={styles.statLabel}>Payment Success Rate</p>
          <p className={styles.statValue}>{successRate}%</p>
        </div>
      </div>

      <div className={styles.tabsRow}>
        {TAB_ORDER.map((key) => {
          const meta = CATEGORY_META[key];
          const count =
            key === "all" ? orders.length : categoryCounts[key as TransactionCategory] || 0;

          return (
            <button
              key={key}
              type="button"
              className={`${styles.categoryTab} ${
                activeTab === key ? styles.categoryTabActive : ""
              }`}
              style={
                {
                  ["--tab-color" as string]: meta.color,
                  ["--tab-color-dark" as string]: meta.colorDark,
                } as React.CSSProperties
              }
              onClick={() => setActiveTab(key)}
            >
              <span className={styles.categoryTabIcon}>{meta.icon}</span>
              {meta.label}
              <span className={styles.categoryTabCount}>{count}</span>
            </button>
          );
        })}
      </div>

      {(
        <>
          <div className={styles.toolbarCard}>
            <div className={styles.toolbar}>
              <div className={styles.searchWrap}>
                <FiSearch className={styles.searchIcon} />
                <input
                  className={styles.search}
                  placeholder="Search by order ID, buyer name, email, or item"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
              <label className={styles.dateFilterLabel}>
                From
                <input
                  type="date"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </label>
              <label className={styles.dateFilterLabel}>
                To
                <input
                  type="date"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </label>
              {(fromDate || toDate) && (
                <button
                  type="button"
                  className={styles.clearBtn}
                  onClick={() => {
                    setFromDate("");
                    setToDate("");
                  }}
                >
                  Clear Dates
                </button>
              )}
              <div className={styles.exportGroup}>
                <button
                  type="button"
                  className={`${styles.exportBtn} ${styles.csvBtn}`}
                  onClick={handleDownloadCSV}
                >
                  <FiDownload /> CSV
                </button>
                <button
                  type="button"
                  className={`${styles.exportBtn} ${styles.pdfBtn}`}
                  onClick={handleDownloadPDF}
                >
                  <FiFileText /> PDF
                </button>
              </div>
            </div>
          </div>

          <div className={styles.summaryRow}>
            <span>{filteredOrders.length} transaction(s)</span>
            <strong>Total: {formatMoney(totalAmount)}</strong>
          </div>

          <div className={styles.tableCard}>
            {filteredOrders.length === 0 ? (
              <p className={styles.noData}>
                <FiInbox />
                {activeTab === "all"
                  ? "No transactions found."
                  : `No ${activeMeta.label.toLowerCase()} transactions found.`}
              </p>
            ) : (
              <>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th className={styles.frozenCell} style={{ left: 0, width: 110, minWidth: 110 }}>
                          Order ID
                        </th>
                        <th
                          className={styles.frozenCell}
                          style={{ left: 110, width: 130, minWidth: 130 }}
                        >
                          Category / Section
                        </th>
                        <th
                          className={styles.frozenCell}
                          style={{
                            left: 240,
                            width: 170,
                            minWidth: 170,
                          }}
                        >
                          Buyer
                        </th>
                        {visibleColumns
                          .filter((c) => !c.exportOnly)
                          .map((c) => (
                            <th key={c.key} style={c.minWidth ? { minWidth: c.minWidth } : undefined}>
                              {c.label}
                            </th>
                          ))}
                        <th>
                          {activeTab === "onlinetest" ? "Report" : activeTab === "all" ? "Invoice / Report" : "Invoice"}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedOrders.map((o) => {
                        const meta = CATEGORY_META[o.category];
                        return (
                          <tr key={o._id}>
                            <td
                              className={`${styles.orderIdCell} ${styles.frozenCell}`}
                              style={{ left: 0, width: 110, minWidth: 110 }}
                            >
                              #{o._id.slice(-8).toUpperCase()}
                            </td>
                            <td
                              className={styles.frozenCell}
                              style={{ left: 110, width: 130, minWidth: 130 }}
                            >
                              <span
                                className={styles.categoryBadge}
                                style={
                                  {
                                    ["--badge-bg" as string]: meta.badgeBg,
                                    ["--badge-color" as string]: meta.badgeColor,
                                  } as React.CSSProperties
                                }
                              >
                                {meta.icon} {getSection(o)}
                              </span>
                            </td>
                            <td
                              className={styles.frozenCell}
                              style={{
                                left: 240,
                                width: 170,
                                minWidth: 170,
                              }}
                            >
                              <div className={styles.buyerName}>{getBuyerName(o)}</div>
                              <span style={{ fontSize: 11, fontWeight: 600, color: "#64748b" }}>
                                {getBuyerType(o)}
                              </span>
                            </td>
                            {visibleColumns
                              .filter((c) => !c.exportOnly)
                              .map((c) =>
                                appliesTo(c, o) ? (
                                  <td key={c.key} className={c.tdClass} style={c.tdStyle}>
                                    {c.cell(o)}
                                  </td>
                                ) : (
                                  <td key={c.key} title="Not applicable to this transaction" />
                                )
                              )}
                            <td>
                              {o.category === "onlinetest" ? (
                                o.onlineTestMeta?.reportUrl ? (
                                  <a
                                    href={resolveMediaUrl(o.onlineTestMeta.reportUrl) || "#"}
                                    target="_blank"
                                    rel="noreferrer"
                                    className={styles.invoiceBtn}
                                  >
                                    <FiDownload /> Report
                                  </a>
                                ) : (
                                  "—"
                                )
                              ) : (
                                <button
                                  type="button"
                                  className={styles.invoiceBtn}
                                  onClick={() => handleDownloadInvoice(o)}
                                >
                                  <FiDownload /> Invoice
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className={styles.paginationBar}>
                  <p className={styles.paginationInfo}>
                    Showing {paginatedOrders.length} of {filteredOrders.length}
                  </p>
                  <div className={styles.paginationControls}>
                    <button
                      type="button"
                      className={styles.pageBtn}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage === 1}
                    >
                      Prev
                    </button>
                    <span className={styles.pageIndicator}>
                      Page {currentPage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      className={styles.pageBtn}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage === totalPages}
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default ListOfTransactions;
