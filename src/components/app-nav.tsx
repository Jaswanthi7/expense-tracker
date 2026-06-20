"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/auth/actions";

const LINKS = [
  { href: "/dashboard", label: "Dashboard", icon: "📊" },
  { href: "/transactions", label: "Transactions", icon: "💸" },
  { href: "/categories", label: "Categories", icon: "🏷️" },
];

export function AppNav({ name, email }: { name: string; email: string }) {
  const pathname = usePathname();

  return (
    <aside className="flex w-full shrink-0 flex-col gap-1 border-b border-slate-200 bg-white p-4 sm:h-screen sm:w-60 sm:border-b-0 sm:border-r">
      <div className="px-2 py-3">
        <p className="text-lg font-semibold text-slate-900">💰 Expenses</p>
      </div>

      <nav className="flex flex-row gap-1 sm:flex-col">
        {LINKS.map((link) => {
          const active =
            pathname === link.href || pathname.startsWith(`${link.href}/`);
          return (
            <Link
              key={link.href}
              href={link.href}
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <span>{link.icon}</span>
              <span>{link.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="mt-auto hidden border-t border-slate-100 pt-4 sm:block">
        <p className="truncate px-2 text-sm font-medium text-slate-800">
          {name}
        </p>
        <p className="truncate px-2 text-xs text-slate-500">{email}</p>
        <form action={signOut} className="mt-2">
          <button
            type="submit"
            className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-600 transition hover:bg-slate-100"
          >
            ↩︎ Sign out
          </button>
        </form>
      </div>

      {/* Compact sign-out for mobile */}
      <form action={signOut} className="sm:hidden">
        <button
          type="submit"
          className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
        >
          ↩︎
        </button>
      </form>
    </aside>
  );
}
