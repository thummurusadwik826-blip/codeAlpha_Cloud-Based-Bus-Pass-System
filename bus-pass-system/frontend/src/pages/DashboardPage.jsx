import React from "react";
import { Link } from "react-router-dom";
import { Ticket, CreditCard, Bus, ArrowRight, CheckCircle, Clock, Activity } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { format } from "date-fns";
import LoadingSpinner from "../components/LoadingSpinner";

export default function DashboardPage() {
  const { user } = useAuth();

  const { data: tickets, isLoading: ticketsLoading } = useQuery({
    queryKey: ["tickets"],
    queryFn: () => api.get("/tickets?limit=5").then((r) => r.data.data),
  });

  const { data: passes, isLoading: passesLoading } = useQuery({
    queryKey: ["passes", "active"],
    queryFn: () => api.get("/passes?activeOnly=true").then((r) => r.data.data),
  });

  const confirmed = tickets?.filter((t) => t.status === "CONFIRMED") || [];
  const upcoming = confirmed.filter((t) => new Date(t.journey_date) >= new Date());

  return (
    <div className="space-y-8">
      {/* Greeting */}
      <div>
        <h1>Welcome back, {user?.fullName || user?.full_name?.split(" ")[0]} 👋</h1>
        <p className="text-slate-500 mt-1">Here's your travel overview.</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard icon={Ticket} color="blue" label="Upcoming Trips" value={upcoming.length} />
        <StatCard icon={CreditCard} color="green" label="Active Passes" value={passes?.length || 0} />
        <StatCard icon={Activity} color="purple" label="Total Booked" value={tickets?.length || 0} />
      </div>

      {/* Quick actions */}
      <div>
        <h2 className="mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <QuickAction to="/routes" icon={Bus} label="Book a Ticket" desc="Find your route and reserve seats" color="blue" />
          <QuickAction to="/passes" icon={CreditCard} label="Buy a Pass" desc="Daily, weekly, or monthly" color="green" />
          <QuickAction to="/tickets" icon={Ticket} label="My Tickets" desc="View QR codes and history" color="purple" />
        </div>
      </div>

      {/* Upcoming trips */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2>Upcoming Trips</h2>
          <Link to="/tickets" className="text-sm text-blue-600 flex items-center gap-1">
            View all <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
        {ticketsLoading ? (
          <LoadingSpinner />
        ) : upcoming.length === 0 ? (
          <div className="card text-center py-10 text-slate-400">
            <Ticket className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p>No upcoming trips. <Link to="/routes" className="text-blue-600">Book one now!</Link></p>
          </div>
        ) : (
          <div className="space-y-3">
            {upcoming.slice(0, 3).map((ticket) => (
              <div key={ticket.id} className="card flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-900">{ticket.route_name}</p>
                  <p className="text-sm text-slate-500">
                    {format(new Date(ticket.journey_date), "EEE, dd MMM yyyy")} · {ticket.departure_time}
                  </p>
                </div>
                <div className="text-right">
                  <span className="badge bg-green-100 text-green-700">
                    <CheckCircle className="w-3 h-3 mr-1" /> Confirmed
                  </span>
                  <p className="text-sm font-semibold text-slate-700 mt-1">
                    £{parseFloat(ticket.total_price).toFixed(2)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Active passes */}
      {(passes?.length > 0) && (
        <div>
          <h2 className="mb-4">Active Passes</h2>
          <div className="space-y-3">
            {passes.map((pass) => (
              <div key={pass.id} className="card flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-900">{pass.route_name}</p>
                  <p className="text-sm text-slate-500">
                    {pass.pass_type} · Valid until {format(new Date(pass.valid_until), "dd MMM yyyy")}
                  </p>
                </div>
                <span className="badge bg-blue-100 text-blue-700">{pass.pass_type}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ icon: Icon, color, label, value }) {
  const colors = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-green-50 text-green-600",
    purple: "bg-purple-50 text-purple-600",
  };
  return (
    <div className="card flex items-center gap-4">
      <div className={`p-3 rounded-xl ${colors[color]}`}>
        <Icon className="w-6 h-6" />
      </div>
      <div>
        <p className="text-2xl font-bold text-slate-900">{value}</p>
        <p className="text-sm text-slate-500">{label}</p>
      </div>
    </div>
  );
}

function QuickAction({ to, icon: Icon, label, desc, color }) {
  const colors = {
    blue: "hover:border-blue-300 hover:bg-blue-50",
    green: "hover:border-green-300 hover:bg-green-50",
    purple: "hover:border-purple-300 hover:bg-purple-50",
  };
  return (
    <Link
      to={to}
      className={`card border-2 border-transparent transition-all flex items-center gap-4 ${colors[color]}`}
    >
      <Icon className="w-8 h-8 text-slate-400 flex-shrink-0" />
      <div>
        <p className="font-semibold text-slate-900">{label}</p>
        <p className="text-sm text-slate-500">{desc}</p>
      </div>
    </Link>
  );
}
