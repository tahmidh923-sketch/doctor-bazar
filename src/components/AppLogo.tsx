import React, { useState } from 'react';

interface AppLogoProps {
  className?: string;
}

export function AppLogo({ className = 'h-9 w-9' }: AppLogoProps) {
  const [src, setSrc] = useState('/app-logo.jpg');
  return (
    <img
      src={src}
      alt="Shop Rent লোগো"
      onError={() => {
        if (src !== '/dokan-bhara-192.png') {
          setSrc('/dokan-bhara-192.png');
        }
      }}
      className={`app-logo-glow shrink-0 rounded-[22%] bg-[#005546] object-cover ring-1 ring-[#FDE68A]/50 ${className}`}
    />
  );
}
