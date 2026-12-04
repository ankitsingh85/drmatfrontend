"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import Image from "next/image";
import Link from "next/link";
import Cookies from "js-cookie";
import styles from "@/styles/user/paymentpage.module.css";
import { CartItem, useCart } from "@/context/CartContext";
import { IOrder, useOrder } from "@/context/OrderContext";
import { API_URL } from "@/config/api";
import Topbar from "@/components/Layout/Topbar";
import {
  FaArrowRight,
  FaCheckCircle,
  FaMapMarkerAlt,
  FaShieldAlt,
} from "react-icons/fa";
import { FiArrowUpRight } from "react-icons/fi";
import { GoLocation } from "react-icons/go";

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Lets a shopper jump from a booking line item to that product's or
// treatment's own page before completing payment, then come back here.
const getItemDetailHref = (item: CartItem) => {
  if (!item.name) return undefined;
  if (String(item.id || "").startsWith("course:")) return undefined;
  if (String(item.id || "").startsWith("workshop:")) return undefined;
  if (item.itemType === "treatment") return `/treatment-plans/${slugify(item.name)}`;
  if (item.itemType === "consultation") return undefined;
  return `/product/${slugify(item.name)}`;
};
import FullPageLoader from "@/components/common/FullPageLoader";

const TREATMENT_CHECKOUT_KEY = "treatmentCheckout";
const CONSULTATION_CHECKOUT_KEY = "consultationCheckout";

