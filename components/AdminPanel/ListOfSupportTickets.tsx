"use client";

import React, { useEffect, useMemo, useState } from "react";
import { API_URL } from "@/config/api";
import { useToast } from "@/context/ToastContext";
import { Ticket } from "@/components/tickets/TicketThread";
import AdminTicketPanel from "./AdminTicketPanel";
import {
  FiCheckCircle,
  FiCreditCard,
  FiDownload,
  FiInbox,
  FiMail,
  FiMessageCircle,
  FiPhone,
  FiPrinter,
  FiSearch,
} from "react-icons/fi";
import styles from "@/styles/Dashboard/supportTickets.module.css";
import Cookies from "js-cookie";
import { fetchHiringSettings, formatRupees } from "@/lib/hiringPayment";

import BulkSelectBar from "@/components/AdminPanel/common/BulkSelectBar";
import { useBulkSelection } from "@/hooks/useBulkSelection";
import bulkStyles from "@/styles/Dashboard/bulkSelect.module.css";

type ListOfSupportTicketsProps = {
  canEdit?: boolean;
  canDelete?: boolean;
};

const REQUESTER_TYPE_LABEL: Record<Ticket["requesterType"], string> = {
  clinic: "Clinic",
  doctor: "Doctor",
  b2buser: "B2B User",
};




const STATUS_LABEL: Record<Ticket["status"], string> = {
  open: "Awaiting reply",
  answered: "Answered",
  closed: "Closed",
};

