"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  createSubcategory,
  type CategoryState,
} from "@/app/(app)/categories/actions";

const initialState: CategoryState = { error: null };

/** Inline "+ subcategory" form that surfaces validation/DB errors. */
export function SubcategoryForm({ categoryId }: { categoryId: string }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, formAction] = useActionState(createSubcategory, initialState);

  useEffect(() => {
    if (state.ok) {
      formRef.current?.reset();
      router.refresh();
    }
  }, [state, router]);

  return (
    <form ref={formRef} action={formAction} className="inline-flex flex-col">
      <input type="hidden" name="category_id" value={categoryId} />
      <input
        name="name"
        required
        maxLength={60}
        placeholder="+ subcategory"
        aria-label="Add subcategory"
        className="w-32 rounded-full border border-slate-300 px-2.5 py-1 text-xs"
      />
      {state.error && (
        <span className="mt-1 text-[11px] text-red-600">{state.error}</span>
      )}
    </form>
  );
}
