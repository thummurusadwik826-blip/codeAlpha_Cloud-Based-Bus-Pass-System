import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Ticket, Filter } from "lucide-react";
import api from "../services/api";
import TicketCard from "../components/TicketCard";
import LoadingSpinner from "../components/LoadingSpinner";
import toast from "react-hot-toast";

const STATUS_FILTERS = ["ALL", "CONFIRMED", "USED", "CANCELLED", "PENDING", "EXPIRED"];

export default function TicketsPage() {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [confirmCancel, setConfirmCancel] = useState(null);
  const queryClient = useQueryClient();

  const { data: tickets, isLoading } = useQuery({
    queryKey: ["tickets", statusFilter],
    queryFn: () => {
      const params = statusFilter !== "ALL" ? `?status=${statusFilter}` : "";
      return api.get(`/tickets${params}`).then((r) => r.data.data);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (ticketId) => api.delete(`/tickets/${ticketId}`),
    onSuccess: () => {
      toast.success("Ticket cancelled. Refund processing in 5–7 days.");
      queryClient.invalidateQueries(["tickets"]);
      setConfirmCancel(null);
    },
    onError: (err) => toast.error(err.response?.data?.error || "Cancellation failed"),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1>My Tickets</h1>
        <p className="text-slate-500 mt-1">All your bookings with QR codes</p>
      </div>

      {/* Status filter */}
      <div className="flex gap-2 flex-wrap" role="group" aria-label="Filter by status">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={`px-3 py-1.5 rounded-full text-sm font-medium transition-colors ${
              statusFilter === s
                ? "bg-blue-600 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {/* Tickets */}
      {isLoading ? (
        <LoadingSpinner />
      ) : tickets?.length === 0 ? (
        <div className="card text-center py-14 text-slate-400">
          <Ticket className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-lg font-medium">No tickets found</p>
          <p className="text-sm mt-1">
            <a href="/routes" className="text-blue-600">Book your first journey</a>
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tickets?.map((ticket) => (
            <TicketCard
              key={ticket.id}
              ticket={ticket}
              onCancel={setConfirmCancel}
            />
          ))}
        </div>
      )}

      {/* Cancel confirmation modal */}
      {confirmCancel && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4"
          onClick={() => setConfirmCancel(null)}
        >
          <div
            className="bg-white rounded-xl p-6 max-w-sm w-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-bold text-lg mb-2">Cancel this ticket?</h3>
            <p className="text-slate-500 text-sm mb-4">
              You'll receive a refund within 5–7 business days. This cannot be undone.
            </p>
            <div className="flex gap-3">
              <button className="btn-secondary flex-1" onClick={() => setConfirmCancel(null)}>
                Keep it
              </button>
              <button
                className="btn-danger flex-1"
                onClick={() => cancelMutation.mutate(confirmCancel.id)}
                disabled={cancelMutation.isPending}
              >
                {cancelMutation.isPending ? "Cancelling..." : "Yes, cancel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
