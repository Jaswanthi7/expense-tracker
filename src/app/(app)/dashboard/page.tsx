import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatMoney, formatDate } from "@/lib/format";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: txns, error: txnsError }, { data: categories }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("currency_code")
        .eq("id", user.id)
        .single(),
      supabase
        .from("transactions")
        .select("id, kind, amount, currency_code, occurred_on, description, category_id")
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("categories").select("id, name, icon, color"),
    ]);

  const currency = profile?.currency_code ?? "USD";
  const rows = txns ?? [];
  const catById = new Map((categories ?? []).map((c) => [c.id, c]));

  // Accumulate in integer cents to avoid binary floating-point drift, then
  // convert once for display. Transactions are stored in the profile currency.
  let incomeCents = 0;
  let expenseCents = 0;
  const expenseByCat = new Map<string | null, number>(); // cents

  for (const t of rows) {
    const cents = Math.round(Number(t.amount) * 100);
    if (t.kind === "income") {
      incomeCents += cents;
    } else {
      expenseCents += cents;
      expenseByCat.set(
        t.category_id,
        (expenseByCat.get(t.category_id) ?? 0) + cents,
      );
    }
  }
  const income = incomeCents / 100;
  const expense = expenseCents / 100;
  const balance = (incomeCents - expenseCents) / 100;

  const topCategories = [...expenseByCat.entries()]
    .map(([id, cents]) => ({
      cat: id ? catById.get(id) : undefined,
      total: cents / 100,
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);
  const maxCat = topCategories[0]?.total ?? 0;

  const recent = rows.slice(0, 8);

  return (
    <div className="mx-auto max-w-5xl">
      <header className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Dashboard</h1>
        <Link
          href="/transactions"
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          + Add transaction
        </Link>
      </header>

      {txnsError && (
        <p className="mb-4 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-800">
          Couldn&apos;t load your transactions. The figures below may be
          incomplete — please refresh.
        </p>
      )}

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat label="Income" value={formatMoney(income, currency)} tone="green" />
        <Stat label="Expenses" value={formatMoney(expense, currency)} tone="red" />
        <Stat
          label="Balance"
          value={formatMoney(balance, currency)}
          tone={balance >= 0 ? "slate" : "red"}
        />
      </section>

      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">
            Top spending categories
          </h2>
          {topCategories.length === 0 ? (
            <Empty>No expenses yet.</Empty>
          ) : (
            <ul className="space-y-3">
              {topCategories.map(({ cat, total }, i) => (
                <li key={cat?.id ?? `uncat-${i}`}>
                  <div className="mb-1 flex items-center justify-between text-sm">
                    <span className="text-slate-700">
                      {cat?.icon ? `${cat.icon} ` : ""}
                      {cat?.name ?? "Uncategorised"}
                    </span>
                    <span className="font-medium text-slate-900">
                      {formatMoney(total, currency)}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${maxCat ? (total / maxCat) * 100 : 0}%`,
                        backgroundColor: cat?.color ?? "#64748b",
                      }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">
            Recent transactions
          </h2>
          {recent.length === 0 ? (
            <Empty>
              No transactions yet.{" "}
              <Link href="/transactions" className="underline">
                Add one
              </Link>
              .
            </Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {recent.map((t) => {
                const cat = t.category_id ? catById.get(t.category_id) : undefined;
                return (
                  <li
                    key={t.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm text-slate-800">
                        {t.description || cat?.name || "Transaction"}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDate(t.occurred_on)}
                        {cat ? ` · ${cat.name}` : ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 text-sm font-medium ${
                        t.kind === "income" ? "text-emerald-600" : "text-slate-900"
                      }`}
                    >
                      {t.kind === "income" ? "+" : "−"}
                      {formatMoney(Number(t.amount), t.currency_code ?? currency)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function Stat({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "green" | "red" | "slate";
}) {
  const color =
    tone === "green"
      ? "text-emerald-600"
      : tone === "red"
        ? "text-red-600"
        : "text-slate-900";
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={`mt-1 text-2xl font-semibold ${color}`}>{value}</p>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-slate-500">{children}</p>;
}
