import { redirect } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatMoney, formatDate } from "@/lib/format";
import {
  TransactionForm,
  type CategoryOption,
  type SubcategoryOption,
} from "@/components/transaction-form";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { createTransaction, deleteTransaction } from "./actions";

export default async function TransactionsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: txns }, { data: cats }, { data: subs }] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("currency_code")
        .eq("id", user.id)
        .single(),
      supabase
        .from("transactions")
        .select(
          "id, kind, amount, currency_code, occurred_on, description, category_id, subcategory_id",
        )
        .order("occurred_on", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase.from("categories").select("id, name, kind"),
      supabase.from("subcategories").select("id, category_id, name"),
    ]);

  const currency = profile?.currency_code ?? "USD";
  const categories: CategoryOption[] = cats ?? [];
  const subcategories: SubcategoryOption[] = subs ?? [];
  const catById = new Map(categories.map((c) => [c.id, c]));
  const rows = txns ?? [];

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">
        Transactions
      </h1>

      <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6">
        <h2 className="mb-4 text-sm font-semibold text-slate-700">
          Add a transaction
        </h2>
        <TransactionForm
          mode="create"
          action={createTransaction}
          categories={categories}
          subcategories={subcategories}
        />
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-700">
            All transactions ({rows.length})
          </h2>
        </div>

        {rows.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-slate-500">
            No transactions yet. Add your first one above.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((t) => {
              const cat = t.category_id ? catById.get(t.category_id) : undefined;
              return (
                <li
                  key={t.id}
                  className="flex items-center justify-between gap-4 px-6 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {t.description || cat?.name || "Transaction"}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDate(t.occurred_on)}
                      {cat ? ` · ${cat.name}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span
                      className={`text-sm font-semibold ${
                        t.kind === "income"
                          ? "text-emerald-600"
                          : "text-slate-900"
                      }`}
                    >
                      {t.kind === "income" ? "+" : "−"}
                      {formatMoney(Number(t.amount), t.currency_code ?? currency)}
                    </span>
                    <Link
                      href={`/transactions/${t.id}/edit`}
                      className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      Edit
                    </Link>
                    <form action={deleteTransaction}>
                      <input type="hidden" name="id" value={t.id} />
                      <ConfirmSubmit
                        message="Delete this transaction? This can't be undone."
                        className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        Delete
                      </ConfirmSubmit>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
