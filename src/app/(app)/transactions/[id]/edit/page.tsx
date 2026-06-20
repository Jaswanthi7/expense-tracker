import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  TransactionForm,
  type CategoryOption,
  type SubcategoryOption,
} from "@/components/transaction-form";
import { updateTransaction } from "../../actions";

export default async function EditTransactionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: txn }, { data: cats }, { data: subs }] = await Promise.all([
    supabase
      .from("transactions")
      .select(
        "id, kind, amount, category_id, subcategory_id, description, occurred_on",
      )
      .eq("id", id)
      .single(),
    supabase.from("categories").select("id, name, kind"),
    supabase.from("subcategories").select("id, category_id, name"),
  ]);

  if (!txn) notFound();

  const categories: CategoryOption[] = cats ?? [];
  const subcategories: SubcategoryOption[] = subs ?? [];

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">
        Edit transaction
      </h1>
      <section className="rounded-2xl border border-slate-200 bg-white p-6">
        <TransactionForm
          mode="edit"
          action={updateTransaction}
          categories={categories}
          subcategories={subcategories}
          initial={{
            id: txn.id,
            kind: txn.kind,
            amount: Number(txn.amount),
            category_id: txn.category_id,
            subcategory_id: txn.subcategory_id,
            description: txn.description,
            occurred_on: txn.occurred_on,
          }}
        />
      </section>
    </div>
  );
}
