import { API_URL } from "@/config/api";
import { loadRazorpayScript } from "@/lib/loadRazorpay";
import { InvoiceData, formatInvoiceDate, printInvoice } from "@/lib/invoiceTemplate";

export type HiringPaymentStatus = "none" | "requested" | "paid";

export type HiringPayment = {
  status: HiringPaymentStatus;
  amount: number;
  note?: string;
  source?: "checkout" | "admin";
  requestedAt?: string;
  method?: string;
  methodDetails?: string;
  paidAt?: string;
  razorpayPaymentId?: string;
};

export type HiringSettings = {
  hiringFee: number;
  allowFreeRequest: boolean;
};

export const formatRupees = (value: number) =>
  `₹${(Number(value) || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export const fetchHiringSettings = async (): Promise<HiringSettings> => {
  const res = await fetch(`${API_URL}/hiring-requests/settings`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.message || "Failed to load hiring fee");
  return {
    hiringFee: Number(data.hiringFee) || 0,
    allowFreeRequest: data.allowFreeRequest !== false,
  };
};

export type PayHiringFeeResult =
  | { status: "paid"; payment: HiringPayment; ticket?: any }
  | { status: "cancelled" };

/** Opens Razorpay for the fee due on a hiring request. The server decides
 * the amount; this only drives checkout and sends the result back to be
 * verified. Resolves "cancelled" if the user closes the payment window. */
export const payHiringFee = async (
  requestId: string,
  token: string,
  ticketId?: string
): Promise<PayHiringFeeResult> => {
  const authHeaders = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };

  const loaded = await loadRazorpayScript();
  if (!loaded) throw new Error("Could not load the payment window. Check your connection.");

  const orderRes = await fetch(`${API_URL}/hiring-requests/${requestId}/payment/order`, {
    method: "POST",
    headers: authHeaders,
  });
  const order = await orderRes.json();
  if (!orderRes.ok) throw new Error(order?.message || "Could not start the payment");

  return new Promise<PayHiringFeeResult>((resolve, reject) => {
    const rzp = new (window as any).Razorpay({
      key: order.keyId,
      amount: order.amount,
      currency: order.currency,
      order_id: order.orderId,
      name: "Dr Dermat",
      description: order.description || "Hiring fee",
      prefill: order.prefill || {},
      theme: { color: "#0a4b83" },
      handler: async (response: any) => {
        try {
          const verifyRes = await fetch(`${API_URL}/hiring-requests/${requestId}/payment/verify`, {
            method: "POST",
            headers: authHeaders,
            body: JSON.stringify({ ...response, ticketId }),
          });
          const data = await verifyRes.json();
          if (!verifyRes.ok) throw new Error(data?.message || "Payment verification failed");
          resolve({ status: "paid", payment: data.payment, ticket: data.ticket });
        } catch (err) {
          reject(err);
        }
      },
      modal: { ondismiss: () => resolve({ status: "cancelled" }) },
    });
    rzp.on?.("payment.failed", (resp: any) => {
      // Razorpay keeps its window open so the user can retry; only log here.
      console.warn("Hiring fee payment failed:", resp?.error?.description);
    });
    rzp.open();
  });
};

/** The fields of a hiring request needed for its fee invoice. */
export type HiringInvoiceSource = {
  _id: string;
  requestNumber: string;
  requesterName?: string;
  requesterEmail?: string;
  requesterPhone?: string;
  hiringDetails?: { roleRequired?: string; teamMembersRequired?: number; location?: string };
  createdAt?: string;
  payment?: HiringPayment;
};

/** Invoice for a paid hiring fee, in the shared invoice format. */
export const buildHiringInvoice = (request: HiringInvoiceSource): InvoiceData => {
  const amount = Number(request.payment?.amount) || 0;
  const role = request.hiringDetails?.roleRequired || "Staff";
  const members = Number(request.hiringDetails?.teamMembersRequired) || 1;
  const billTo = {
    name: request.requesterName || "Clinic",
    email: request.requesterEmail || undefined,
    phone: request.requesterPhone || undefined,
  };
  return {
    invoiceNo: `INV-${request.requestNumber}`,
    orderNo: request.requestNumber,
    invoiceDate: formatInvoiceDate(request.payment?.paidAt || new Date()),
    orderDate: formatInvoiceDate(request.createdAt || request.payment?.paidAt || new Date()),
    docSubtitle: "Hiring fee invoice",
    orderTypeLabel: "Hiring Fee",
    paymentStatus: request.payment?.status === "paid" ? "Paid" : "Pending",
    paymentMethod: request.payment?.methodDetails || "Online payment",
    logoUrl: `${typeof window !== "undefined" ? window.location.origin : ""}/logo.jpeg`,
    billTo,
    shipTo: { name: billTo.name, address: "Service — no delivery address required" },
    items: [
      {
        name: `Hiring fee — ${role}`,
        meta: [
          `${members} member${members > 1 ? "s" : ""}`,
          request.hiringDetails?.location,
          request.payment?.razorpayPaymentId ? `Payment ID ${request.payment.razorpayPaymentId}` : "",
        ]
          .filter(Boolean)
          .join(" · "),
        unitPrice: amount,
        quantity: 1,
        amount,
      },
    ],
    total: amount,
    footerNote: "Thank you for using Dr Dermat hiring. Please keep this invoice for your records.",
  };
};

/** Opens the print dialog with this request's hiring-fee invoice. */
export const printHiringInvoice = (request: HiringInvoiceSource) =>
  printInvoice(buildHiringInvoice(request));
