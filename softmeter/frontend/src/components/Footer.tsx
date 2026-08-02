'use client';
import { usePathname } from 'next/navigation';

const HIDDEN_PREFIXES = ['/login', '/register', '/forgot-password'];

export default function Footer() {
  const pathname = usePathname();
  if (HIDDEN_PREFIXES.some((p) => pathname.startsWith(p))) return null;
  return (
    <footer className="border-t border-line py-4 text-center text-xs text-mute">
      Soft Energy Meter · LoRaWAN smart metering platform
    </footer>
  );
}
