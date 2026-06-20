"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { createCategory, type CategoryState } from "@/app/(app)/categories/actions";

const initialState: CategoryState = { error: null };

export function CategoryForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction, pending] = useActionState(
    createCategory,
    initialState,
  );

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      router.refresh();
    }
  }, [state, router]);

  return (
    <form
      ref={formRef}
      action={formAction}
      className="grid grid-cols-1 gap-3 sm:grid-cols-2"
    >
      <label className="block sm:col-span-2">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Name
        </span>
        <input
          name="name"
          required
          maxLength={60}
          placeholder="e.g. Gym"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Type
        </span>
        <select
          name="kind"
          defaultValue="expense"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        >
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Icon (emoji)
        </span>
        <input
          name="icon"
          maxLength={4}
          placeholder="🏋️"
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </label>

      <label className="block sm:col-span-2">
        <span className="mb-1 block text-xs font-medium text-slate-600">
          Color
        </span>
        <input
          name="color"
          type="color"
          defaultValue="#3b82f6"
          className="h-10 w-20 cursor-pointer rounded-lg border border-slate-300"
        />
      </label>

      {state.error && (
        <p className="sm:col-span-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error}
        </p>
      )}

      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-60"
        >
          {pending ? "Adding…" : "Add category"}
        </button>
      </div>
    </form>
  );
}
