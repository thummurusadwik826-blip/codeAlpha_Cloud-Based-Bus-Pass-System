import React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Users, Ticket, CreditCard, TrendingUp, ShieldCheck } from "lucide-react";
import api from "../services/api";
import LoadingSpinner from "../components/LoadingSpinner";
import toast from "react-hot-toast";

export default function AdminPage() {
  const queryClient = useQueryClient();

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["admin-stats"],
    queryFn: () => api.get("/admin/stats").then((r) => r.data.data),
  });

  const { data: usersData, isLoading: usersLoading } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => api.get("/admin/users?limit=20").then((r) => r.data.data),
  });

  const expireMutation = useMutation({
    mutationFn: () => api.post("/admin/passes/expire"),
    onSuccess: (res) => toast.success(res.data.message),
    onError: () => toast.error("Failed to expire passes"),
  });

  const deactivateMutation = useMutation({
    mutationFn: (userId) => api.patch(`/admin/users/${userId}/deactivate`),
    onSuccess: () => {
      toast.success("User deactivated");
      queryClient.invalidateQueries(["admin-users"]);
    },
  });

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-blue-600" />
            Admin Dashboard
          </h1>
          <p className="text-slate-500 mt-1">System overview and management</p>
        </div>
        <button
          className="btn-secondary"
          onClick={() => expireMutation.mutate()}
          disabled={expireMutation.isPending}
        >
          {expireMutation.isPending ? "Processing..." : "Run Pass Expiry"}
        </button>
      </div>

      {/* Stats */}
      {statsLoading ? (
        <LoadingSpinner />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard icon={Users} label="Total Users" value={stats?.users?.total || 0} color="blue" />
          <StatCard icon={Ticket} label="Tickets Sold" value={stats?.tickets?.confirmed || 0} color="green" />
          <StatCard icon={CreditCard} label="Active Passes" value={stats?.passes?.active || 0} color="purple" />
          <StatCard
            icon={TrendingUp}
            label="Revenue"
            value={`£${parseFloat(stats?.revenue?.total || 0).toFixed(2)}`}
            color="yellow"
          />
        </div>
      )}

      {/* Users table */}
      <div>
        <h2 className="mb-4">Users</h2>
        {usersLoading ? (
          <LoadingSpinner />
        ) : (
          <div className="card overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  {["ID", "Name", "Email", "Role", "Status", "Actions"].map((h) => (
                    <th key={h} className="text-left px-4 py-3 text-slate-600 font-medium">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usersData?.map((user) => (
                  <tr key={user.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-slate-400">#{user.id}</td>
                    <td className="px-4 py-3 font-medium">{user.full_name}</td>
                    <td className="px-4 py-3 text-slate-500">{user.email}</td>
                    <td className="px-4 py-3">
                      <span className={`badge ${
                        user.role === "admin" ? "bg-purple-100 text-purple-700" :
                        user.role === "driver" ? "bg-blue-100 text-blue-700" :
                        "bg-slate-100 text-slate-600"
                      }`}>{user.role}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`badge ${user.is_active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-600"}`}>
                        {user.is_active ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {user.is_active && user.role !== "admin" && (
                        <button
                          onClick={() => deactivateMutation.mutate(user.id)}
                          className="text-red-500 text-xs hover:text-red-700"
                        >
                          Deactivate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, color }) {
  const colors = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-green-50 text-green-600",
    purple: "bg-purple-50 text-purple-600",
    yellow: "bg-yellow-50 text-yellow-600",
  };
  return (
    <div className="card flex items-center gap-4">
      <div className={`p-3 rounded-xl ${colors[color]}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <p className="text-xl font-bold text-slate-900">{value}</p>
        <p className="text-xs text-slate-500">{label}</p>
      </div>
    </div>
  );
}
