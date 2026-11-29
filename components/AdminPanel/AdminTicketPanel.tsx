"use client";

import React, { useEffect, useState } from "react";
import Cookies from "js-cookie";
import { API_URL } from "@/config/api";
import { useConfirm } from "@/context/ConfirmContext";
import { fetchHiringSettings, formatRupees } from "@/lib/hiringPayment";
import { useToast } from "@/context/ToastContext";
import TicketThread, { Ticket } from "@/components/tickets/TicketThread";

type AdminTicketPanelProps = {
  ticketId: string;
  canEdit?: boolean;
  onBack?: () => void;
  onTicketUpdate?: (ticket: Ticket) => void;
  showHiringDetails?: boolean;
};

export default function AdminTicketPanel({
  ticketId,
  canEdit = true,
  onBack,
  onTicketUpdate,
  showHiringDetails = true,
}: AdminTicketPanelProps) {
  const toast = useToast();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(true);
  const [replying, setReplying] = useState(false);
  const [feeBusy, setFeeBusy] = useState(false);
  const [defaultFee, setDefaultFee] = useState(0);
  const confirm = useConfirm();

  useEffect(() => {
    fetchHiringSettings()
      .then((s) => setDefaultFee(s.hiringFee))
      .catch(() => undefined);
  }, []);

  const adminHeaders = (): Record<string, string> => {
    const token = Cookies.get("token");
    return token
      ? { "Content-Type": "application/json", Authorization: `Bearer ${token}` }
      : { "Content-Type": "application/json" };
  };

  const callFeeEndpoint = async (action: "request" | "cancel", body: Record<string, unknown>) => {
    const requestId = ticket?.hiringRequest?._id;
    if (!ticket || !requestId || !canEdit) return;
    try {
      setFeeBusy(true);
      const res = await fetch(`${API_URL}/hiring-requests/${requestId}/payment/${action}`, {
        method: "POST",
        headers: adminHeaders(),
        body: JSON.stringify({ ...body, ticketId: ticket._id }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Something went wrong");
      if (data.ticket) {
        setTicket(data.ticket);
        onTicketUpdate?.(data.ticket);
      } else {
        await fetchTicket();
      }
      toast.success(action === "request" ? "Payment request sent to the requester" : "Payment request withdrawn");
    } catch (err: any) {
      toast.error(err.message || "Something went wrong");
    } finally {
      setFeeBusy(false);
    }
  };

  const handleRequestFee = (amount: number, note: string) =>
    callFeeEndpoint("request", { amount, note });

  const handleWithdrawFee = async () => {
    const amount = ticket?.hiringRequest?.payment?.amount || 0;
    const ok = await confirm(`Withdraw the ${formatRupees(amount)} payment request?`, {
      title: "Withdraw payment request",
      confirmLabel: "Withdraw",
      danger: true,
    });
    if (ok) await callFeeEndpoint("cancel", {});
  };

  const fetchTicket = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/support-tickets/${ticketId}`);
      const data = await res.json();
      if (res.ok) setTicket(data);
    } catch (err) {
      console.error("Failed to fetch ticket:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchTicket();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketId]);

  const handleReply = async (message: string, files: File[]) => {
    if (!ticket || !canEdit) return;

    try {
      setReplying(true);
      const formData = new FormData();
      formData.append("message", message);
      formData.append("senderName", "Support Team");
      files.forEach((file) => formData.append("attachments", file));

      const res = await fetch(`${API_URL}/support-tickets/${ticket._id}/reply`, {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Failed to send reply");

      setTicket(data.ticket);
      onTicketUpdate?.(data.ticket);
      toast.success("Reply sent");
    } catch (err: any) {
      toast.error(err.message || "Failed to send reply");
    } finally {
      setReplying(false);
    }
  };

  const handleStatusChange = async (status: Ticket["status"]) => {
    if (!ticket || !canEdit) return;

    try {
      const res = await fetch(`${API_URL}/support-tickets/${ticket._id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.message || "Failed to update status");

      setTicket(data.ticket);
      onTicketUpdate?.(data.ticket);
      toast.success(`Ticket marked as ${status}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to update status");
    }
  };

  if (loading || !ticket) {
    return <p>Loading ticket...</p>;
  }

  return (
    <TicketThread
      ticket={ticket}
      viewerRole="admin"
      onReply={handleReply}
      onStatusChange={canEdit ? handleStatusChange : undefined}
      replying={replying}
      onBack={onBack}
      showHiringDetails={showHiringDetails}
      feeBusy={feeBusy}
      defaultFeeAmount={defaultFee}
      onRequestFee={canEdit ? handleRequestFee : undefined}
      onWithdrawFee={canEdit ? handleWithdrawFee : undefined}
    />
  );
}
