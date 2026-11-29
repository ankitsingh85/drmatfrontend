"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Cookies from "js-cookie";
import {
  FiBriefcase,
  FiCheckCircle,
  FiClock,
  FiCreditCard,
  FiDownload,
  FiMapPin,
  FiMessageCircle,
  FiPlus,
  FiRefreshCw,
  FiUsers,
} from "react-icons/fi";
import { API_URL } from "@/config/api";
import { useToast } from "@/context/ToastContext";
import {
  HiringPayment,
  formatRupees,
  payHiringFee,
  printHiringInvoice,
} from "@/lib/hiringPayment";
import styles from "@/styles/clinicdashboard/clinicHiringHistory.module.css";

type HiringRequestStatus = "pending" | "in_review" | "fulfilled" | "cancelled";

type HiringRequestRow = {
  _id: string;
  requestNumber: string;
  requesterName?: string;
  requesterEmail?: string;
  requesterPhone?: string;
  status: HiringRequestStatus;
  requestType?: "paid" | "free";
  payment?: HiringPayment;
  hiringDetails: {
    roleRequired: string;
    jobType?: string;
    teamMembersRequired?: number;
    experienceRequired?: string;
    location?: string;
    salaryRange?: string;
  };
  createdAt?: string;
};

type FeeFilter = "all" | "due" | "paid" | "free";

const STATUS_LABEL: Record<HiringRequestStatus, string> = {
  pending: "Request sent",
  in_review: "In review",
  fulfilled: "Fulfilled",
  cancelled: "Cancelled",
};

const formatDate = (value?: string, withTime = false) => {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
};

const feeStatusOf = (r: HiringRequestRow) => r.payment?.status || "none";

/** Clinic dashboard → "Hiring & Payments": every hiring request this clinic
 * has sent, what it paid (with invoices), and any fee still due. */
