import React, { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { MapPin, Calendar, Users, Clock, ArrowRight, QrCode, X } from "lucide-react";
import { format } from "date-fns";

const statusStyles = {
  PENDING:   "bg-yellow-100 text-yellow-700",
  CONFIRMED: "bg-green-100 text-green-700",
  USED:      "bg-slate-100 text-slate-600",
  CANCELLED: "bg-red-100 text-red-600",
  EXPIRED:   "bg-slate-100 text-slate-500",
};

export default function TicketCard({ ticket, onCancel }) {
  const [showQR, setShowQR] = useState(false);

  const canCancel = ["PENDING", "CONFIRMED"].includes(ticket.status);
  const canShowQR = ticket.status === "CONFIRMED" && ticket.qrImage;

  return (
    <>
      <div className="card hover:shadow-md transition-shadow">
        {/* Header */}
        <div className="flex items-start justify-between mb-3">
          <div>
            <h3 className="font-semibold text-slate-900">{ticket.route_name}</h3>
            <div className="flex items-center gap-1 text-sm text-slate-500 mt-1">
              <MapPin className="w-3.5 h-3.5" />
              <span>{ticket.origin}</span>
              <ArrowRight className="w-3 h-3" />
              <span>{ticket.destination}</span>
            </div>
          </div>
          <span className={`badge ${statusStyles[ticket.status] || "bg-slate-100 text-slate-600"}`}>
            {ticket.status}
          </span>
        </div>

        {/* Details */}
        <div className="grid grid-cols-2 gap-3 text-sm py-3 border-y border-slate-100 my-3">
          <div className="flex items-center gap-2 text-slate-600">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span>{format(new Date(ticket.journey_date), "dd MMM yyyy")}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-600">
            <Clock className="w-4 h-4 text-slate-400" />
            <span>{ticket.departure_time}</span>
          </div>
          <div className="flex items-center gap-2 text-slate-600">
            <Users className="w-4 h-4 text-slate-400" />
            <span>{ticket.seat_count} seat{ticket.seat_count > 1 ? "s" : ""}</span>
          </div>
          <div className="text-right">
            <span className="font-bold text-blue-600">
              £{parseFloat(ticket.total_price).toFixed(2)}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 mt-3">
          {canShowQR && (
            <button
              onClick={() => setShowQR(true)}
              className="btn-primary text-sm flex-1"
              aria-label="Show QR code"
            >
              <QrCode className="w-4 h-4" />
              Show QR
            </button>
          )}
          {canCancel && (
            <button
              onClick={() => onCancel?.(ticket)}
              className="btn-secondary text-sm flex-1"
              aria-label="Cancel ticket"
            >
              Cancel
            </button>
          )}
          <p className="text-xs text-slate-400 self-center ml-auto">
            #{ticket.id?.slice(0, 8).toUpperCase()}
          </p>
        </div>
      </div>

      {/* QR Modal */}
      {showQR && (
        <div
          className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4"
          onClick={() => setShowQR(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Ticket QR code"
        >
          <div
            className="bg-white rounded-2xl p-8 max-w-sm w-full text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-bold text-lg">Your Ticket</h2>
              <button onClick={() => setShowQR(false)} aria-label="Close QR modal">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <p className="text-sm text-slate-500 mb-4">{ticket.route_name}</p>
            <div className="flex justify-center mb-4">
              <img
                src={ticket.qrImage}
                alt="Ticket QR code — show to driver"
                className="w-56 h-56 rounded-lg"
              />
            </div>
            <p className="text-xs text-slate-400">
              Show this QR code to the driver. Valid for one boarding only.
            </p>
            <p className="text-xs font-mono text-slate-500 mt-2">
              #{ticket.id?.slice(0, 8).toUpperCase()}
            </p>
          </div>
        </div>
      )}
    </>
  );
}
