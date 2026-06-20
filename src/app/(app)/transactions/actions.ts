"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { TransactionKind } from "@/lib/database.types";

export type TxnState = { error: string | null; ok?: boolean };

type ParsedTxn = {
  kind: TransactionKind;
  amount: number;
  category_id: string | null;
  subcategory_id: string | null;
  description: string | null;
  occurred_on: string;
};

function parse(formData: FormData): ParsedTxn | string {
  const kind = String(formData.get("kind") ?? "expense");
  if (kind !== "income" && kind !== "expense") return "Invalid type.";

  const amount = Number(formData.get("amount"));
  if (!Number.isFinite(amount) || amount <= 0) {
    return "Amount must be a number greater than 0.";
  }

  const category_id = (String(formData.get("category_id") ?? "").trim() || null);
  const rawSub = String(formData.get("subcategory_id") ?? "").trim() || null;
  const subcategory_id = category_id ? rawSub : null; // sub requires a category
  const description = String(formData.get("description") ?? "").trim() || null;
  const occurred_on =
    String(formData.get("occurred_on") ?? "").trim() ||
    new Date().toISOString().slice(0, 10);

  return {
    kind,
    amount: Math.round(amount * 100) / 100,
    category_id,
    subcategory_id,
    description,
    occurred_on,
  };
}

type DbClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Confirms the referenced category/subcategory are usable by this caller.
 * RLS already hides other users' private rows, so a missing row here means the
 * id was not visible to the user — defense-in-depth against crafted requests
 * and it produces friendly errors instead of raw Postgres trigger messages.
 */
async function validateRefs(
  supabase: DbClient,
  parsed: ParsedTxn,
): Promise<string | null> {
  if (parsed.category_id) {
    const { data: cat } = await supabase
      .from("categories")
      .select("id, kind")
      .eq("id", parsed.category_id)
      .maybeSingle();
    if (!cat) return "Selected category is not available.";
    if (cat.kind !== parsed.kind) {
      return "Category type doesn't match the transaction type.";
    }
  }
  if (parsed.subcategory_id) {
    const { data: sub } = await supabase
      .from("subcategories")
      .select("id, category_id")
      .eq("id", parsed.subcategory_id)
      .maybeSingle();
    if (!sub || sub.category_id !== parsed.category_id) {
      return "Subcategory doesn't belong to the selected category.";
    }
  }
  return null;
}

export async function createTransaction(
  _prev: TxnState,
  formData: FormData,
): Promise<TxnState> {
  const parsed = parse(formData);
  if (typeof parsed === "string") return { error: parsed };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const refError = await validateRefs(supabase, parsed);
  if (refError) return { error: refError };

  // Store the transaction in the user's chosen currency so totals are coherent.
  const { data: profile } = await supabase
    .from("profiles")
    .select("currency_code")
    .eq("id", user.id)
    .single();

  const { error } = await supabase.from("transactions").insert({
    ...parsed,
    user_id: user.id,
    currency_code: profile?.currency_code ?? "USD",
  });
  if (error) return { error: error.message };

  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  return { error: null, ok: true };
}

export async function updateTransaction(
  _prev: TxnState,
  formData: FormData,
): Promise<TxnState> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return { error: "Missing transaction id." };

  const parsed = parse(formData);
  if (typeof parsed === "string") return { error: parsed };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const refError = await validateRefs(supabase, parsed);
  if (refError) return { error: refError };

  // RLS also enforces ownership; the explicit filter is belt-and-braces.
  const { error } = await supabase
    .from("transactions")
    .update(parsed)
    .eq("id", id)
    .eq("user_id", user.id);
  if (error) return { error: error.message };

  revalidatePath("/transactions");
  revalidatePath("/dashboard");
  redirect("/transactions");
}

export async function deleteTransaction(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);

  revalidatePath("/transactions");
  revalidatePath("/dashboard");
}
