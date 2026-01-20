import React from "react";

export function Label({ className = "", children, ...props }) {
  return (
    <label
      className={"block text-xs font-medium text-slate-400 " + className}
      {...props}
    >
      {children}
    </label>
  );
}