const formatDate = (value?: string) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function ListOfSupportTickets({
  canEdit = true,
  canDelete = true,
}: ListOfSupportTicketsProps) {
  const toast = useToast();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selectedTicketId, setSelectedTicketId] = useState("");
  const [feeInput, setFeeInput] = useState("");
  const [allowFree, setAllowFree] = useState(true);
  const [savedFee, setSavedFee] = useState<{ fee: number; allowFree: boolean } | null>(null);
  const [savingFee, setSavingFee] = useState(false);

  useEffect(() => {
    fetchHiringSettings()
      .then((st) => {
        setFeeInput(String(st.hiringFee));
        setAllowFree(st.allowFreeRequest);
        setSavedFee({ fee: st.hiringFee, allowFree: st.allowFreeRequest });
      })
      .catch(() => undefined);
  }, []);

  const feeDirty =
    savedFee !== null && (Number(feeInput) !== savedFee.fee || allowFree !== savedFee.allowFree);

  const handleSaveFee = async () => {
    const fee = Number(feeInput);
    if (!Number.isFinite(fee) || fee < 0) {
      toast.error("Enter a fee of 0 or more");
      return;
    }
    try {
      setSavingFee(true);
      const token = Cookies.get("token");
      const res = await fetch(`${API_URL}/hiring-requests/settings`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ hiringFee: fee, allowFreeRequest: allowFree }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Failed to save hiring fee");
      setFeeInput(String(data.hiringFee));
      setSavedFee({ fee: data.hiringFee, allowFree: data.allowFreeRequest });
      toast.success("Hiring fee saved");
    } catch (err: any) {
      toast.error(err.message || "Failed to save hiring fee");
    } finally {
      setSavingFee(false);
    }
  };

  const fetchTickets = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/support-tickets`);
      const data = await res.json();
      setTickets(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to fetch tickets:", err);
      setTickets([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = useMemo(() => {
    const out = { total: tickets.length, open: 0, answered: 0, closed: 0, feesPaid: 0, feesDue: 0 };
    // Fees are per hiring request, and a request can have several tickets.
    const seen = new Set<string>();
    for (const t of tickets) {
      out[t.status] += 1;
      const hr = t.hiringRequest;
      if (hr && !seen.has(hr._id)) {
        seen.add(hr._id);
        if (hr.payment?.status === "paid") out.feesPaid += Number(hr.payment.amount) || 0;
        if (hr.payment?.status === "requested") out.feesDue += Number(hr.payment.amount) || 0;
      }
    }
    return out;
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((ticket) => {
      if (statusFilter !== "all" && ticket.status !== statusFilter) return false;
      if (!q) return true;
      return [
        ticket.ticketNumber,
        ticket.subject,
        ticket.requesterName,
        ticket.requesterEmail,
        ticket.requesterPhone,
        ticket.department,
      ].some((v) => String(v || "").toLowerCase().includes(q));
    });
  }, [tickets, search, statusFilter]);

  const handleTicketUpdate = (updated: Ticket) => {
    setTickets((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
  };

  const bulkSelection = useBulkSelection(filteredTickets, (ticket) => ticket._id);

  const handleDownloadCSV = () => {
    const rows = [
      [
        "Ticket #",
        "Requester",
        "Requester Type",
        "Email",
        "Phone",
        "Department",
        "Subject",
        "Priority",
        "Status",
        "Fee",
        "Last Updated",
      ],
      ...filteredTickets.map((ticket) => [
        ticket.ticketNumber,
        ticket.requesterName,
        REQUESTER_TYPE_LABEL[ticket.requesterType],
        ticket.requesterEmail || "-",
        ticket.requesterPhone || "-",
        ticket.department || "-",
        ticket.subject,
        ticket.priority,
        ticket.status,
        !ticket.hiringRequest
          ? "-"
          : ticket.hiringRequest.payment?.status === "paid"
          ? `Paid ${ticket.hiringRequest.payment.amount}`
          : ticket.hiringRequest.payment?.status === "requested"
          ? `Due ${ticket.hiringRequest.payment.amount}`
          : "Free",
        formatDate(ticket.updatedAt),
      ]),
    ];

    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "support-tickets.csv";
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

    const rows = filteredTickets
      .map(
        (ticket) => `<tr>
          <td>${escapeHtml(ticket.ticketNumber)}</td>
          <td>${escapeHtml(ticket.requesterName)}</td>
          <td>${escapeHtml(REQUESTER_TYPE_LABEL[ticket.requesterType])}</td>
          <td>${escapeHtml(ticket.requesterEmail || "-")}</td>
          <td>${escapeHtml(ticket.requesterPhone || "-")}</td>
          <td>${escapeHtml(ticket.department || "-")}</td>
          <td>${escapeHtml(ticket.subject)}</td>
          <td>${escapeHtml(ticket.priority)}</td>
          <td>${escapeHtml(ticket.status)}</td>
          <td>${escapeHtml(formatDate(ticket.updatedAt))}</td>
        </tr>`
      )
      .join("");

    printable.document.write(`
      <html>
        <head>
          <title>Support Tickets</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h2 { margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; }
            th, td { border: 1px solid #ccc; padding: 8px; text-align: left; }
            th { background: #f4f4f4; }
          </style>
        </head>
        <body>
          <h2>Support Tickets</h2>
          <table>
            <thead>
              <tr>
                <th>Ticket #</th>
                <th>Requester</th>
                <th>Requester Type</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Department</th>
                <th>Subject</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Last Updated</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </body>
      </html>
    `);
    printable.document.close();
    printable.focus();
    printable.print();
  };

  const statusTabs: { key: string; label: string; count: number }[] = [
    { key: "all", label: "All", count: stats.total },
    { key: "open", label: "Awaiting reply", count: stats.open },
    { key: "answered", label: "Answered", count: stats.answered },
    { key: "closed", label: "Closed", count: stats.closed },
  ];

  if (selectedTicketId) {
    return (
      <div style={{ padding: 4 }}>
        <AdminTicketPanel
          ticketId={selectedTicketId}
          canEdit={canEdit}
          onTicketUpdate={handleTicketUpdate}
          onBack={() => {
            setSelectedTicketId("");
            void fetchTickets();
          }}
        />
      </div>
    );
  }

  return (
    <div className={styles.page}>
      {/* ===== Header ===== */}
      <div className={styles.header}>
        <div>
          <h2 className={styles.title}>Hiring &amp; Support Tickets</h2>
          <p className={styles.subtitle}>
            Reply to clinic, doctor and B2B queries, collect hiring fees and close chats when done.
          </p>
        </div>
        <div className={styles.headerActions}>
          <button type="button" className={styles.outlineBtn} onClick={handleDownloadCSV}>
            <FiDownload /> CSV
          </button>
          <button type="button" className={styles.outlineBtn} onClick={handleDownloadPDF}>
            <FiPrinter /> PDF
          </button>
        </div>
      </div>

      {/* ===== Stats ===== */}
      <div className={styles.stats}>
        <button
          type="button"
          className={`${styles.statCard} ${styles.statAlert}`}
          onClick={() => setStatusFilter("open")}
        >
          <span className={styles.statIcon}>
            <FiInbox />
          </span>
          <span className={styles.statText}>
            <strong>{stats.open}</strong>
            <span>Awaiting your reply</span>
          </span>
        </button>
        <button
          type="button"
          className={`${styles.statCard} ${styles.statInfo}`}
          onClick={() => setStatusFilter("answered")}
        >
          <span className={styles.statIcon}>
            <FiMessageCircle />
          </span>
          <span className={styles.statText}>
            <strong>{stats.answered}</strong>
            <span>Answered</span>
          </span>
        </button>
        <button
          type="button"
          className={`${styles.statCard} ${styles.statMuted}`}
          onClick={() => setStatusFilter("closed")}
        >
          <span className={styles.statIcon}>
            <FiCheckCircle />
          </span>
          <span className={styles.statText}>
            <strong>{stats.closed}</strong>
            <span>Closed</span>
          </span>
        </button>
        <div className={`${styles.statCard} ${styles.statSuccess}`}>
          <span className={styles.statIcon}>
            <FiCreditCard />
          </span>
          <span className={styles.statText}>
            <strong>{formatRupees(stats.feesPaid)}</strong>
            <span>
              Hiring fees collected
              {stats.feesDue > 0 && <em> · {formatRupees(stats.feesDue)} due</em>}
            </span>
          </span>
        </div>
      </div>

      {/* ===== Hiring fee setting ===== */}
      <div className={styles.feeSetting}>
        <span className={styles.feeSettingIcon}>₹</span>
        <div className={styles.feeSettingText}>
          <strong>Hiring fee</strong>
          <span>
            Shown to clinics on the last step of a hiring request. Set ₹0 to make every request free.
          </span>
        </div>
        <div className={styles.feeSettingControls}>
          <label className={styles.feeInput}>
            <span>₹</span>
            <input
              type="number"
              min={0}
              step="1"
              value={feeInput}
              onChange={(e) => setFeeInput(e.target.value)}
              disabled={!canEdit}
              aria-label="Hiring fee in rupees"
            />
          </label>
          <label className={styles.switch}>
            <input
              type="checkbox"
              checked={allowFree}
              onChange={(e) => setAllowFree(e.target.checked)}
              disabled={!canEdit}
            />
            <span className={styles.switchTrack} aria-hidden="true" />
            Allow free requests
          </label>
          {canEdit && (
            <button
              type="button"
              className={styles.primaryBtn}
              onClick={handleSaveFee}
              disabled={savingFee || !feeDirty}
            >
              {savingFee ? "Saving..." : feeDirty ? "Save fee" : "Saved"}
            </button>
          )}
        </div>
      </div>

      {/* ===== Toolbar ===== */}
      <div className={styles.toolbar}>
        <div className={styles.tabs} role="tablist">
          {statusTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={statusFilter === tab.key}
              className={`${styles.tab} ${statusFilter === tab.key ? styles.tabActive : ""}`}
              onClick={() => setStatusFilter(tab.key)}
            >
              {tab.label}
              <span className={styles.tabCount}>{tab.count}</span>
            </button>
          ))}
        </div>
        <label className={styles.search}>
          <FiSearch />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket #, subject, name, email or phone"
          />
        </label>
      </div>

      <BulkSelectBar
        endpointPath="support-tickets"
        selectedIds={Array.from(bulkSelection.selectedIds)}
        noun="tickets"
        canDelete={canDelete}
        onClear={bulkSelection.clear}
        onDeleted={(deletedIds) => {
          setTickets((prev) => prev.filter((t) => !deletedIds.includes(t._id)));
          bulkSelection.removeIds(deletedIds);
        }}
      />

      {/* ===== Table ===== */}
      {loading ? (
        <div className={styles.empty}>Loading tickets...</div>
      ) : filteredTickets.length === 0 ? (
        <div className={styles.empty}>
          <FiInbox />
          <strong>No tickets here</strong>
          <span>
            {search ? "Try a different search." : "New hiring requests and queries will show up here."}
          </span>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                {canDelete && (
                  <th className={styles.checkCol}>
                    <input
                      type="checkbox"
                      checked={bulkSelection.isAllSelected}
                      ref={(el) => {
                        if (el) el.indeterminate = bulkSelection.isSomeSelected;
                      }}
                      onChange={bulkSelection.toggleAll}
                      aria-label="Select all tickets on this page"
                    />
                  </th>
                )}
                <th>Ticket</th>
                <th>Requester</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Hiring fee</th>
                <th>Updated</th>
                <th className={styles.actionCol} aria-label="Chat" />
              </tr>
            </thead>
            <tbody>
              {filteredTickets.map((ticket) => {
                const pay = ticket.hiringRequest?.payment;
                const feeStatus = pay?.status || "none";
                return (
                  <tr
                    key={ticket._id}
                    className={ticket.status === "open" ? styles.rowUnread : undefined}
                    onClick={() => setSelectedTicketId(ticket._id)}
                  >
                    {canDelete && (
                      <td className={styles.checkCol} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={bulkSelection.isSelected(ticket._id)}
                          onChange={() => bulkSelection.toggle(ticket._id)}
                          aria-label={`Select ${ticket.ticketNumber}`}
                        />
                      </td>
                    )}
                    <td className={styles.ticketCell}>
                      <span className={styles.ticketNo}>
                        {ticket.ticketNumber}
                        <span className={styles.dept}>{ticket.department || "General"}</span>
                      </span>
                      <span className={styles.subject}>{ticket.subject}</span>
                    </td>
                    <td className={styles.requesterCell}>
                      <span className={styles.requesterName}>
                        {ticket.requesterName}
                        <span className={styles.typeBadge}>
                          {REQUESTER_TYPE_LABEL[ticket.requesterType]}
                        </span>
                      </span>
                      {ticket.requesterEmail && (
                        <span className={styles.contact}>
                          <FiMail /> {ticket.requesterEmail}
                        </span>
                      )}
                      {ticket.requesterPhone && (
                        <span className={styles.contact}>
                          <FiPhone /> {ticket.requesterPhone}
                        </span>
                      )}
                    </td>
                    <td>
                      <span className={`${styles.pill} ${styles[`priority_${ticket.priority}`]}`}>
                        {ticket.priority}
                      </span>
                    </td>
                    <td>
                      <span className={`${styles.pill} ${styles[`status_${ticket.status}`]}`}>
                        {STATUS_LABEL[ticket.status]}
                      </span>
                    </td>
                    <td>
                      {ticket.hiringRequest ? (
                        <span className={`${styles.pill} ${styles[`fee_${feeStatus}`]}`}>
                          {feeStatus === "paid"
                            ? `Paid ${formatRupees(pay?.amount || 0)}`
                            : feeStatus === "requested"
                            ? `Due ${formatRupees(pay?.amount || 0)}`
                            : "Free"}
                        </span>
                      ) : (
                        <span className={styles.muted}>—</span>
                      )}
                    </td>
                    <td className={styles.dateCell}>{formatDate(ticket.updatedAt)}</td>
                    <td className={styles.actionCol}>
                      <button
                        type="button"
                        className={`${styles.chatBtn} ${
                          ticket.status === "closed" ? styles.chatBtnMuted : ""
                        }`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTicketId(ticket._id);
                        }}
                      >
                        <FiMessageCircle />
                        {ticket.status === "open" ? "Reply" : ticket.status === "closed" ? "View" : "Chat"}
                        {ticket.status === "open" && (
                          <span className={styles.dot} aria-label="Awaiting your reply" />
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
