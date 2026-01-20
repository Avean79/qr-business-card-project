import React from "react";

const base =
  "inline-flex items-center justify-center rounded-lg px-3 py-2 text-sm font-medium transition focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-emerald-500 focus:ring-offset-slate-900 disabled:opacity-60 disabled:cursor-not-allowed";

export function Button({ variant = "default", className = "", ...props }) {
  const styles =
    variant === "secondary"
      ? "bg-slate-800 text-slate-100 hover:bg-slate-700"
      : "bg-emerald-500 text-slate-900 hover:bg-emerald-400";
  return <button className={`${base} ${styles} ${className}`} {...props} />;
}
