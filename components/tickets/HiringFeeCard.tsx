"use client";

import React, { useEffect, useState } from "react";
import { FiCheckCircle, FiClock, FiCreditCard, FiDownload, FiGift } from "react-icons/fi";
import { HiringPayment, formatRupees } from "@/lib/hiringPayment";
import styles from "@/styles/supportTicket.module.css";

type HiringFeeCardProps = {
  payment?: HiringPayment;
  requestType?: "paid" | "free";
  viewerRole: "requester" | "admin";
  /** Pre-fills admin's "request payment" amount (the configured fee). */
  defaultAmount?: number;
  busy?: boolean;
  onPay?: () => void;
  onRequest?: (amount: number, note: string) => void;
  onWithdraw?: () => void;
  /** Shown on a paid fee: downloads the hiring-fee invoice. */
  onInvoice?: () => void;
};

const formatDateTime = (value?: string) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

/** Hiring fee status for a request: paid / due (with Pay button for the
 * requester) / free (with "Request payment" form for admin). */
export default function HiringFeeCard({
  payment,
  requestType,
  viewerRole,
  defaultAmount = 0,
  busy = false,
  onPay,
  onRequest,
  onWithdraw,
  onInvoice,
}: HiringFeeCardProps) {
  const isAdmin = viewerRole === "admin";
  const status = payment?.status || "none";
  const [formOpen, setFormOpen] = useState(false);
  const [amount, setAmount] = useState(defaultAmount > 0 ? String(defaultAmount) : "");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!amount && defaultAmount > 0) setAmount(String(defaultAmount));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultAmount]);

  useEffect(() => {
    if (status !== "none") setFormOpen(false);
  }, [status]);

  const submitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 1) return;
    onRequest?.(value, note.trim());
    setNote("");
  };

  if (status === "paid") {
    return (
      <div className={`${styles.feeCard} ${styles.feePaid}`}>
        <div className={styles.feeHead}>
          <span className={styles.feeIcon}>
            <FiCheckCircle />
          </span>
          <div>
            <span className={styles.feeLabel}>Hiring fee</span>
            <strong className={styles.feeAmount}>{formatRupees(payment?.amount || 0)} paid</strong>
          </div>
        </div>
        <ul className={styles.feeMeta}>
          {payment?.paidAt && <li>Paid on {formatDateTime(payment.paidAt)}</li>}
          {payment?.methodDetails && <li>Via {payment.methodDetails}</li>}
          {isAdmin && payment?.razorpayPaymentId && <li>Payment ID: {payment.razorpayPaymentId}</li>}
        </ul>
        {onInvoice && (
          <button type="button" className={styles.feeGhostBtn} onClick={onInvoice}>
            <FiDownload /> Download invoice
          </button>
        )}
      </div>
    );
  }

  if (status === "requested") {
    return (
      <div className={`${styles.feeCard} ${styles.feeDue}`}>
        <div className={styles.feeHead}>
          <span className={styles.feeIcon}>
            <FiClock />
          </span>
          <div>
            <span className={styles.feeLabel}>Hiring fee due</span>
            <strong className={styles.feeAmount}>{formatRupees(payment?.amount || 0)}</strong>
          </div>
        </div>
        {payment?.note && <p className={styles.feeNote}>{payment.note}</p>}
        <p className={styles.feeHint}>
          {isAdmin
            ? payment?.source === "checkout"
              ? "The requester chose to pay but hasn't completed the payment yet."
              : `Requested ${formatDateTime(payment?.requestedAt)}. Waiting for the requester to pay.`
            : "Pay securely with UPI, card or netbanking."}
        </p>
        {!isAdmin && onPay && (
          <button type="button" className={styles.feePayBtn} onClick={onPay} disabled={busy}>
            <FiCreditCard /> {busy ? "Opening payment..." : `Pay ${formatRupees(payment?.amount || 0)}`}
          </button>
        )}
        {isAdmin && onWithdraw && (
          <button type="button" className={styles.feeGhostBtn} onClick={onWithdraw} disabled={busy}>
            Withdraw request
          </button>
        )}
      </div>
    );
  }

  // status === "none" → free request
  return (
    <div className={`${styles.feeCard} ${styles.feeFree}`}>
      <div className={styles.feeHead}>
        <span className={styles.feeIcon}>
          <FiGift />
        </span>
        <div>
          <span className={styles.feeLabel}>Hiring fee</span>
          <strong className={styles.feeAmount}>
            {requestType === "paid" ? "Not due" : "Free request"}
          </strong>
        </div>
      </div>
      {isAdmin && onRequest && (
        <>
          {formOpen ? (
            <form className={styles.feeForm} onSubmit={submitRequest}>
              <label className={styles.feeInputWrap}>
                <span>₹</span>
                <input
                  type="number"
                  min={1}
                  step="1"
                  inputMode="numeric"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Amount"
                  required
                  autoFocus
                />
              </label>
              <textarea
                className={styles.feeNoteInput}
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Message to the requester (optional)"
              />
              <div className={styles.feeFormActions}>
                <button type="submit" className={styles.feePayBtn} disabled={busy || !(Number(amount) >= 1)}>
                  {busy ? "Sending..." : "Send payment request"}
                </button>
                <button type="button" className={styles.feeGhostBtn} onClick={() => setFormOpen(false)}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <button type="button" className={styles.feePayBtn} onClick={() => setFormOpen(true)}>
              <FiCreditCard /> Request payment
            </button>
          )}
        </>
      )}
    </div>
  );
}
