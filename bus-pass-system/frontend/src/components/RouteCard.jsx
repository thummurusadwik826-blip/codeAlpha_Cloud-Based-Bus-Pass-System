import React from "react";
import { Link } from "react-router-dom";
import { MapPin, Clock, Ticket, ArrowRight } from "lucide-react";

const statusColors = {
  available: "bg-green-100 text-green-700",
  limited: "bg-yellow-100 text-yellow-700",
  full: "bg-red-100 text-red-700",
};

export default function RouteCard({ route, showBookButton = true }) {
  const firstSchedule = route.schedules?.[0];

  return (
    <div className="card hover:shadow-md transition-shadow group">
      <div className="flex items-start justify-between gap-4">
        {/* Route info */}
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold text-slate-900 group-hover:text-blue-600 transition-colors truncate">
            {route.name}
          </h3>
          <div className="flex items-center gap-1.5 mt-1.5 text-sm text-slate-500">
            <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">{route.origin}</span>
            <ArrowRight className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="truncate">{route.destination}</span>
          </div>
          <div className="flex items-center gap-3 mt-2 text-xs text-slate-400">
            <span>{route.distance_km} km</span>
            {firstSchedule && (
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                First bus: {firstSchedule.departure_time}
              </span>
            )}
            <span>{route.schedules?.length || 0} departures/day</span>
          </div>
        </div>

        {/* Price + action */}
        <div className="text-right flex-shrink-0">
          <p className="text-2xl font-bold text-blue-600">
            £{parseFloat(route.base_fare).toFixed(2)}
          </p>
          <p className="text-xs text-slate-400 mb-3">from / seat</p>
          {showBookButton && (
            <Link
              to={`/book/${route.id}`}
              className="btn-primary text-sm"
              aria-label={`Book ticket on ${route.name}`}
            >
              <Ticket className="w-3.5 h-3.5" />
              Book
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
