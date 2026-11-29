"use client";

import React, { useMemo, useState } from "react";
import {
  FiCalendar,
  FiCheckCircle,
  FiCreditCard,
  FiFolder,
  FiPaperclip,
  FiRefreshCw,
  FiSend,
  FiUser,
  FiXCircle,
} from "react-icons/fi";
import { resolveMediaUrl } from "@/lib/media";
import styles from "@/styles/supportTicket.module.css";
import HiringDetailsCard from "./HiringDetailsCard";
import HiringFeeCard from "./HiringFeeCard";
import { HiringPayment, formatRupees } from "@/lib/hiringPayment";

export type TicketMessage = {
  kind?: "message" | "payment_request" | "payment_cancelled" | "payment_received";
  amount?: number;
  senderType: "requester" | "admin";
  senderName?: string;
  message: string;
  attachments?: { url: string; name: string }[];
  createdAt?: string;
};

export type TicketHiringDetails = {
  roleRequired?: string;
  jobType?: string;
  teamMembersRequired?: number;
  experienceRequired?: string;
  location?: string;
  salaryRange?: string;
  requiredSkills?: string;
  additionalInfo?: string;
};

export type Ticket = {
  _id: string;
  ticketNumber: string;
  requesterType: "clinic" | "doctor" | "b2buser";
  requesterName: string;
  requesterEmail?: string;
  requesterPhone?: string;
  department: string;
  subject: string;
  priority: "low" | "medium" | "high";
  status: "open" | "answered" | "closed";
  hiringDetails?: TicketHiringDetails;
  hiringRequestId?: string;
  // Fee status of the linked hiring request (added by the API).
  hiringRequest?: {
    _id: string;
    requestNumber: string;
    requestType?: "paid" | "free";
    payment: HiringPayment;
  };
  messages: TicketMessage[];
  createdAt?: string;
  updatedAt?: string;
};