const PaymentPage: React.FC = () => {
  const router = useRouter();
  const { type, address, flow } = router.query;

  const { cartItems, clearCart, hydrated: cartHydrated } = useCart();
  const { createOrder } = useOrder();

  const [isHydrated, setIsHydrated] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [bookedOrders, setBookedOrders] = useState<IOrder[]>([]);
  const [loading, setLoading] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [checkoutItems, setCheckoutItems] = useState<CartItem[]>([]);
  const [checkoutLoaded, setCheckoutLoaded] = useState(false);
  const [clinicName, setClinicName] = useState("");
  const [clinicAddress, setClinicAddress] = useState("");
  const [clinicId, setClinicId] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [doctorAddress, setDoctorAddress] = useState("");
  const [doctorId, setDoctorId] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discount: number;
  } | null>(null);
  const [publicCoupons, setPublicCoupons] = useState<
    {
      couponCode: string;
      couponName: string;
      discountType: "percent" | "amount";
      discountValue: number;
      cartValue?: number;
      maxDiscount?: number;
    }[]
  >([]);
  const [paymentSnapshot, setPaymentSnapshot] = useState<{
    items: CartItem[];
    total: number;
    addressType: string;
    addressText: string;
    flowLabel: string;
    clinicName?: string;
    doctorName?: string;
  } | null>(null);

  useEffect(() => {
    setIsHydrated(true);
  }, []);

  const flowMode = Array.isArray(flow) ? flow[0] : flow;
  const isConsultationCheckout = flowMode === "consultation";

  useEffect(() => {
    // router.query (and therefore flowMode/isConsultationCheckout) is empty
    // until the router is ready on a fresh/hard navigation — e.g. right
    // after login does a window.location.replace(...) back to this page.
    // Reading sessionStorage before that resolves picks the wrong key and
    // silently falls back to the real cart. Wait for isReady first.
    if (!router.isReady) return;

    try {
      const key = isConsultationCheckout ? CONSULTATION_CHECKOUT_KEY : TREATMENT_CHECKOUT_KEY;
      const stored = sessionStorage.getItem(key);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) setCheckoutItems(parsed);
      }
    } catch {
      setCheckoutItems([]);
    } finally {
      setCheckoutLoaded(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, isConsultationCheckout]);

  const currentRole = isHydrated ? Cookies.get("role")?.toLowerCase() : null;
  const isClinicCheckout = flowMode === "clinic" || currentRole === "clinic";
  const isDoctorCheckout = flowMode === "doctor" || currentRole === "doctor";
  const isB2BCheckout = flowMode === "b2b" || currentRole === "b2buser";
  const isBusinessCheckout = isClinicCheckout || isDoctorCheckout || isB2BCheckout;
  const activeItems = checkoutItems.length > 0 ? checkoutItems : cartItems;
  const hasProductItems = activeItems.some((item) => item.itemType !== "treatment");
  const hasTreatmentItems = activeItems.some((item) => item.itemType === "treatment");
  const isTreatmentCheckout =
    !isConsultationCheckout &&
    (flowMode === "treatment" ||
      (checkoutLoaded && checkoutItems.length > 0 && cartItems.length === 0) ||
      (activeItems.length > 0 && hasTreatmentItems && !hasProductItems));

  // A cart can mix treatments with products — the review screen shows the
  // per-treatment clinic list whenever any treatment items are present
  // (not just when the whole cart is treatment-only), and still shows the
  // normal delivery-address box too unless it's a *pure* treatment cart.
  const showTreatmentBookingList =
    hasTreatmentItems && !isClinicCheckout && !isDoctorCheckout && !isConsultationCheckout;
  const showAddressBox = !(showTreatmentBookingList && !hasProductItems);

  const needsLogin = isHydrated && !Cookies.get("token");
  const loginNextPath = isClinicCheckout
    ? "/home/PaymentPage?flow=clinic"
    : isDoctorCheckout
    ? "/home/PaymentPage?flow=doctor"
    : isB2BCheckout
    ? "/home/PaymentPage?flow=b2b"
    : isConsultationCheckout
    ? "/home/PaymentPage?flow=consultation"
    : isTreatmentCheckout
    ? "/home/PaymentPage?flow=treatment"
    : "/home/Address";
  const loginHref = isBusinessCheckout
    ? `/businesslogin?next=${encodeURIComponent(loginNextPath)}`
    : `/Login?next=${encodeURIComponent(loginNextPath)}`;

  const treatmentClinicItem = isTreatmentCheckout
    ? activeItems.find((item) => item.itemType === "treatment" && item.clinicName)
    : undefined;

  const subtotal = useMemo(
    () => activeItems.reduce((acc, item) => acc + item.price * item.quantity, 0),
    [activeItems]
  );

  const couponServiceSection = isConsultationCheckout
    ? "Online Consultation"
    : isTreatmentCheckout
    ? "Treatment"
    : isB2BCheckout
    ? "B2B Product"
    : "Product";

  const discountAmount = appliedCoupon?.discount || 0;
  const grandTotal = Math.max(0, subtotal - discountAmount);

  // GST included in the payable amount (prices are GST-inclusive), worked
  // out on the server from each item's own GST %.
  const gstItemsKey = activeItems
    .map((item) => `${item.id}|${item.price}|${item.quantity}|${item.clinicId || ""}`)
    .join(",");
  const [gstSplit, setGstSplit] = useState<{
    taxableAmount: number;
    gstAmount: number;
    gstBreakdown: { rate: number; taxable: number; gst: number }[];
  } | null>(null);
  useEffect(() => {
    if (activeItems.length === 0) {
      setGstSplit(null);
      return;
    }
    const controller = new AbortController();
    fetch(`${API_URL}/orders/gst-preview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        totalAmount: grandTotal,
        products: activeItems.map((item) => ({
          id: item.id,
          price: item.price,
          quantity: item.quantity,
          itemType: item.itemType,
          clinicId: item.clinicId,
        })),
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => setGstSplit(data && typeof data.taxableAmount === "number" ? data : null))
      .catch(() => {});
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gstItemsKey, grandTotal]);
  // Optional GSTIN for a GST invoice — remembered on this device.
  const GST_STORAGE_KEY = "checkoutGstNumber";
  const [gstNumber, setGstNumber] = useState("");
  const [gstNumberError, setGstNumberError] = useState("");
  useEffect(() => {
    try {
      setGstNumber(localStorage.getItem(GST_STORAGE_KEY) || "");
    } catch {}
  }, []);
  const gstOnFileNote =
    currentRole === "clinic" || currentRole === "b2buser"
      ? "Leave blank to use the GST number on your account."
      : "Add it if you need a GST invoice.";

  const formatInr = (n: number) =>
    Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

  // The applied coupon stops making sense once the cart or checkout type
  // it was validated against changes (e.g. the user goes back and edits
  // the cart) — clear it rather than silently keep charging a stale
  // discount.
  useEffect(() => {
    setAppliedCoupon(null);
    setCouponError("");
  }, [subtotal, couponServiceSection]);

  // Coupons the admin has flagged "isPublic" are advertised directly in the
  // cart for this checkout's service section (or site-wide "All" coupons)
  // instead of only working for someone who already knows the code.
  useEffect(() => {
    if (!couponServiceSection) return;
    let cancelled = false;

    const fetchPublicCoupons = async () => {
      try {
        const res = await fetch(
          `${API_URL}/coupons/public?serviceSection=${encodeURIComponent(couponServiceSection)}`
        );
        const data = await res.json().catch(() => []);
        if (!cancelled) setPublicCoupons(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error("Failed to fetch public coupons:", err);
        if (!cancelled) setPublicCoupons([]);
      }
    };

    fetchPublicCoupons();
    return () => {
      cancelled = true;
    };
  }, [couponServiceSection]);

  const handleApplyCoupon = async (codeOverride?: string) => {
    const code = (codeOverride ?? couponInput).trim();
    if (!code) {
      setCouponError("Enter a coupon code");
      return;
    }

    setCouponLoading(true);
    setCouponError("");
    try {
      const res = await fetch(`${API_URL}/coupons/apply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          couponCode: code,
          serviceSection: couponServiceSection,
          cartValue: subtotal,
          userId: Cookies.get("userId") || localStorage.getItem("userId") || undefined,
          itemIds: activeItems.map((item) => item.id),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setCouponError(data.message || "Unable to apply this coupon");
        setAppliedCoupon(null);
        return;
      }
      setAppliedCoupon({ code: data.couponCode, discount: data.discount });
    } catch (err) {
      console.error("Failed to apply coupon:", err);
      setCouponError("Something went wrong while applying the coupon");
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponError("");
  };

  // Check each advertised coupon against the current cart total so only the
  // usable ones are clickable. Usable coupons come first, highest saving
  // first; locked ones follow, closest to unlocking first. The server still
  // does the full check (per-customer limit, new-user, category) on Apply.
  const couponOptions = useMemo(() => {
    const options = publicCoupons.map((coupon) => {
      const minCart = coupon.cartValue || 0;
      const shortBy = Math.max(0, minCart - subtotal);
      let estimatedSaving =
        coupon.discountType === "percent"
          ? (subtotal * coupon.discountValue) / 100
          : coupon.discountValue;
      if (coupon.maxDiscount) estimatedSaving = Math.min(estimatedSaving, coupon.maxDiscount);
      estimatedSaving = Math.round(Math.min(estimatedSaving, subtotal) * 100) / 100;
      return { coupon, usable: shortBy === 0, shortBy, estimatedSaving };
    });
    return options.sort((a, b) => {
      if (a.usable !== b.usable) return a.usable ? -1 : 1;
      return a.usable ? b.estimatedSaving - a.estimatedSaving : a.shortBy - b.shortBy;
    });
  }, [publicCoupons, subtotal]);

  const handleApplyPublicCoupon = (code: string) => {
    setCouponInput(code);
    handleApplyCoupon(code);
  };

  const deliveryType = Array.isArray(type) ? type[0] : type;
  const deliveryAddress = Array.isArray(address) ? address[0] : address;

  const orderAddressType = isClinicCheckout
    ? "Clinic"
    : isDoctorCheckout
    ? "Doctor"
    : isTreatmentCheckout || isConsultationCheckout
    ? "Other"
    : deliveryType;
  const orderAddressText = isConsultationCheckout
    ? "Online consultation booking - no delivery address required"
    : isTreatmentCheckout
    ? treatmentClinicItem
      ? `Treatment booking at ${treatmentClinicItem.clinicName}${
          treatmentClinicItem.clinicAddress ? `, ${treatmentClinicItem.clinicAddress}` : ""
        }`
      : "Treatment booking - no delivery address required"
    : isClinicCheckout
    ? clinicAddress || deliveryAddress
    : isDoctorCheckout
    ? doctorAddress || deliveryAddress
    : deliveryAddress;

  const displayAddressType = isClinicCheckout
    ? "Clinic"
    : isDoctorCheckout
    ? "Doctor"
    : isConsultationCheckout
    ? "Consultation booking"
    : isTreatmentCheckout
    ? treatmentClinicItem
      ? "Visiting clinic"
      : "Treatment booking"
    : deliveryType;
  const displayAddressText = isConsultationCheckout
    ? "No delivery address required"
    : isTreatmentCheckout
    ? treatmentClinicItem
      ? `${treatmentClinicItem.clinicName}${
          treatmentClinicItem.clinicAddress ? ` — ${treatmentClinicItem.clinicAddress}` : ""
        }`
      : "No delivery address required"
    : isClinicCheckout
    ? clinicAddress || deliveryAddress
    : isDoctorCheckout
    ? doctorAddress || deliveryAddress
    : deliveryAddress;

  useEffect(() => {
    if (!isHydrated || !isClinicCheckout) return;
    const nextClinicName = Array.isArray(router.query.clinicName)
      ? router.query.clinicName[0]
      : (router.query.clinicName as string) || Cookies.get("clinicName") || "";
    const nextClinicAddress = Array.isArray(router.query.address)
      ? router.query.address[0]
      : (router.query.address as string) || "";
    const nextClinicId = Array.isArray(router.query.clinicId)
      ? router.query.clinicId[0]
      : (router.query.clinicId as string) || Cookies.get("clinicId") || "";
    setClinicName(nextClinicName);
    setClinicAddress(nextClinicAddress);
    setClinicId(nextClinicId);
  }, [isClinicCheckout, isHydrated, router.query.address, router.query.clinicId, router.query.clinicName]);

  useEffect(() => {
    if (!isHydrated || !isDoctorCheckout) return;
    const nextDoctorName = Array.isArray(router.query.doctorName)
      ? router.query.doctorName[0]
      : (router.query.doctorName as string) || Cookies.get("username") || "";
    const nextDoctorAddress = Array.isArray(router.query.address)
      ? router.query.address[0]
      : (router.query.address as string) || "";
    const nextDoctorId = Array.isArray(router.query.doctorId)
      ? router.query.doctorId[0]
      : (router.query.doctorId as string) || Cookies.get("doctorId") || "";
    setDoctorName(nextDoctorName);
    setDoctorAddress(nextDoctorAddress);
    setDoctorId(nextDoctorId);
  }, [isDoctorCheckout, isHydrated, router.query.address, router.query.doctorId, router.query.doctorName]);

  const handlePayment = async () => {
    if (!Cookies.get("token")) {
      router.push(loginHref);
      return;
    }

    if (!orderAddressType || !orderAddressText) {
      setPaymentError("Please go back and select a delivery address.");
      return;
    }

    const cleanGst = gstNumber.replace(/\s+/g, "").toUpperCase();
    if (cleanGst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(cleanGst)) {
      setGstNumberError("Enter a valid 15-character GST number, or leave it blank.");
      return;
    }
    try {
      if (cleanGst) localStorage.setItem(GST_STORAGE_KEY, cleanGst);
      else localStorage.removeItem(GST_STORAGE_KEY);
    } catch {}

    try {
      setLoading(true);
      setPaymentError("");
      const snapshotItems = [...activeItems];
      const snapshotTotal = grandTotal;
      setPaymentSnapshot({
        items: snapshotItems,
        total: snapshotTotal,
        addressType: String(displayAddressType || orderAddressType),
        addressText: String(displayAddressText || orderAddressText),
        flowLabel: isClinicCheckout
          ? "Clinic billing"
          : isDoctorCheckout
          ? "Doctor billing"
          : isConsultationCheckout
          ? "Online consultation booking"
          : isTreatmentCheckout
          ? "Treatment booking"
          : "Delivery address",
        clinicName: clinicName || Cookies.get("clinicName") || "",
        doctorName: doctorName || Cookies.get("username") || "",
      });
      const couponOptions = {
        ...(appliedCoupon
          ? { couponCode: appliedCoupon.code, discountAmount: appliedCoupon.discount }
          : {}),
        buyerGstNumber: cleanGst || undefined,
      };

      // Structured address parts from the address page — only meaningful
      // when something is actually being delivered.
      const queryValue = (key: string) => {
        const value = router.query[key];
        return String((Array.isArray(value) ? value[0] : value) || "").trim();
      };
      const shippingParts =
        isConsultationCheckout || isTreatmentCheckout
          ? {}
          : {
              fullName: queryValue("shipName") || undefined,
              phone: queryValue("shipPhone") || undefined,
              line1: queryValue("shipLine") || undefined,
              city: queryValue("shipCity") || undefined,
              state: queryValue("shipState") || undefined,
              pincode: queryValue("shipPincode") || undefined,
            };

      const savedOrders = await createOrder(
        activeItems,
        grandTotal,
        {
          type: String(orderAddressType),
          address: String(orderAddressText),
          ...shippingParts,
        },
        isConsultationCheckout ? "consultation" : isTreatmentCheckout ? "treatment" : "product",
        isClinicCheckout
          ? { ownerType: "clinic", clinicId: clinicId || Cookies.get("clinicId") || "", ...couponOptions }
          : isDoctorCheckout
          ? { ownerType: "doctor", doctorId: doctorId || Cookies.get("doctorId") || "", ...couponOptions }
          : currentRole === "b2buser"
          ? { ownerType: "b2buser", b2bUserId: Cookies.get("b2bUserId") || "", ...couponOptions }
          : { ownerType: "user", ...couponOptions }
      );
      setBookedOrders(savedOrders);

      if (isConsultationCheckout) {
        sessionStorage.removeItem(CONSULTATION_CHECKOUT_KEY);
      } else if (isTreatmentCheckout) {
        sessionStorage.removeItem(TREATMENT_CHECKOUT_KEY);
      } else {
        clearCart();
      }
      setPaymentSuccess(true);
    } catch (error: any) {
      console.error("Payment failed:", error);
      const message = String(error?.message || "");
      if (message.toLowerCase().includes("log in")) {
        router.push(loginHref);
        return;
      }
      setPaymentError(
        message === "Payment cancelled"
          ? "Payment was cancelled."
          : "Something went wrong while processing your payment. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isHydrated) return;
    if (needsLogin) {
      router.replace(loginHref);
      return;
    }

    if (!checkoutLoaded || !cartHydrated) return;
    if (activeItems.length === 0 && !paymentSuccess) {
      router.push(
        isConsultationCheckout
          ? "/video-consultation"
          : isTreatmentCheckout
          ? "/home/TreatmentPlans"
          : "/home/Cart"
      );
    }
  }, [
    isHydrated,
    needsLogin,
    loginHref,
    activeItems.length,
    checkoutLoaded,
    cartHydrated,
    isConsultationCheckout,
    isTreatmentCheckout,
    paymentSuccess,
    router,
  ]);

  if (!isHydrated || !checkoutLoaded || !cartHydrated) {
    return <FullPageLoader />;
  }

  if (needsLogin) {
    return (
      <div className={styles.wrapper}>
        <Topbar />
        <div className={styles.successBackdrop} />
        <div className={styles.successShell}>
          <div className={styles.paymentSuccess}>
            <div className={styles.successIcon}>
              <FaShieldAlt />
            </div>
            <p className={styles.successPill}>Login required</p>
            <h2>Please log in to continue</h2>
            <p className={styles.successText}>
              {isConsultationCheckout
                ? "You need to be logged in to book and pay for a video consultation."
                : isTreatmentCheckout
                ? "You need to be logged in to book and pay for this treatment."
                : "You need to be logged in to complete this checkout."}
            </p>
            <div className={styles.successActions}>
              <button
                type="button"
                className={styles.primaryAction}
                onClick={() => router.push(loginHref)}
              >
                Log in to continue
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (paymentSuccess) {
    const summaryItems = paymentSnapshot?.items || activeItems;
    const summaryTotal = paymentSnapshot?.total ?? grandTotal;
    const summaryAddressType = paymentSnapshot?.addressType || displayAddressType;
    const summaryAddressText = paymentSnapshot?.addressText || displayAddressText;

    return (
      <div className={styles.wrapper}>
        <Topbar />
        <div className={styles.successBackdrop} />
        <div className={styles.successShell}>
          <div className={styles.paymentSuccess}>
            <div className={styles.successIcon}>
              <FaCheckCircle />
            </div>
            <p className={styles.successPill}>
              {isClinicCheckout
                ? "Clinic payment complete"
                : isDoctorCheckout
                ? "Doctor payment complete"
                : isConsultationCheckout
                ? "Consultation booked"
                : isTreatmentCheckout
                ? "Treatment booked"
                : "Payment complete"}
            </p>
            <h2>
              {isClinicCheckout
                ? "Your clinic purchase is confirmed"
                : isDoctorCheckout
                ? "Your doctor purchase is confirmed"
                : isConsultationCheckout
                ? "Your video consultation is confirmed"
                : isTreatmentCheckout
                ? "Your treatment booking is confirmed"
                : "Payment successful"}
            </h2>
            <p className={styles.successText}>
              {isClinicCheckout
                ? "We have received your clinic order and will process it shortly."
                : isDoctorCheckout
                ? "We have received your doctor order and will process it shortly."
                : isConsultationCheckout
                ? "We have received your booking and will confirm your doctor and time slot shortly."
                : isTreatmentCheckout
                ? "We have received your treatment booking and will contact you with the next steps shortly."
                : "Your order has been placed successfully. Thank you for shopping with us."}
            </p>

            <div className={styles.successMeta}>
              <div className={styles.successMetaItem}>
                <span>
                  {paymentSnapshot?.flowLabel ||
                    (isClinicCheckout
                      ? "Clinic details"
                      : isConsultationCheckout
                      ? "Booking type"
                      : isTreatmentCheckout
                      ? "Booking type"
                      : "Delivery address")}
                </span>
                <strong>{summaryAddressType}</strong>
                <p>{summaryAddressText}</p>
                {paymentSnapshot?.clinicName && <p>{paymentSnapshot.clinicName}</p>}
                {paymentSnapshot?.doctorName && <p>{paymentSnapshot.doctorName}</p>}
              </div>
              <div className={styles.successMetaItem}>
                <span>Amount paid</span>
                <strong>₹{summaryTotal}</strong>
                <p>{summaryItems.length} item(s)</p>
              </div>
            </div>

            {bookedOrders.length > 0 && (
              <div className={styles.bookingDetails}>
                {bookedOrders.map((order) => (
                  <div key={order._id} className={styles.bookingCard}>
                    <div className={styles.bookingCardHeader}>
                      <span>
                        {order.orderType === "treatment"
                          ? "Treatment booking ID"
                          : order.orderType === "consultation"
                          ? "Consultation booking ID"
                          : "Order ID"}
                        : <span className={styles.bookingId}>#{String(order._id).slice(-8).toUpperCase()}</span>
                      </span>
                      {order.createdAt && (
                        <span className={styles.bookingDate}>
                          {new Date(order.createdAt).toLocaleString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                    </div>

                    {order.products.map((item, idx) => (
                      <div key={`${item.id}-${idx}`} className={styles.bookingItemRow}>
                        <span>
                          <span className={styles.bookingItemName}>{item.name}</span>
                          <span className={styles.bookingItemMeta}>
                            Qty: {item.quantity}
                            {item.clinicName ? ` · ${item.clinicName}` : ""}
                          </span>
                        </span>
                        <span className={styles.bookingItemPrice}>
                          ₹{item.price * item.quantity}
                        </span>
                      </div>
                    ))}

                    <div className={styles.bookingCardTotal}>
                      <span>Total paid</span>
                      <span>₹{order.totalAmount}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className={styles.successActions}>
              {isBusinessCheckout ? (
                <>
                  <button
                    onClick={() =>
                      router.push(
                        isDoctorCheckout
                          ? "/DoctorDashboard?section=orders"
                          : isB2BCheckout
                          ? "/B2BUserDashboard?section=orders"
                          : "/ClinicDashboard?section=orders"
                      )
                    }
                    className={styles.primaryAction}
                  >
                    {isDoctorCheckout
                      ? "Open Doctor Orders"
                      : isB2BCheckout
                      ? "Open My Orders"
                      : "Open Clinic Orders"}
                  </button>
                  <button
                    onClick={() => router.push("/home")}
                    className={styles.secondaryAction}
                  >
                    Back to Home
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => router.push("/home")}
                    className={styles.primaryAction}
                  >
                    Continue Shopping
                  </button>
                  <button
                    onClick={() =>
                      router.push(
                        isConsultationCheckout
                          ? "/video-consultation"
                          : isTreatmentCheckout
                          ? "/home/TreatmentPlans"
                          : "/home"
                      )
                    }
                    className={styles.secondaryAction}
                  >
                    {isConsultationCheckout
                      ? "Book Another Consultation"
                      : isTreatmentCheckout
                      ? "Browse Treatments"
                      : "Explore More"}
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.wrapper}>
      <Topbar />
      <div className={styles.backdrop} />

      <div className={styles.topbar}>
        <div className={styles.brandWrap}>
          {/* <Image
            src="/logo.jpeg"
            alt="Logo"
            width={155}
            height={120}
            className={styles.logo}
            onClick={() => router.push("/home")}
          /> */}
          <div className={styles.brandCopy}>
            <p className={styles.brandPill}>Secure checkout</p>
            <h1 className={styles.brandTitle}>
              {isConsultationCheckout
                ? "Consultation booking"
                : isTreatmentCheckout
                ? "Treatment booking"
                : "Checkout"}
            </h1>
          </div>
        </div>

        <div className={styles.steps}>
          <div className={styles.stepChip}>
            <span className={styles.stepDot}>1</span>
            <span>
              {isConsultationCheckout ? "Consultation" : isTreatmentCheckout ? "Treatment" : "Cart"}
            </span>
          </div>
          {!isTreatmentCheckout && !isConsultationCheckout && (
            <>
              <FaArrowRight className={styles.stepArrow} />
              <div className={styles.stepChip}>
                <span className={styles.stepDot}>2</span>
                <span>Address</span>
              </div>
            </>
          )}
          <FaArrowRight className={styles.stepArrow} />
          <div className={`${styles.stepChip} ${styles.stepChipActive}`}>
            <span className={styles.stepDot}>
              {isTreatmentCheckout || isConsultationCheckout ? "2" : "3"}
            </span>
            <span>Payment</span>
          </div>
        </div>
      </div>

      <div className={styles.heroBand}>
        <div>
          <p className={styles.heroEyebrow}>
            {isClinicCheckout
              ? "Clinic checkout"
              : isDoctorCheckout
              ? "Doctor checkout"
              : isConsultationCheckout
              ? "Consultation checkout"
              : isTreatmentCheckout
              ? "Treatment checkout"
              : "Order checkout"}
          </p>
          <h2 className={styles.heroTitle}>
            {isClinicCheckout
              ? "Confirm your clinic purchase and pay securely"
              : isDoctorCheckout
              ? "Confirm your doctor purchase and pay securely"
              : isConsultationCheckout
              ? "Confirm your video consultation and pay securely"
              : isTreatmentCheckout
              ? "Confirm your treatment booking and pay securely"
              : "Review your order and complete payment"}
          </h2>
          <p className={styles.heroCopy}>
            {isClinicCheckout
              ? "Your clinic profile and billing address will be used for this payment."
              : isDoctorCheckout
              ? "Your doctor profile and billing address will be used for this payment."
              : isConsultationCheckout
              ? "No address selection is needed here. Review the consultation summary and continue to secure payment."
              : isTreatmentCheckout
              ? "No address selection is needed here. Review the treatment summary and continue to secure payment."
              : "Double-check the items below, confirm the address, and finish the payment securely."}
          </p>
        </div>
        <div className={styles.heroBadge}>
          <FaShieldAlt />
          <span>Encrypted payment</span>
        </div>
      </div>

      <div className={styles.checkoutGrid}>
        <section className={styles.leftCard}>
          <div className={styles.cardHeader}>
            <div>
              <p className={styles.sectionKicker}>Delivery details</p>
              <h3>
                {isClinicCheckout
                  ? "Clinic details"
                  : isDoctorCheckout
                  ? "Doctor details"
                  : isConsultationCheckout
                  ? "Consultation details"
                  : isTreatmentCheckout
                  ? "Booking details"
                  : "Confirm the address"}
              </h3>
            </div>
            <div className={styles.cardStatus}>
              <FaMapMarkerAlt />
              <span>
                {isBusinessCheckout
                  ? "Business flow"
                  : isConsultationCheckout || isTreatmentCheckout
                  ? "Booking flow"
                  : "Verified flow"}
              </span>
            </div>
          </div>

          {showTreatmentBookingList && (
            <div className={styles.treatmentBookingList}>
              {activeItems
                .filter((item) => item.itemType === "treatment")
                .map((item) => (
                  <div key={item.id} className={styles.addressBox}>
                    <div className={styles.addressPin}>
                      <GoLocation />
                    </div>
                    <div>
                      <p className={styles.addressLabel}>
                        {item.clinicName ? "Visiting clinic" : "Treatment booking"}
                      </p>
                      <p className={styles.addressType}>{item.name}</p>
                      <p className={styles.addressText}>
                        {item.clinicName
                          ? `${item.clinicName}${
                              item.clinicAddress ? ` — ${item.clinicAddress}` : ""
                            }`
                          : "You are paying directly for the treatment plan. No address selection is needed."}
                      </p>
                      {getItemDetailHref(item) && (
                        <Link href={getItemDetailHref(item)!} className={styles.itemViewLink}>
                          <span>View Treatment</span>
                          <FiArrowUpRight />
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          )}

          {showAddressBox && (
            <div
              className={styles.addressBox}
              style={showTreatmentBookingList ? { marginTop: 14 } : undefined}
            >
              <div className={styles.addressPin}>
                <GoLocation />
              </div>
              <div>
                <p className={styles.addressLabel}>
                  {isClinicCheckout
                    ? "Clinic billing"
                    : isDoctorCheckout
                    ? "Doctor billing"
                    : isConsultationCheckout
                    ? "Consultation booking"
                    : showTreatmentBookingList
                    ? "Product delivery"
                    : "Deliver to"}
                </p>
                <p className={styles.addressType}>
                  {isClinicCheckout
                    ? clinicName || Cookies.get("clinicName") || "Clinic"
                    : isDoctorCheckout
                    ? doctorName || Cookies.get("username") || "Doctor"
                    : isConsultationCheckout
                    ? "No address required"
                    : deliveryType}
                </p>
                <p className={styles.addressText}>
                  {isClinicCheckout
                    ? clinicAddress || deliveryAddress
                    : isDoctorCheckout
                    ? doctorAddress || deliveryAddress
                    : isConsultationCheckout
                    ? "You are paying directly for the video consultation. No address selection is needed."
                    : deliveryAddress}
                </p>
              </div>
            </div>
          )}


        </section>

        <aside className={styles.rightCard}>
          <div className={styles.cardHeader}>
            <div>
              <p className={styles.sectionKicker}>Order summary</p>
              <h3>
                {isClinicCheckout
                  ? "Clinic checkout"
                  : isDoctorCheckout
                  ? "Doctor checkout"
                  : isConsultationCheckout
                  ? "Consultation booking"
                  : isTreatmentCheckout
                  ? "Treatment booking"
                  : "Cart checkout"}
              </h3>
            </div>
            <div className={styles.summaryPill}>{activeItems.length} items</div>
          </div>

          <div className={styles.itemsList}>
            {activeItems.map((item) => (
              <div key={item.id} className={styles.itemRow}>
                <div className={styles.itemVisual}>
                  <img
                    src={item.image || "/skin_hair.jpg"}
                    alt={item.name}
                    className={styles.itemImage}
                  />
                </div>
                <div className={styles.itemCopy}>
                  <span className={styles.itemName}>{item.name}</span>
                  <span className={styles.itemMeta}>Qty {item.quantity}</span>
                  {getItemDetailHref(item) && (
                    <Link href={getItemDetailHref(item)!} className={styles.itemViewLink}>
                      <span>View {item.itemType === "treatment" ? "Treatment" : "Product"}</span>
                      <FiArrowUpRight />
                    </Link>
                  )}
                </div>
                <span className={styles.itemAmount}>₹{item.price * item.quantity}</span>
              </div>
            ))}
          </div>

          {!appliedCoupon && couponOptions.length > 0 && (
            <div style={{ margin: "16px 0", display: "flex", flexDirection: "column", gap: 8 }}>
              {couponOptions.map(({ coupon, usable, shortBy, estimatedSaving }) => (
                <div
                  key={coupon.couponCode}
                  aria-disabled={!usable}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "10px 14px",
                    borderRadius: 10,
                    background: usable ? "#eff6ff" : "#f8fafc",
                    border: usable ? "1px dashed #93c5fd" : "1px dashed #cbd5e1",
                    opacity: usable ? 1 : 0.75,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, color: usable ? "#1d4ed8" : "#64748b" }}>
                      {coupon.couponCode} — {coupon.couponName}
                    </div>
                    <div style={{ fontSize: 13, color: usable ? "#1e40af" : "#64748b" }}>
                      {coupon.discountType === "percent"
                        ? `${coupon.discountValue}% off`
                        : `₹${coupon.discountValue} off`}
                      {coupon.maxDiscount ? ` (up to ₹${coupon.maxDiscount})` : ""}
                      {coupon.cartValue ? ` on orders above ₹${coupon.cartValue}` : ""}
                    </div>
                    {usable ? (
                      estimatedSaving > 0 && (
                        <div style={{ fontSize: 12.5, fontWeight: 700, color: "#15803d", marginTop: 2 }}>
                          You save ₹{estimatedSaving} on this order
                        </div>
                      )
                    ) : (
                      <div style={{ fontSize: 12.5, fontWeight: 700, color: "#b45309", marginTop: 2 }}>
                        Add items worth ₹{Math.ceil(shortBy)} more to unlock
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleApplyPublicCoupon(coupon.couponCode)}
                    disabled={couponLoading || !usable}
                    title={usable ? undefined : `Minimum cart value ₹${coupon.cartValue}`}
                    style={{
                      border: "none",
                      borderRadius: 8,
                      padding: "8px 14px",
                      background: usable ? "#1d4ed8" : "#cbd5e1",
                      color: usable ? "#fff" : "#475569",
                      fontWeight: 700,
                      cursor: !usable || couponLoading ? "not-allowed" : "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {usable ? "Apply" : "Locked"}
                  </button>
                </div>
              ))}
            </div>
          )}

          <div style={{ margin: "16px 0" }}>
            {appliedCoupon ? (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "10px 14px",
                  borderRadius: 10,
                  background: "#dcfce7",
                  border: "1px solid #86efac",
                }}
              >
                <span style={{ fontWeight: 700, color: "#166534" }}>
                  "{appliedCoupon.code}" applied — you saved ₹{appliedCoupon.discount}
                </span>
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  style={{
                    border: "none",
                    background: "transparent",
                    color: "#166534",
                    fontWeight: 700,
                    cursor: "pointer",
                    textDecoration: "underline",
                  }}
                >
                  Remove
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Have a coupon code?"
                  style={{
                    flex: 1,
                    padding: "10px 14px",
                    borderRadius: 10,
                    border: "1px solid #d1d5db",
                    fontSize: 14,
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleApplyCoupon()}
                  disabled={couponLoading}
                  style={{
                    border: "none",
                    borderRadius: 10,
                    padding: "10px 18px",
                    background: "linear-gradient(180deg, #2981b7 0%, #10678c 100%)",
                    color: "#fff",
                    fontWeight: 700,
                    cursor: couponLoading ? "default" : "pointer",
                  }}
                >
                  {couponLoading ? "Checking..." : "Apply"}
                </button>
              </div>
            )}
            {couponError && (
              <p style={{ color: "#991b1b", fontWeight: 600, marginTop: 8 }}>{couponError}</p>
            )}
          </div>

          <div style={{ margin: "0 0 16px" }}>
            <label
              htmlFor="checkout-gst-number"
              style={{ display: "block", fontSize: 13, fontWeight: 700, color: "#334155", marginBottom: 6 }}
            >
              GST number <span style={{ fontWeight: 500, color: "#64748b" }}>(optional)</span>
            </label>
            <input
              id="checkout-gst-number"
              type="text"
              value={gstNumber}
              maxLength={15}
              autoComplete="off"
              onChange={(e) => {
                setGstNumber(e.target.value.toUpperCase().replace(/\s+/g, ""));
                setGstNumberError("");
              }}
              placeholder="e.g. 27ABCDE1234F1Z5"
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: 10,
                border: `1px solid ${gstNumberError ? "#f87171" : "#d1d5db"}`,
                fontSize: 14,
                letterSpacing: 0.5,
                boxSizing: "border-box",
              }}
            />
            <p style={{ margin: "6px 0 0", fontSize: 12, color: gstNumberError ? "#991b1b" : "#64748b" }}>
              {gstNumberError || gstOnFileNote}
            </p>
          </div>

          <div className={styles.breakdown}>
            <div className={styles.totalRow}>
              <span>Subtotal</span>
              <strong>₹{subtotal}</strong>
            </div>
            {discountAmount > 0 && (
              <div className={styles.totalRow}>
                <span>Coupon discount</span>
                <strong style={{ color: "#166534" }}>−₹{discountAmount}</strong>
              </div>
            )}
            {gstSplit && gstSplit.gstAmount > 0 && (
              <>
                <div className={styles.totalRow}>
                  <span>Price before GST</span>
                  <strong>₹{formatInr(gstSplit.taxableAmount)}</strong>
                </div>
                {gstSplit.gstBreakdown
                  .filter((g) => g.gst > 0)
                  .map((g) => (
                    <div key={g.rate} className={styles.totalRow}>
                      <span>GST ({g.rate}%)</span>
                      <strong>₹{formatInr(g.gst)}</strong>
                    </div>
                  ))}
              </>
            )}
            <div className={styles.grandTotal}>
              <span>
                Payable amount
                {gstSplit && gstSplit.gstAmount > 0 && (
                  <small style={{ display: "block", fontSize: 11, fontWeight: 500, opacity: 0.75 }}>
                    Inclusive of all taxes
                  </small>
                )}
              </span>
              <strong>₹{grandTotal}</strong>
            </div>
          </div>

          <button
            onClick={handlePayment}
            disabled={loading}
            className={styles.payButton}
          >
            {loading ? "Processing..." : `Pay ₹${grandTotal}`}
          </button>

          {paymentError && <p className={styles.paymentErrorText}>{paymentError}</p>}

          <p className={styles.checkoutNote}>
            Secure payment, fast confirmation, and no extra checkout steps.
          </p>
        </aside>
      </div>
    </div>
  );
};

export default PaymentPage;
