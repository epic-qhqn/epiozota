import React from "react";

interface BrandLogoProps {
  className?: string;
  boxed?: boolean;
}

/**
 * Minimalist geometric "E" mark matching apps/web/src/app/icon.svg.
 */
export function BrandLogo({ className = "w-7 h-7", boxed = false }: BrandLogoProps) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" aria-hidden="true">
      {boxed && <rect width="64" height="64" rx="18" fill="#0d0f14" />}
      <path d="M17 15H47V26.5H39L33.5 21H17V15Z" fill="#FFFFFF" />
      <path d="M17 26.5H33.5L39 32L33.5 37.5H17V26.5Z" fill="#FFFFFF" />
      <path d="M17 43H33.5L39 37.5H47V49H17V43Z" fill="#FFFFFF" />
    </svg>
  );
}
