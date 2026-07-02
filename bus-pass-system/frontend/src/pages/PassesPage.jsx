import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CreditCard, CheckCircle, ArrowRight } from "lucide-react";
import { format } from "date-fns";
import api from "../services/api";
import LoadingSpinner from "../components/LoadingSpinner";
import toast from "react-hot-toast";

const PASS_TYPES = [
  { value: "DAILY", label: "Daily Pass", desc: "1 day unlimited travel", color: "blue" },
  { value: "WEEKLY", label: "Weekly Pass", desc: "7 days unlimited travel", color: "green" },
  { value: "MONTHLY", label: "Monthly Pass", desc: "30 days unlimited travel", color: "purple" },
];

export default function PassesPage() {
  const queryClient = useQueryClient();
  const [showPurchase, setShowPurchase] = useState(false);

  const { data: passes, isLoading } = useQuery({
    queryKey: ["passes"],
    queryFn: () => api.get("/passes").then((r) => r.data.data),
  });

  const { data: routes } = useQuery({
    queryKey: ["routes"],
    queryFn: () => api.get("/routes").then((r) => r.data.data),
  });

  const cancelMutation = useMutation({
    mutationFn: (id) => api.delete(`/passes/${id}`),
    onSuccess: () => {
      toast.success("Pass cancelled.");
      queryClient.invalidateQueries(["passes"]);
    },
    onError: (err) => toast.error(err.response?.data?.error || "Failed to cancel"),
  });

  const statusColors = {
    ACTIVE: "bg-green-100 text-green-700",
    PENDING: "bg-yellow-100 text-yellow-700",
    EXPIRED: "bg-slate-100 text-slate-500",
    CANCELLED: "bg-red-100 text-red-600",
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1>Bus Passes</h1>
          <p className="text-slate-500 mt-1">Unlimited travel on your chosen route</p>
        </div>
        <button className="btn-primary" onClick={() => setShowPurchase(true)}>
          + Buy Pass
        </button>
      </div>

      {/* Pass types info */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {PASS_TYPES.map(({ value, label, desc, color }) => (
          <div key={value} className="card border-l-4 border-blue-500 text-sm">
            <p className="font-semibold text-slate-900">{label}</p>
            <p className="text-slate-500">{desc}</p>
          </div>
        ))}
      </div>

      {/* My passes */}
      {isLoading ? (
        <LoadingSpinner />
      ) : passes?.length === 0 ? (
        <div className="card text-center py-14 text-slate-400">
          <CreditCard className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No passes yet</p>
          <button onClick={() => setShowPurchase(true)} className="text-blue-600 text-sm mt-1">
            Buy your first pass
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {passes?.map((pass) => (
            <div key={pass.id} className="card">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <p className="font-semibold">{pass.route_name}</p>
                  <p className="text-sm text-slate-500 flex items-center gap-1 mt-1">
                    <ArrowRight className="w-3 h-3" />
                    {pass.origin} → {pass.destination}
                  </p>
                </div>
                <span className={`badge ${statusColors[pass.status] || "bg-slate-100 text-slate-500"}`}>
                  {pass.status}
                </span>
              </div>

              <div className="text-sm text-slate-500 space-y-1 py-3 border-y border-slate-100 my-3">
                <p><span className="font-medium">{pass.pass_type}</span></p>
                <p>Valid: {format(new Date(pass.valid_from), "dd MMM")} – {format(new Date(pass.valid_until), "dd MMM yyyy")}</p>
                <p className="font-semibold text-blue-600">£{parseFloat(pass.price).toFixed(2)}</p>
              </div>

              {["ACTIVE", "PENDING"].includes(pass.status) && (
                <button
                  onClick={() => cancelMutation.mutate(pass.id)}
                  className="btn-secondary text-sm text-red-500"
                  disabled={cancelMutation.isPending}
                >
                  Cancel pass
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Purchase modal */}
      {showPurchase && (
        <PurchaseModal
          routes={routes}
          onClose={() => setShowPurchase(false)}
          onSuccess={() => {
            queryClient.invalidateQueries(["passes"]);
            setShowPurchase(false);
          }}
        />
      )}
    </div>
  );
}

function PurchaseModal({ routes, onClose, onSuccess }) {
  const [routeId, setRouteId] = useState("");
  const [passType, setPassType] = useState("WEEKLY");
  const [validFrom, setValidFrom] = useState(format(new Date(), "yyyy-MM-dd"));
  const [loading, setLoading] = useState(false);

  const handlePurchase = async () => {
    if (!routeId) { toast.error("Select a route"); return; }
    setLoading(true);
    try {
      // Get payment intent
      const intentRes = await api.post("/payments/intent", {
        type: "PASS", routeId: parseInt(routeId), passType,
      });
      // Purchase pass
      await api.post("/passes/purchase", {
        routeId: parseInt(routeId), passType, validFrom,
        paymentIntentId: intentRes.data.data.paymentIntentId,
      });
      toast.success("Pass purchased! Redirecting to payment...");
      onSuccess();
    } catch (err) {
      toast.error(err.response?.data?.error || "Purchase failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-white rounded-xl p-6 max-w-md w-full shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="font-bold text-xl mb-4">Buy a Pass</h2>

        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Route</label>
            <select value={routeId} onChange={(e) => setRouteId(e.target.value)} className="input">
              <option value="">Select route...</option>
              {routes?.map((r) => (
                <option key={r.id} value={r.id}>{r.name} (£{parseFloat(r.base_fare).toFixed(2)}/trip)</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">Pass type</label>
            <div className="grid grid-cols-3 gap-2">
              {PASS_TYPES.map(({ value, label }) => (
                <button
                  key={value}
                  onClick={() => setPassType(value)}
                  className={`p-2 rounded-lg border-2 text-sm font-medium transition-all
                    ${passType === value ? "border-blue-500 bg-blue-50 text-blue-700" : "border-slate-200"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Valid from</label>
            <input
              type="date"
              min={format(new Date(), "yyyy-MM-dd")}
              value={validFrom}
              onChange={(e) => setValidFrom(e.target.value)}
              className="input"
            />
          </div>
        </div>

        <div className="flex gap-3 mt-6">
          <button className="btn-secondary flex-1" onClick={onClose}>Cancel</button>
          <button className="btn-primary flex-1" onClick={handlePurchase} disabled={loading}>
            {loading ? "Processing..." : "Confirm & Pay"}
          </button>
        </div>
      </div>
    </div>
  );
}
