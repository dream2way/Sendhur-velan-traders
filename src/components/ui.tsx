"use client";

import { Minus, Plus } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Button({
  children,
  className,
  variant = "wine",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "wine" | "gold" | "outline" | "ghost";
}) {
  return (
    <button className={cn("button", `button-${variant}`, className)} {...props}>
      {children}
    </button>
  );
}

export function QuantitySelector({
  quantity,
  onChange,
  compact = false,
  min = 1,
  max = 20,
}: {
  quantity: number;
  onChange: (value: number) => void;
  compact?: boolean;
  min?: number;
  max?: number;
}) {
  return (
    <div
      className={cn("quantity-selector", compact && "quantity-compact")}
      aria-label="Quantity selector"
    >
      <button
        type="button"
        onClick={() => onChange(Math.max(min, quantity - 1))}
        disabled={quantity <= min}
        aria-label="Decrease quantity"
      >
        <Minus size={14} />
      </button>
      <span>{quantity}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, quantity + 1))}
        disabled={quantity >= max}
        aria-label="Increase quantity"
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

export function IconTile({
  icon,
  title,
  text,
}: {
  icon: ReactNode;
  title: string;
  text: string;
}) {
  return (
    <div className="icon-tile">
      <div className="icon-tile-mark">{icon}</div>
      <div>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </div>
  );
}
