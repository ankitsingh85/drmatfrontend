"use client";

import React, { useEffect, useMemo, useState } from "react";
import Cookies from "js-cookie";
import { API_URL } from "@/config/api";
import { useToast } from "@/context/ToastContext";
import { FiSearch, FiEye, FiTrash2, FiPhone, FiMail, FiPackage, FiBookOpen, FiInbox, FiClock, FiCheckCircle } from "react-icons/fi";
import { FaWhatsapp } from "react-icons/fa";

type Enquiry = {
  _id: string;
  enquiryCode: string;
  type: "bulkPurchase" | "coursesTraining";
  name: string;
  phone: string;
  email?: string;
  clinicName?: string;
  city?: string;
  requirement: string;
  quantity?: string;
  requesterRole?: string;
  status: "new" | "in-progress" | "closed";
  adminNotes?: string;
  createdAt?: string;
};

const TYPE_LABEL: Record<Enquiry["type"], string> = {
  bulkPurchase: "Bulk Purchase",
  coursesTraining: "Courses & Training",
};
const ROLE_LABEL: Record<string, string> = { clinic: "Clinic", doctor: "Doctor", b2buser: "B2B User" };
const STATUS_LABEL: Record<Enquiry["status"], string> = {
  new: "New",
  "in-progress": "In progress",
  closed: "Closed",
};
const STATUS_COLOR: Record<Enquiry["status"], { bg: string; fg: string }> = {
  new: { bg: "#fee2e2", fg: "#b91c1c" },
  "in-progress": { bg: "#fef3c7", fg: "#92400e" },
  closed: { bg: "#dcfce7", fg: "#166534" },
};

