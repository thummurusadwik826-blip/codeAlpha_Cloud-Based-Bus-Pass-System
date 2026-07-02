import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bus, ShieldCheck, Zap, Cloud, ArrowRight, Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import api from "../services/api";
import RouteCard from "../components/RouteCard";
import LoadingSpinner from "../components/LoadingSpinner";

export default function HomePage() {
  const navigate = useNavigate();
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");

  const { data: featuredRoutes, isLoading } = useQuery({
    queryKey: ["routes"],
    queryFn: () => api.get("/routes").then((r) => r.data.data),
  });

  const handleSearch = (e) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (origin) params.set("origin", origin);
    if (destination) params.set("destination", destination);
    navigate(`/routes?${params.toString()}`);
  };

  return (
    <div className="space-y-16">
      {/* ─── Hero ─── */}
      <section className="text-center py-16 bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 rounded-3xl text-white px-8">
        <div className="flex justify-center mb-4">
          <span className="bg-white/20 rounded-full px-4 py-1.5 text-sm font-medium">
            ☁️ Cloud-Powered Transit
          </span>
        </div>
        <h1 className="text-4xl sm:text-5xl font-bold mb-4 leading-tight">
          Your bus journey,<br />
          <span className="text-blue-200">booked in seconds</span>
        </h1>
        <p className="text-blue-100 text-lg max-w-xl mx-auto mb-8">
          Secure digital tickets and passes. No queues, no lost tickets.
          Cryptographically signed QR codes that only work once.
        </p>

        {/* Search bar */}
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-3 max-w-2xl mx-auto">
          <input
            type="text"
            placeholder="From (e.g. Central Station)"
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            className="input flex-1 text-slate-900"
            aria-label="Origin"
          />
          <input
            type="text"
            placeholder="To (e.g. Airport)"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="input flex-1 text-slate-900"
            aria-label="Destination"
          />
          <button type="submit" className="btn bg-white text-blue-700 hover:bg-blue-50 font-semibold">
            <Search className="w-4 h-4" />
            Search
          </button>
        </form>
      </section>

      {/* ─── Features ─── */}
      <section>
        <h2 className="text-center text-2xl font-bold mb-8 text-slate-900">
          Why BusPass?
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              icon: ShieldCheck,
              color: "text-green-500",
              bg: "bg-green-50",
              title: "Tamper-proof tickets",
              desc: "HMAC-signed QR codes. Can't be forged, copied, or reused. Every scan is verified server-side.",
            },
            {
              icon: Cloud,
              color: "text-blue-500",
              bg: "bg-blue-50",
              title: "Always available",
              desc: "Auto-scaling cloud infrastructure handles peak loads without slowdowns. Your tickets are always there.",
            },
            {
              icon: Zap,
              color: "text-yellow-500",
              bg: "bg-yellow-50",
              title: "Correct pricing, always",
              desc: "Prices are calculated server-side only. The client can never manipulate the fare you pay.",
            },
          ].map(({ icon: Icon, color, bg, title, desc }) => (
            <div key={title} className="card text-center">
              <div className={`inline-flex p-3 rounded-xl ${bg} mb-4`}>
                <Icon className={`w-7 h-7 ${color}`} />
              </div>
              <h3 className="font-semibold text-slate-900 mb-2">{title}</h3>
              <p className="text-sm text-slate-500 leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ─── Featured Routes ─── */}
      <section>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-slate-900">Popular Routes</h2>
          <a href="/routes" className="text-sm text-blue-600 hover:text-blue-700 flex items-center gap-1">
            See all <ArrowRight className="w-4 h-4" />
          </a>
        </div>
        {isLoading ? (
          <LoadingSpinner />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {featuredRoutes?.slice(0, 4).map((route) => (
              <RouteCard key={route.id} route={route} />
            ))}
          </div>
        )}
      </section>

      {/* ─── CTA ─── */}
      <section className="bg-slate-800 rounded-2xl p-8 text-center text-white">
        <h2 className="text-2xl font-bold mb-3">Ready to travel smarter?</h2>
        <p className="text-slate-300 mb-6">Create a free account and book your first journey in under 2 minutes.</p>
        <a href="/register" className="btn bg-blue-500 hover:bg-blue-600 text-white font-semibold px-8 py-3 text-base">
          Get started free
        </a>
      </section>
    </div>
  );
}