export default function ClinicHiringHistory() {
  const toast = useToast();
  const [requests, setRequests] = useState<HiringRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FeeFilter>("all");
  const [payingId, setPayingId] = useState("");

  const token = Cookies.get("token") || "";

  const load = async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/hiring-requests/mine`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Failed to load hiring requests");
      setRequests(Array.isArray(data) ? data : []);
    } catch (err: any) {
      toast.error(err.message || "Failed to load hiring requests");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = useMemo(() => {
    let paid = 0;
    let due = 0;
    let active = 0;
    for (const r of requests) {
      if (feeStatusOf(r) === "paid") paid += Number(r.payment?.amount) || 0;
      if (feeStatusOf(r) === "requested") due += Number(r.payment?.amount) || 0;
      if (r.status === "pending" || r.status === "in_review") active += 1;
    }
    return { total: requests.length, active, paid, due };
  }, [requests]);

  const counts = useMemo(
    () => ({
      all: requests.length,
      due: requests.filter((r) => feeStatusOf(r) === "requested").length,
      paid: requests.filter((r) => feeStatusOf(r) === "paid").length,
      free: requests.filter((r) => feeStatusOf(r) === "none").length,
    }),
    [requests]
  );

  const visible = useMemo(() => {
    if (filter === "all") return requests;
    const want = filter === "due" ? "requested" : filter === "paid" ? "paid" : "none";
    return requests.filter((r) => feeStatusOf(r) === want);
  }, [requests, filter]);

  const payments = useMemo(
    () =>
      requests
        .filter((r) => feeStatusOf(r) === "paid")
        .sort(
          (a, b) =>
            new Date(b.payment?.paidAt || 0).getTime() - new Date(a.payment?.paidAt || 0).getTime()
        ),
    [requests]
  );

  const handlePay = async (r: HiringRequestRow) => {
    try {
      setPayingId(r._id);
      const result = await payHiringFee(r._id, token);
      if (result.status === "paid") {
        toast.success(`Paid ${formatRupees(r.payment?.amount || 0)} — thank you!`);
        await load();
      }
    } catch (err: any) {
      toast.error(err.message || "Payment failed. Please try again.");
    } finally {
      setPayingId("");
    }
  };

  const handleInvoice = (r: HiringRequestRow) => {
    if (!printHiringInvoice(r)) toast.error("Please allow pop-ups to download the invoice.");
  };

  const filterTabs: { key: FeeFilter; label: string }[] = [
    { key: "all", label: "All" },
    { key: "due", label: "Fee due" },
    { key: "paid", label: "Paid" },
    { key: "free", label: "Free" },
  ];

  return (
    <div className={styles.wrap}>
      {/* ===== Header ===== */}
      <div className={styles.header}>
        <div>
          <h2>Hiring &amp; Payments</h2>
          <p>Your staff requests, hiring fees you've paid and invoices — all in one place.</p>
        </div>
        <div className={styles.headerActions}>
          <button type="button" className={styles.ghostBtn} onClick={() => load()} disabled={loading}>
            <FiRefreshCw /> Refresh
          </button>
          <Link href="/home/ClinicHiringPortal" className={styles.primaryBtn}>
            <FiPlus /> New hiring request
          </Link>
        </div>
      </div>

      {/* ===== Stats ===== */}
      <div className={styles.stats}>
        <div className={styles.stat}>
          <span className={`${styles.statIcon} ${styles.toneBlue}`}>
            <FiBriefcase />
          </span>
          <div>
            <strong>{stats.total}</strong>
            <span>Total requests</span>
          </div>
        </div>
        <div className={styles.stat}>
          <span className={`${styles.statIcon} ${styles.toneIndigo}`}>
            <FiClock />
          </span>
          <div>
            <strong>{stats.active}</strong>
            <span>In progress</span>
          </div>
        </div>
        <div className={styles.stat}>
          <span className={`${styles.statIcon} ${styles.toneGreen}`}>
            <FiCheckCircle />
          </span>
          <div>
            <strong>{formatRupees(stats.paid)}</strong>
            <span>Total paid</span>
          </div>
        </div>
        <button
          type="button"
          className={`${styles.stat} ${stats.due > 0 ? styles.statDue : ""}`}
          onClick={() => setFilter("due")}
          disabled={stats.due === 0}
        >
          <span className={`${styles.statIcon} ${styles.toneAmber}`}>
            <FiCreditCard />
          </span>
          <div>
            <strong>{formatRupees(stats.due)}</strong>
            <span>{stats.due > 0 ? "Fee due — tap to pay" : "Nothing due"}</span>
          </div>
        </button>
      </div>

      {/* ===== Requests ===== */}
      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h3>Hiring requests</h3>
          <div className={styles.tabs} role="tablist">
            {filterTabs.map((t) => (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={filter === t.key}
                className={`${styles.tab} ${filter === t.key ? styles.tabActive : ""}`}
                onClick={() => setFilter(t.key)}
              >
                {t.label}
                <span className={styles.tabCount}>{counts[t.key]}</span>
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className={styles.empty}>Loading your hiring requests...</div>
        ) : visible.length === 0 ? (
          <div className={styles.empty}>
            <FiBriefcase />
            <strong>{requests.length === 0 ? "No hiring requests yet" : "Nothing in this filter"}</strong>
            <span>
              {requests.length === 0
                ? "Tell us which staff you need and our team will help you hire."
                : "Try another filter above."}
            </span>
            {requests.length === 0 && (
              <Link href="/home/ClinicHiringPortal" className={styles.primaryBtn}>
                <FiPlus /> Send a hiring request
              </Link>
            )}
          </div>
        ) : (
          <div className={styles.list}>
            {visible.map((r) => {
              const fee = feeStatusOf(r);
              const members = Number(r.hiringDetails.teamMembersRequired) || 1;
              return (
                <article key={r._id} className={`${styles.card} ${fee === "requested" ? styles.cardDue : ""}`}>
                  <div className={styles.cardMain}>
                    <div className={styles.cardTop}>
                      <h4>{r.hiringDetails.roleRequired}</h4>
                      <span className={`${styles.pill} ${styles[`status_${r.status}`]}`}>
                        {STATUS_LABEL[r.status]}
                      </span>
                    </div>
                    <div className={styles.cardMeta}>
                      <span>{r.requestNumber}</span>
                      <span>Sent {formatDate(r.createdAt)}</span>
                    </div>
                    <div className={styles.facts}>
                      <span>
                        <FiUsers /> {members} member{members > 1 ? "s" : ""}
                        {r.hiringDetails.experienceRequired ? ` · ${r.hiringDetails.experienceRequired}` : ""}
                      </span>
                      {r.hiringDetails.location && (
                        <span>
                          <FiMapPin /> {r.hiringDetails.location}
                        </span>
                      )}
                      {r.hiringDetails.jobType && (
                        <span>
                          <FiBriefcase /> {r.hiringDetails.jobType}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className={styles.feeCol}>
                    <span className={styles.feeLabel}>Hiring fee</span>
                    {fee === "paid" ? (
                      <>
                        <strong className={styles.feePaid}>{formatRupees(r.payment?.amount || 0)}</strong>
                        <span className={styles.feeSub}>
                          Paid {formatDate(r.payment?.paidAt)}
                          {r.payment?.methodDetails ? ` · ${r.payment.methodDetails}` : ""}
                        </span>
                      </>
                    ) : fee === "requested" ? (
                      <>
                        <strong className={styles.feeDue}>{formatRupees(r.payment?.amount || 0)} due</strong>
                        {r.payment?.note && <span className={styles.feeSub}>{r.payment.note}</span>}
                      </>
                    ) : (
                      <strong className={styles.feeFree}>Free</strong>
                    )}

                    <div className={styles.actions}>
                      {fee === "requested" && (
                        <button
                          type="button"
                          className={styles.primaryBtn}
                          onClick={() => handlePay(r)}
                          disabled={!!payingId}
                        >
                          <FiCreditCard />
                          {payingId === r._id ? "Opening..." : `Pay ${formatRupees(r.payment?.amount || 0)}`}
                        </button>
                      )}
                      {fee === "paid" && (
                        <button type="button" className={styles.ghostBtn} onClick={() => handleInvoice(r)}>
                          <FiDownload /> Invoice
                        </button>
                      )}
                      <Link href={`/home/hiring-request/${r._id}`} className={styles.ghostBtn}>
                        <FiMessageCircle /> View &amp; chat
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ===== Payment history ===== */}
      <section className={styles.section}>
        <div className={styles.sectionHead}>
          <h3>Payment history</h3>
          <span className={styles.sectionNote}>
            {payments.length} payment{payments.length === 1 ? "" : "s"} · {formatRupees(stats.paid)} total
          </span>
        </div>
        {payments.length === 0 ? (
          <div className={styles.emptySmall}>No hiring fees paid yet.</div>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Request</th>
                  <th>Paid via</th>
                  <th>Payment ID</th>
                  <th className={styles.right}>Amount</th>
                  <th className={styles.right}>Invoice</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((r) => (
                  <tr key={r._id}>
                    <td className={styles.nowrap}>{formatDate(r.payment?.paidAt, true)}</td>
                    <td>
                      <strong>{r.hiringDetails.roleRequired}</strong>
                      <span className={styles.subText}>{r.requestNumber}</span>
                    </td>
                    <td>{r.payment?.methodDetails || "Online"}</td>
                    <td className={styles.mono}>{r.payment?.razorpayPaymentId || "—"}</td>
                    <td className={`${styles.right} ${styles.amount}`}>{formatRupees(r.payment?.amount || 0)}</td>
                    <td className={styles.right}>
                      <button type="button" className={styles.linkBtn} onClick={() => handleInvoice(r)}>
                        <FiDownload /> Download
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
