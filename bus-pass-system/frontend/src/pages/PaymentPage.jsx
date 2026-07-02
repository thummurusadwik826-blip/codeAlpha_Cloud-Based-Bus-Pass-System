import React, { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useStripe, useElements } from "@stripe/react-stripe-js";
import { ShieldCheck, Lock } from "lucide-react";
import toast from "react-hot-toast";

const stripePromise = loadStripe(
  import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY || "pk_test_placeholder"
);

// ─── Inner payment form ───────────────────────────────────────────────────────
function PaymentForm({ amount, ticketId }) {
  const stripe = useStripe();
  const elements = useElements();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setLoading(true);
    setError(null);

    const { error: stripeError, paymentIntent } = await stripe.confirmPayment({
      elements,
      confirmParams: {
        return_url: `${window.location.origin}/tickets`,
      },
      redirect: "if_required",
    });

    if (stripeError) {
      setError(stripeError.message);
      toast.error(stripeError.message);
      setLoading(false);
    } else if (paymentIntent?.status === "succeeded") {
      toast.success("Payment successful! Your ticket is confirmed.");
      navigate("/tickets");
    } else {
      toast("Payment is processing...");
      navigate("/tickets");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="bg-blue-50 rounded-lg p-4 flex items-center justify-between">
        <span className="text-slate-600 font-medium">Total amount</span>
        <span className="text-2xl font-bold text-blue-600">
          £{amount?.toFixed(2) || "0.00"}
        </span>
      </div>

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-3">
          <Lock className="w-4 h-4 inline mr-1" />
          Payment details
        </label>
        <div className="border border-slate-200 rounded-lg p-4">
          <PaymentElement />
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg px-4 py-3" role="alert">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={!stripe || loading}
        className="btn-primary w-full justify-center py-3 text-base"
      >
        {loading ? "Processing payment..." : `Pay £${amount?.toFixed(2) || "0.00"}`}
      </button>

      <div className="flex items-center justify-center gap-2 text-xs text-slate-400">
        <ShieldCheck className="w-4 h-4" />
        <span>Secured by Stripe — your card details are never stored on our servers</span>
      </div>
    </form>
  );
}

// ─── Page wrapper ─────────────────────────────────────────────────────────────
export default function PaymentPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { clientSecret, amount, ticketId } = location.state || {};

  if (!clientSecret) {
    return (
      <div className="max-w-md mx-auto">
        <div className="card text-center py-12 text-slate-400">
          <p>No payment in progress.</p>
          <button className="btn-primary mt-4" onClick={() => navigate("/routes")}>
            Book a ticket
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto">
      <div className="mb-6">
        <h1>Complete Payment</h1>
        <p className="text-slate-500 mt-1">
          Ticket #{ticketId?.slice(0, 8).toUpperCase()}
        </p>
      </div>

      <div className="card">
        <Elements
          stripe={stripePromise}
          options={{
            clientSecret,
            appearance: {
              theme: "stripe",
              variables: { colorPrimary: "#2563eb", borderRadius: "8px" },
            },
          }}
        >
          <PaymentForm amount={amount} ticketId={ticketId} />
        </Elements>
      </div>
    </div>
  );
}