const authHeader = (): Record<string, string> => {
  const token = Cookies.get("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const fmt = (v?: string) => (v ? new Date(v).toLocaleString("en-IN") : "-");

type Props = { canEdit?: boolean; canDelete?: boolean };

export default function ListOfB2BEnquiries({ canEdit = true, canDelete = true }: Props) {
  const toast = useToast();
  const [rows, setRows] = useState<Enquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<Enquiry | null>(null);
  const [notes, setNotes] = useState("");

  const load = async () => {
    try {
      const res = await fetch(`${API_URL}/b2b-enquiries`, { headers: authHeader() });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Failed to load enquiries");
      setRows(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to load enquiries");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (typeFilter !== "all" && r.type !== typeFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      return [r.enquiryCode, r.name, r.phone, r.email, r.clinicName, r.city, r.requirement]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [rows, search, typeFilter, statusFilter]);

  const newCount = rows.filter((r) => r.status === "new").length;

  const update = async (row: Enquiry, patch: Partial<Pick<Enquiry, "status" | "adminNotes">>) => {
    try {
      const res = await fetch(`${API_URL}/b2b-enquiries/${row._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify(patch),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.message || "Failed to update enquiry");
      setRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, ...data } : r)));
      setSelected((prev) => (prev && prev._id === row._id ? { ...prev, ...data } : prev));
      toast.success("Enquiry updated");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update enquiry");
    }
  };

  const remove = async (row: Enquiry) => {
    if (!window.confirm(`Delete enquiry ${row.enquiryCode}?`)) return;
    try {
      const res = await fetch(`${API_URL}/b2b-enquiries/${row._id}`, {
        method: "DELETE",
        headers: authHeader(),
      });
      if (!res.ok) throw new Error("Failed to delete enquiry");
      setRows((prev) => prev.filter((r) => r._id !== row._id));
      setSelected(null);
      toast.success("Enquiry deleted");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete enquiry");
    }
  };

  const counts = {
    all: rows.length,
    new: rows.filter((r) => r.status === "new").length,
    "in-progress": rows.filter((r) => r.status === "in-progress").length,
    closed: rows.filter((r) => r.status === "closed").length,
  };

  const timeAgo = (v?: string) => {
    if (!v) return "";
    const mins = Math.floor((Date.now() - new Date(v).getTime()) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} hr ago`;
    const days = Math.floor(hrs / 24);
    return days < 30 ? `${days} day${days > 1 ? "s" : ""} ago` : "";
  };

  const initials = (name: string) =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";

  const statCards = [
    { key: "all", label: "Total enquiries", icon: <FiInbox />, color: "#0d5d8f", bg: "#e0f2fe" },
    { key: "new", label: "New", icon: <FiClock />, color: "#b91c1c", bg: "#fee2e2" },
    { key: "in-progress", label: "In progress", icon: <FiPackage />, color: "#92400e", bg: "#fef3c7" },
    { key: "closed", label: "Closed", icon: <FiCheckCircle />, color: "#166534", bg: "#dcfce7" },
  ] as const;

  const th: React.CSSProperties = {
    padding: "14px 16px", textAlign: "left", whiteSpace: "nowrap", color: "#475569",
    fontSize: 12, fontWeight: 700, letterSpacing: 0.6, textTransform: "uppercase",
    background: "#f8fafc", borderBottom: "1px solid #e2e8f0",
  };
  const td: React.CSSProperties = { padding: "16px", borderTop: "1px solid #eef2f7", fontSize: 14, verticalAlign: "middle" };
  const iconBtn = (bg: string, fg: string): React.CSSProperties => ({
    width: 34, height: 34, borderRadius: 10, border: 0, background: bg, color: fg, cursor: "pointer",
    display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 16, textDecoration: "none",
  });
  const typeBadge = (type: Enquiry["type"]) =>
    type === "bulkPurchase"
      ? { icon: <FiPackage />, bg: "#ffedd5", fg: "#c2410c" }
      : { icon: <FiBookOpen />, bg: "#ede9fe", fg: "#6d28d9" };

  return (
    <div style={{ padding: 8 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", marginBottom: 4 }}>
        <h1 style={{ margin: 0, fontSize: 28 }}>B2B Enquiries</h1>
        {counts.new > 0 && (
          <span style={{ background: "#ef4444", color: "#fff", borderRadius: 999, fontSize: 13, fontWeight: 700, padding: "3px 12px" }}>
            {counts.new} new
          </span>
        )}
      </div>
      <p style={{ margin: "0 0 18px", color: "#64748b", fontSize: 14 }}>
        Bulk purchase and courses &amp; training enquiries raised by clinics, doctors and B2B users.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 14, marginBottom: 18 }}>
        {statCards.map((c) => {
          const active = statusFilter === c.key || (c.key === "all" && statusFilter === "all");
          return (
            <button
              key={c.key}
              type="button"
              onClick={() => setStatusFilter(c.key)}
              style={{
                display: "flex", alignItems: "center", gap: 14, textAlign: "left", cursor: "pointer",
                background: "#fff", borderRadius: 16, padding: "14px 16px",
                border: active ? `2px solid ${c.color}` : "2px solid transparent",
                boxShadow: "0 4px 16px rgba(15,23,42,.07)",
              }}
            >
              <span style={{ width: 44, height: 44, borderRadius: 12, background: c.bg, color: c.color, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>
                {c.icon}
              </span>
              <span>
                <span style={{ display: "block", fontSize: 24, fontWeight: 800, color: "#0f172a", lineHeight: 1.1 }}>{counts[c.key]}</span>
                <span style={{ fontSize: 13, color: "#64748b" }}>{c.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ position: "relative", flex: "1 1 280px" }}>
          <FiSearch style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)", color: "#94a3b8" }} />
          <input
            placeholder="Search name, phone, code, requirement..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: "100%", boxSizing: "border-box", padding: "11px 14px 11px 40px", borderRadius: 12, border: "1px solid #dbe3ee", background: "#fff", fontSize: 14 }}
          />
        </div>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ padding: "11px 14px", borderRadius: 12, border: "1px solid #dbe3ee", background: "#fff", fontSize: 14 }}>
          <option value="all">All types</option>
          <option value="bulkPurchase">Bulk Purchase</option>
          <option value="coursesTraining">Courses &amp; Training</option>
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: "11px 14px", borderRadius: 12, border: "1px solid #dbe3ee", background: "#fff", fontSize: 14 }}>
          <option value="all">All statuses</option>
          <option value="new">New</option>
          <option value="in-progress">In progress</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {loading ? (
        <p>Loading enquiries...</p>
      ) : filtered.length === 0 ? (
        <div style={{ background: "#fff", borderRadius: 18, padding: "48px 16px", textAlign: "center", boxShadow: "0 4px 16px rgba(15,23,42,.07)", color: "#64748b" }}>
          <div style={{ fontSize: 40 }}>📭</div>
          <h3 style={{ margin: "6px 0 2px", color: "#0f172a" }}>No enquiries found</h3>
          <p style={{ margin: 0 }}>Try a different filter or search.</p>
        </div>
      ) : (
        <div style={{ overflowX: "auto", background: "#fff", borderRadius: 18, boxShadow: "0 6px 22px rgba(15,23,42,.08)" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 980 }}>
            <thead>
              <tr>
                {["Enquiry", "Type", "From", "Contact", "Requirement", "Status", "Actions"].map((h) => (
                  <th key={h} style={th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const tb = typeBadge(r.type);
                const waNumber = `91${r.phone.replace(/\D/g, "").slice(-10)}`;
                return (
                  <tr key={r._id} style={{ background: r.status === "new" ? "#fffdf5" : undefined }}>
                    <td style={td}>
                      <span style={{ display: "inline-block", background: "#e0f2fe", color: "#0d5d8f", fontWeight: 800, fontSize: 12, padding: "3px 10px", borderRadius: 8 }}>
                        {r.enquiryCode}
                      </span>
                      <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>{fmt(r.createdAt)}</div>
                      {timeAgo(r.createdAt) && <div style={{ fontSize: 11, color: "#94a3b8" }}>{timeAgo(r.createdAt)}</div>}
                    </td>
                    <td style={td}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, background: tb.bg, color: tb.fg, fontWeight: 700, fontSize: 13, padding: "5px 12px", borderRadius: 999, whiteSpace: "nowrap" }}>
                        {tb.icon} {TYPE_LABEL[r.type]}
                      </span>
                    </td>
                    <td style={td}>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span style={{ width: 38, height: 38, borderRadius: "50%", background: "linear-gradient(135deg,#0d5d8f,#14b8a6)", color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 14, flexShrink: 0 }}>
                          {initials(r.name)}
                        </span>
                        <span>
                          <span style={{ display: "block", fontWeight: 700, color: "#0f172a" }}>{r.name}</span>
                          <span style={{ fontSize: 12, color: "#64748b" }}>
                            {ROLE_LABEL[r.requesterRole || ""] || r.requesterRole || "Visitor"}
                            {r.clinicName ? ` · ${r.clinicName}` : ""}
                            {r.city ? ` · ${r.city}` : ""}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td style={td}>
                      <div style={{ fontWeight: 600 }}>{r.phone}</div>
                      <div style={{ fontSize: 12, color: "#64748b" }}>{r.email}</div>
                    </td>
                    <td style={{ ...td, maxWidth: 300 }}>
                      <div style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", color: "#334155" }}>
                        {r.requirement}
                      </div>
                      {r.quantity && <div style={{ fontSize: 12, color: "#64748b", marginTop: 3 }}>Qty / people: {r.quantity}</div>}
                    </td>
                    <td style={td}>
                      {canEdit ? (
                        <select
                          value={r.status}
                          onChange={(e) => update(r, { status: e.target.value as Enquiry["status"] })}
                          style={{ padding: "6px 10px", borderRadius: 999, border: 0, fontWeight: 700, fontSize: 13, cursor: "pointer", background: STATUS_COLOR[r.status].bg, color: STATUS_COLOR[r.status].fg }}
                        >
                          {(Object.keys(STATUS_LABEL) as Enquiry["status"][]).map((st) => (
                            <option key={st} value={st}>{STATUS_LABEL[st]}</option>
                          ))}
                        </select>
                      ) : (
                        <span style={{ background: STATUS_COLOR[r.status].bg, color: STATUS_COLOR[r.status].fg, padding: "5px 12px", borderRadius: 999, fontWeight: 700, fontSize: 13 }}>
                          {STATUS_LABEL[r.status]}
                        </span>
                      )}
                    </td>
                    <td style={td}>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button type="button" title="View details" onClick={() => { setSelected(r); setNotes(r.adminNotes || ""); }} style={iconBtn("#e0f2fe", "#0d5d8f")}>
                          <FiEye />
                        </button>
                        <a href={`tel:${r.phone}`} title="Call" style={iconBtn("#dcfce7", "#166534")}><FiPhone /></a>
                        <a href={`https://wa.me/${waNumber}`} target="_blank" rel="noreferrer" title="WhatsApp" style={iconBtn("#d1fae5", "#059669")}>
                          <FaWhatsapp />
                        </a>
                        {r.email && <a href={`mailto:${r.email}`} title="Email" style={iconBtn("#fef3c7", "#b45309")}><FiMail /></a>}
                        {canDelete && (
                          <button type="button" title="Delete" onClick={() => remove(r)} style={iconBtn("#fee2e2", "#b91c1c")}>
                            <FiTrash2 />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {selected && (
        <div
          onClick={() => setSelected(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: 18, padding: 24, width: "100%", maxWidth: 640, maxHeight: "88vh", overflowY: "auto" }}
          >
            <h2 style={{ margin: "0 0 2px" }}>{selected.enquiryCode}</h2>
            <p style={{ margin: "0 0 14px", color: "#64748b" }}>
              {TYPE_LABEL[selected.type]} · {fmt(selected.createdAt)}
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 18px", fontSize: 14 }}>
              <div><strong>Name:</strong> {selected.name}</div>
              <div><strong>Role:</strong> {ROLE_LABEL[selected.requesterRole || ""] || selected.requesterRole || "-"}</div>
              <div><strong>Phone:</strong> <a href={`tel:${selected.phone}`}>{selected.phone}</a></div>
              <div><strong>Email:</strong> {selected.email ? <a href={`mailto:${selected.email}`}>{selected.email}</a> : "-"}</div>
              <div><strong>Clinic / Business:</strong> {selected.clinicName || "-"}</div>
              <div><strong>City:</strong> {selected.city || "-"}</div>
              <div><strong>Quantity / Details:</strong> {selected.quantity || "-"}</div>
            </div>
            <h4 style={{ margin: "16px 0 6px" }}>Requirement</h4>
            <p style={{ margin: 0, whiteSpace: "pre-wrap", background: "#f8fafc", padding: 12, borderRadius: 10 }}>{selected.requirement}</p>
            {canEdit && (
              <>
                <h4 style={{ margin: "16px 0 6px" }}>Admin notes</h4>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  style={{ width: "100%", padding: 10, borderRadius: 10, border: "1px solid #cbd5e1" }}
                />
              </>
            )}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
              <button type="button" onClick={() => setSelected(null)} style={{ padding: "8px 16px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", cursor: "pointer" }}>
                Close
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => update(selected, { adminNotes: notes })}
                  style={{ padding: "8px 16px", borderRadius: 8, border: 0, background: "#16a34a", color: "#fff", fontWeight: 700, cursor: "pointer" }}
                >
                  Save notes
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
