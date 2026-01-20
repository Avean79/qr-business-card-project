import React from "react";

export function Slider({ value, min = 0, max = 100, step = 1, onValueChange }) {
  const current = value?.[0] ?? min;

  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={current}
      onChange={(e) => onValueChange([Number(e.target.value)])}
      className="w-full accent-emerald-500"
    />
  );
}
