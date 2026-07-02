import React, { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, SlidersHorizontal } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import api from "../services/api";
import RouteCard from "../components/RouteCard";
import LoadingSpinner from "../components/LoadingSpinner";

export default function RoutesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [origin, setOrigin] = useState(searchParams.get("origin") || "");
  const [destination, setDestination] = useState(searchParams.get("destination") || "");

  const queryKey = ["routes", origin, destination];
  const { data: routes, isLoading, isError } = useQuery({
    queryKey,
    queryFn: () => {
      const params = new URLSearchParams();
      if (origin) params.set("origin", origin);
      if (destination) params.set("destination", destination);
      return api.get(`/routes/search?${params}`).then((r) => r.data.data);
    },
  });

  const handleSearch = (e) => {
    e.preventDefault();
    const params = {};
    if (origin) params.origin = origin;
    if (destination) params.destination = destination;
    setSearchParams(params);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1>Available Routes</h1>
        <p className="text-slate-500 mt-1">Search and book your journey</p>
      </div>

      {/* Search */}
      <form onSubmit={handleSearch} className="card">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="From (e.g. Central Station)"
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            className="input flex-1"
            aria-label="Origin"
          />
          <input
            type="text"
            placeholder="To (e.g. Airport)"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            className="input flex-1"
            aria-label="Destination"
          />
          <button type="submit" className="btn-primary">
            <Search className="w-4 h-4" />
            Search
          </button>
        </div>
      </form>

      {/* Results */}
      {isLoading ? (
        <LoadingSpinner />
      ) : isError ? (
        <div className="card text-center text-red-500 py-8">Failed to load routes. Please try again.</div>
      ) : routes?.length === 0 ? (
        <div className="card text-center py-12 text-slate-400">
          <SlidersHorizontal className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p>No routes found. Try different search terms.</p>
        </div>
      ) : (
        <>
          <p className="text-sm text-slate-500">{routes.length} route{routes.length !== 1 ? "s" : ""} found</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {routes.map((route) => (
              <RouteCard key={route.id} route={route} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
