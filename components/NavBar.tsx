"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "Çal" },
  { href: "/ara", label: "Ara" },
  { href: "/kutuphane", label: "Kütüphane" },
  { href: "/yukle", label: "Yükle" },
];

export default function NavBar() {
  const pathname = usePathname();

  return (
    <nav className="flex items-center justify-around border-b border-neutral-200 bg-white/80 backdrop-blur px-2 py-3 sticky top-0 z-10">
      {LINKS.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
              active
                ? "bg-violet-600 text-white"
                : "text-neutral-600 hover:bg-neutral-100"
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
