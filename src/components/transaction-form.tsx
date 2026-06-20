"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { TransactionKind } from "@/lib/database.types";
import type { TxnState } from "@/app/(app)/transactions/actions";

export type CategoryOption = {
  id: string;
  name: string;
  kind: TransactionKind;
};
export type SubcategoryOption = {
  id: string;
  category_id: string;
  name: string;
};

export type TxnInitial = {
  id?: string;
  kind: TransactionKind;
  amount: number;
  category_id: string | null;
  subcategory_id: string | null;
  description: string | null;
  occurred_on: string;
};

const initialState: TxnState = { error: null };

/** Local-timezone YYYY-MM-DD (avoids the UTC drift of toISOString). */
function localToday(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

export function TransactionForm({
  mode,
  action,
  categories,
  subcategories,
  initial,
}: {
  mode: "create" | "edit";
  action: (prev: TxnState, formData: FormData) => Promise<TxnState>;
  categories: CategoryOption[];
  subcategories: SubcategoryOption[];
  initial?: TxnInitial;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(action, initialState);

  const [kind, setKind] = useState<TransactionKind>(initial?.kind ?? "expense");
  const [categoryId, setCategoryId] = useState<string>(
    initial?.category_id ?? "",
  );
  const [subcategoryId, setSubcategoryId] = useState<string>(
    initial?.subcategory_id ?? "",
  );
  // The default date must be the user's LOCAL today, which is client-only
  // knowledge. Start empty (matches SSR -> no hydration mismatch) then fill in.
  const [date, setDate] = useState<string>(initial?.occurred_on ?? "");

  useEffect(() => {
    if (!date) setDate(localToday());
  }, [date]);

  // After a successful create, clear the form and pull fresh server data.
  useEffect(() => {
    if (mode === "create" && state.ok) {
      formRef.current?.reset();
      setKind("expense");
      setCategoryId("");
      setSubcategoryId("");
      setDate(localToday());
      router.refresh();
    }
  }, [state, mode, router]);

  const visibleCategories = useMemo(
    () => categories.filter((c) => c.kind === kind),
    [categories, kind],
  );
  const visibleSubcategories = useMemo(
    () => subcategories.filter((s) => s.category_id === categoryId),
    [subcategories, categoryId],
  );

  return (
    <form
      ref={formRef}
      action={formAction}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
    >
      {mode === "edit" && initial?.id && (
        <input type="hidden" name="id" value={initial.id} />
      )}

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Type
        </span>
        <select
          name="kind"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value as TransactionKind);
            setCategoryId(""); // categories are kind-specific
            setSubcategoryId("");
          }}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Amount
        </span>
        <input
          name="amount"
          type="number"
          min="0.01"
          step="0.01"
          required
          defaultValue={initial?.amount ?? ""}
          placeholder="0.00"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Category
        </span>
        <select
          name="category_id"
          value={categoryId}
          onChange={(e) => {
            setCategoryId(e.target.value);
            setSubcategoryId(""); // subcategories belong to a category
          }}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="">— None —</option>
          {visibleCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Subcategory
        </span>
        <select
          name="subcategory_id"
          value={subcategoryId}
          onChange={(e) => setSubcategoryId(e.target.value)}
          disabled={!categoryId || visibleSubcategories.length === 0}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 disabled:text-slate-400"
        >
          <option value="">— None —</option>
          {visibleSubcategories.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Date
        </span>
        <input
          name="occurred_on"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Description
        </span>
        <input
          name="description"
          type="text"
          maxLength={500}
          defaultValue={initial?.description ?? ""}
          placeholder="e.g. Lunch with team"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </label>

      {state.error && (
        <p className="sm:col-span-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <div className="sm:col-span-2 flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {pending
            ? "Saving…"
            : mode === "create"
              ? "Add transaction"
              : "Save changes"}
        </button>
        {mode === "edit" && (
          <button
            type="button"
            onClick={() => router.push("/transactions")}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