const REQUESTER_TYPE_LABEL: Record<Ticket["requesterType"], string> = {
  clinic: "Clinic",
  doctor: "Doctor",
  b2buser: "B2B User",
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

const getInitials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "?";

interface TicketThreadProps {
  ticket: Ticket;
  viewerRole: "requester" | "admin";
  onReply: (message: string, files: File[]) => Promise<void> | void;
  onStatusChange?: (status: Ticket["status"]) => Promise<void> | void;
  replying?: boolean;
  onBack?: () => void;
  // Hidden when this thread is embedded under a hiring-request detail
  // page that already renders the same hiring details above it.
  showHiringDetails?: boolean;
  // Hiring fee actions (only shown when the ticket is linked to a request).
  feeBusy?: boolean;
  defaultFeeAmount?: number;
  onPayFee?: () => void;
  onRequestFee?: (amount: number, note: string) => void;
  onWithdrawFee?: () => void;
}

export default function TicketThread({
  ticket,
  viewerRole,
  onReply,
  onStatusChange,
  replying = false,
  onBack,
  showHiringDetails = true,
  feeBusy = false,
  defaultFeeAmount = 0,
  onPayFee,
  onRequestFee,
  onWithdrawFee,
}: TicketThreadProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [files, setFiles] = useState<File[]>([]);

  const messagesNewestFirst = useMemo(
    () => [...(ticket.messages || [])].reverse(),
    [ticket.messages]
  );

  const isClosed = ticket.status === "closed";
  const isAdmin = viewerRole === "admin";
  const hasAdminReply = (ticket.messages || []).some((m) => m.senderType === "admin");
  // Requesters (clinic/doctor/B2B) can only continue the chat once the team
  // has replied, and never on a closed ticket. Only admin closes/reopens.
  const canReply = isAdmin || (!isClosed && hasAdminReply);
  const canChangeStatus = isAdmin && !!onStatusChange;
  const feePayment = ticket.hiringRequest?.payment;
  const feeDue = feePayment?.status === "requested";
  // Only the newest payment request in the chat carries a live Pay button.
  const lastPaymentRequestIndex = useMemo(() => {
    const list = ticket.messages || [];
    for (let i = list.length - 1; i >= 0; i -= 1) {
      if (list[i].kind === "payment_request") return i;
    }
    return -1;
  }, [ticket.messages]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFiles(Array.from(e.target.files || []));
  };

  const handleSubmitReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() && files.length === 0) return;
    await onReply(message.trim(), files);
    setMessage("");
    setFiles([]);
    setReplyOpen(false);
  };

  const statusBadgeClass =
    ticket.status === "closed"
      ? styles.statusClosed
      : ticket.status === "answered"
      ? styles.statusAnswered
      : styles.statusOpen;

  const priorityBadgeClass =
    ticket.priority === "high"
      ? styles.priorityHigh
      : ticket.priority === "low"
      ? styles.priorityLow
      : styles.priorityMedium;

  return (
    <div className={styles.wrap}>
      {onBack && (
        <button type="button" className={styles.backLink} onClick={onBack}>
          ← Back to tickets
        </button>
      )}

      {/* ============ HEADER BANNER ============ */}
      <div className={styles.headerBanner}>
        <div>
          <p className={styles.breadcrumb}>Support &gt; Tickets &gt; {ticket.ticketNumber}</p>
          <h1 className={styles.title}>{ticket.subject}</h1>
          <span className={styles.ticketNumberTag}>{ticket.ticketNumber}</span>
        </div>
        <div className={styles.headerBadges}>
          <span className={`${styles.badge} ${styles.badgeLg} ${statusBadgeClass}`}>
            {ticket.status}
          </span>
          <span className={`${styles.badge} ${styles.badgeLg} ${priorityBadgeClass}`}>
            {ticket.priority} priority
          </span>
        </div>
      </div>

      {/* ============ HIRING REQUEST DETAILS ============ */}
      {showHiringDetails && ticket.hiringDetails && (
        <HiringDetailsCard details={ticket.hiringDetails} />
      )}

      <div className={styles.layout}>
        {/* ============ SIDEBAR ============ */}
        <aside className={styles.sidebar}>
          <div className={styles.sidebarCard}>
            <h4>Ticket Information</h4>

            <div className={styles.sidebarRow}>
              <span>
                <FiUser /> Requestor
              </span>
              <strong>
                {ticket.requesterName}
                <span className={styles.roleBadgeOwner}>
                  {REQUESTER_TYPE_LABEL[ticket.requesterType]}
                </span>
              </strong>
            </div>

            <div className={styles.sidebarRow}>
              <span>
                <FiFolder /> Department
              </span>
              <strong>{ticket.department}</strong>
            </div>

            <div className={styles.sidebarRow}>
              <span>
                <FiCalendar /> Submitted
              </span>
              <strong>{formatDate(ticket.createdAt)}</strong>
            </div>

            <div className={styles.sidebarRow}>
              <span>
                <FiRefreshCw /> Last Updated
              </span>
              <strong>{formatDate(ticket.updatedAt)}</strong>
            </div>

            {(canReply || canChangeStatus) && (
              <div className={styles.sidebarActions}>
                {canReply && (
                  <button
                    type="button"
                    className={styles.replyActionBtn}
                    onClick={() => setReplyOpen((prev) => !prev)}
                  >
                    <FiSend /> Reply
                  </button>
                )}
                {canChangeStatus && (
                  <button
                    type="button"
                    className={styles.closedActionBtn}
                    onClick={() => onStatusChange?.(isClosed ? "open" : "closed")}
                  >
                    <FiXCircle /> {isClosed ? "Reopen chat" : "Close chat"}
                  </button>
                )}
              </div>
            )}
          </div>

          {ticket.hiringRequest && (
            <HiringFeeCard
              payment={ticket.hiringRequest.payment}
              requestType={ticket.hiringRequest.requestType}
              viewerRole={viewerRole}
              defaultAmount={defaultFeeAmount}
              busy={feeBusy}
              onPay={onPayFee}
              onRequest={onRequestFee}
              onWithdraw={onWithdrawFee}
            />
          )}
        </aside>

        {/* ============ MAIN ============ */}
        <div className={styles.main}>
          {isClosed && (
            <div className={styles.closedBanner}>
              {isAdmin
                ? "This chat is closed. Replying or reopening will make it active again for the requester."
                : "This chat has been closed by our team. You can raise a new ticket if you need more help."}
            </div>
          )}

          {!isAdmin && !isClosed && !hasAdminReply && (
            <div className={styles.waitingBanner}>
              We've received your request. Our team will reply here soon — you'll be able to
              continue the conversation once they respond.
            </div>
          )}

          {canReply && (
          <div className={styles.replyPanel}>
            <button
              type="button"
              className={styles.replyToggle}
              onClick={() => setReplyOpen((prev) => !prev)}
            >
              <FiSend /> Reply {replyOpen ? "−" : "+"}
            </button>

            {replyOpen && (
              <form className={styles.replyForm} onSubmit={handleSubmitReply}>
                <textarea
                  className={styles.replyTextarea}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Type your message..."
                  autoFocus
                />
                <div className={styles.replyFormFooter}>
                  <label className={styles.attachLabel}>
                    <FiPaperclip />
                    {files.length > 0 ? `${files.length} file(s) selected` : "Attach files"}
                    <input type="file" multiple hidden onChange={handleFileChange} />
                  </label>
                  <button type="submit" className={styles.sendBtn} disabled={replying}>
                    {replying ? "Sending..." : "Send Reply"}
                  </button>
                </div>
              </form>
            )}
          </div>
          )}

          <div className={styles.messages}>
            {messagesNewestFirst.map((msg, index) => {
              const isRequester = msg.senderType === "requester";
              const originalIndex = (ticket.messages || []).length - 1 - index;
              if (msg.kind && msg.kind !== "message") {
                const isRequest = msg.kind === "payment_request";
                const isReceived = msg.kind === "payment_received";
                const showPay =
                  isRequest &&
                  !isAdmin &&
                  feeDue &&
                  originalIndex === lastPaymentRequestIndex &&
                  !!onPayFee;
                return (
                  <div
                    key={index}
                    className={`${styles.paymentMsg} ${
                      isReceived
                        ? styles.paymentMsgPaid
                        : isRequest
                        ? styles.paymentMsgRequest
                        : styles.paymentMsgMuted
                    }`}
                  >
                    <span className={styles.paymentMsgIcon}>
                      {isReceived ? <FiCheckCircle /> : <FiCreditCard />}
                    </span>
                    <div className={styles.paymentMsgBody}>
                      <div className={styles.paymentMsgTop}>
                        <strong>
                          {isReceived
                            ? `Payment received · ${formatRupees(msg.amount || 0)}`
                            : isRequest
                            ? `Payment requested · ${formatRupees(msg.amount || 0)}`
                            : `Payment request withdrawn`}
                        </strong>
                        <span className={styles.messageTime}>{formatDate(msg.createdAt)}</span>
                      </div>
                      {msg.message && <p>{msg.message}</p>}
                      {showPay && (
                        <button
                          type="button"
                          className={styles.feePayBtn}
                          onClick={onPayFee}
                          disabled={feeBusy}
                        >
                          <FiCreditCard />{" "}
                          {feeBusy ? "Opening payment..." : `Pay ${formatRupees(feePayment?.amount || 0)}`}
                        </button>
                      )}
                      {isRequest && feePayment?.status === "paid" && originalIndex === lastPaymentRequestIndex && (
                        <span className={styles.paymentMsgDone}>
                          <FiCheckCircle /> Paid
                        </span>
                      )}
                    </div>
                  </div>
                );
              }
              return (
                <div
                  key={index}
                  className={`${styles.messageCard} ${
                    isRequester ? styles.messageCardRequester : styles.messageCardAdmin
                  }`}
                >
                  <div className={styles.messageHeader}>
                    <span
                      className={`${styles.messageAvatar} ${
                        isRequester ? styles.messageAvatarRequester : styles.messageAvatarAdmin
                      }`}
                    >
                      {isRequester ? getInitials(msg.senderName || "U") : <FiUser />}
                    </span>
                    <div className={styles.messageMeta}>
                      <span className={styles.messageSender}>
                        {msg.senderName || (isRequester ? "Requester" : "Support Team")}
                        <span
                          className={
                            isRequester ? styles.roleBadgeOwner : styles.roleBadgeOperator
                          }
                        >
                          {isRequester ? "Owner" : "Operator"}
                        </span>
                      </span>
                      <span className={styles.messageSub}>{isRequester ? "Owner" : "Staff"}</span>
                    </div>
                    <span className={styles.messageTime}>{formatDate(msg.createdAt)}</span>
                  </div>

                  {msg.message && <p className={styles.messageBody}>{msg.message}</p>}

                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className={styles.attachmentsRow}>
                      <span>Attachments ({msg.attachments.length})</span>
                      <div>
                        {msg.attachments.map((att, attIndex) => (
                          <a
                            key={attIndex}
                            href={resolveMediaUrl(att.url) || att.url}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {att.name || `Attachment ${attIndex + 1}`}
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {messagesNewestFirst.length === 0 && (
              <p className={styles.emptyMessages}>No messages yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
