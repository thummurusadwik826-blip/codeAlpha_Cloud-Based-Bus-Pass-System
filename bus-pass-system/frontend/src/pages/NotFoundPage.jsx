import React from "react";
import { Link } from "react-router-dom";
import { Bus } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="text-center">
        <Bus className="w-16 h-16 text-blue-200 mx-auto mb-4" />
        <h1 className="text-6xl font-bold text-slate-200 mb-4">404</h1>
        <p className="text-xl text-slate-600 mb-2">Page not found</p>
        <p className="text-slate-400 mb-8">Looks like this bus route doesn't exist.</p>
        <Link to="/" className="btn-primary">
          Back to Home
        </Link>
      </div>
    </div>
  );
}
