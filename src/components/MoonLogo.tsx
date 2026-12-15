import React from "react";

interface MoonLogoProps {
  size?: number;
  className?: string;
}

export const MoonLogo: React.FC<MoonLogoProps> = ({ size = 32, className = "" }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="64" height="64" rx="16" fill="#B81D24" />
    <path
      d="M41 16.5C33.6 17.8 28 24.2 28 32C28 39.8 33.6 46.2 41 47.5C39 48.3 36.8 48.8 34.5 48.8C25.2 48.8 17.7 41.3 17.7 32C17.7 22.7 25.2 15.2 34.5 15.2C36.8 15.2 39 15.7 41 16.5Z"
      fill="#FFFFFF"
    />
    <circle cx="44" cy="23.5" r="3.2" fill="#F8C8CA" />
  </svg>
);
