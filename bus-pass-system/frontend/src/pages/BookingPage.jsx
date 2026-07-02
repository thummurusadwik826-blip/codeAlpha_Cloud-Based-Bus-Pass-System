import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery, useMutation } from "@tanstack/react-query";
import { MapPin, Calendar, Users, Clock, ArrowRight, Tag, AlertCircle } from "lucide-react";
import { format, addDays } from "date-fns";
import api from "../services/api";
import LoadingSpinner from "../components/LoadingSpinner";
import toast from "react-hot-toast";

export default function BookingPage() {
  const { routeId } = useParams();
  const navigate = useNavigate();

  const [selectedScheduleId, setSelectedScheduleId] = useState(null);
  const [journeyDate, setJourneyDate] = useState(format(addDays(new Date(), 1), "yyyy-MM-dd"));
  const [seatCount, setSeatCount] = useState(1);
  const [discountCode, setDiscountCode] = useState("");
  const [pricingData, setPricingData] = useState(null);

  const { data: route, isLoading } = useQuery({
    queryKey: ["route", routeId],
    queryFn: () => api.get(`/routes/${routeId}`).then((r) => r.data.data),
  });

  // Seat availability
  const { data: seats } = useQuery({
    queryKey: ["seats", routeId, selectedScheduleId, journeyDate],
    queryFn: () =>
      api.get(`/routes/${routeId}/seats?scheduleId=${selectedScheduleId}&date=${journeyDate}`)
        .then((r) => r.data.data),
    enabled: !!selectedScheduleId && !!journeyDate,
    refetchInterval: 30000, // refresh every 30s
  });

  // Get server-side price preview
  const priceMutation = useMutation({
    mutationFn: () =>
      api.post("/payments/intent", {
        type: "TICKET",
        routeId: parseInt(routeId),
        scheduleId: parseInt(selectedScheduleId),
        journeyDate,
        seatCount,
        discountCode: discountCode || undefined,
      }),
    onSuccess: (res) => {
      setPricingData(res.data.data);
      toast.success("Price calculated.");
    },
    onError: (err) => toast.error(err.response?.data?.error || "Could not calculate price"),
  });

  const bookMutation = useMutation({
    mutationFn: (paymentIntentId) =>
      api.post("/tickets/book", {
        routeId: parseInt(routeId),
        scheduleId: parseInt(selectedScheduleId),
        journeyDate,
        seatCount,
        discountCode: discountCode || undefined,
        paymentIntentId,
      }),
    onSuccess: (res) => {
      toast.success("Ticket booked! Redirecting to payment...");
      navigate("/payment", {
        state: {
          ticketId: res.data.data.ticketId,
          clientSecret: pricingData?.clientSecret,
          amount: pricingData?.amount,
        },
      });
    },
    onError: (err) => toast.error(err.response?.data?.error || "Booking failed"),
  });

  if (isLoading) return <LoadingSpinner />;
  if (!route) return <div className="card text-red-500">Route not found.</div>;

  const minDate = format(addDays(new Date(), 0), "yyyy-MM-dd");

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1>Book Your Journey</h1>
        <div className="flex items-center gap-2 text-slate-500 mt-1 text-sm">
          <MapPin className="w-4 h-4" />
          {route.origin}
          <ArrowRight className="w-4 h-4" />
          {route.destination}
        </div>
      </div>

      <div className="card space-y-5">
        {/* Schedule */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-2">
            Select departure time
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {route.schedules?.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelectedScheduleId(s.id)}
                className={`p-3 rounded-lg border-2 text-sm font-medium transition-all flex items-center gap-2
                  ${selectedScheduleId === s.id
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-slate-200 hover:border-blue-300"
                  }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {s.departure_time}
              </button>
            ))}
          </div>
        </div>

        {/* Date */}
        <div>
          <label htmlFor="journeyDate" className="block text-sm font-medium text-slate-700 mb-1">
            <Calendar className="w-4 h-4 inline mr-1" />
            Journey date
          </label>
          <input
            id="journeyDate"
            type="date"
            min={minDate}
            value={journeyDate}
            onChange={(e) => { setJourneyDate(e.target.value); setPricingData(null); }}
            className="input"
          />
        </div>

        {/* Seat count */}
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">
            <Users className="w-4 h-4 inline mr-1" />
            Number of seats
          </label>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSeatCount(Math.max(1, seatCount - 1))}
              className="btn-secondary px-3 py-2"
              aria-label="Decrease seats"
            >−</button>
            <span className="text-xl font-bold w-8 text-center">{seatCount}</span>
            <button
              onClick={() => setSeatCount(Math.min(10, seatCount + 1))}
              className="btn-secondary px-3 py-2"
              aria-label="Increase seats"
            >+</button>
            {seats && (
              <span className={`text-sm ml-2 ${seats.available_seats < 5 ? "text-orange-500" : "text-green-600"}`}>
                {seats.available_seats} seats available
              </span>
            )}
          </div>
        </div>

        {/* Discount */}
        <div>
          <label htmlFor="discount" className="block text-sm font-medium text-slate-700 mb-1">
            <Tag className="w-4 h-4 inline mr-1" />
            Discount code <span className="text-slate-400">(optional)</span>
          </label>
          <input
            id="discount"
            type="text"
            placeholder="e.g. STUDENT10"
            value={discountCode}
            onChange={(e) => { setDiscountCode(e.target.value.toUpperCase()); setPricingData(null); }}
            className="input max-w-xs"
          />
        </div>

        {/* Price preview */}
        {pricingData && (
          <div className="bg-blue-50 rounded-lg p-4 space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Fare per seat</span>
              <span>£{pricingData.breakdown.pricePerSeat.toFixed(2)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-slate-600">Seats</span>
              <span>× {seatCount}</span>
            </div>
            {pricingData.breakdown.discountAmount > 0 && (
              <div className="flex justify-between text-sm text-green-600">
                <span>Discount ({(pricingData.breakdown.discountFraction * 100).toFixed(0)}%)</span>
                <span>−£{pricingData.breakdown.discountAmount.toFixed(2)}</span>
              </div>
            )}
            {pricingData.breakdown.peakSurcharge > 0 && (
              <div className="flex justify-between text-sm text-orange-500">
                <span>Peak hour surcharge</span>
                <span>+£{pricingData.breakdown.peakSurcharge.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between font-bold text-lg border-t border-blue-200 pt-2 mt-2">
              <span>Total</span>
              <span className="text-blue-700">£{pricingData.amount.toFixed(2)}</span>
            </div>
          </div>
        )}

        {/* Seats warning */}
        {seats && seatCount > seats.available_seats && (
          <div className="flex items-center gap-2 text-red-600 text-sm bg-red-50 rounded-lg p-3">
            <AlertCircle className="w-4 h-4" />
            Only {seats.available_seats} seats available for this journey.
          </div>
        )}

        {/* Actions */}
        <div className="flex gap-3">
          {!pricingData ? (
            <button
              onClick={() => priceMutation.mutate()}
              disabled={!selectedScheduleId || priceMutation.isPending}
              className="btn-secondary flex-1 justify-center"
            >
              {priceMutation.isPending ? "Calculating..." : "Get Price"}
            </button>
          ) : (
            <button
              onClick={() => bookMutation.mutate(pricingData.paymentIntentId)}
              disabled={bookMutation.isPending || seatCount > (seats?.available_seats || 0)}
              className="btn-primary flex-1 justify-center py-3 text-base"
            >
              {bookMutation.isPending ? "Booking..." : `Book & Pay £${pricingData.amount.toFixed(2)}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
