"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { TransactionKind } from "@/lib/database.types";

export type CategoryState = { error: string | null; ok?: boolean };

function revalidate() {
  revalidatePath("/categories");
  revalidatePath("/transactions");
  revalidatePath("/dashboard");
}

export async function createCategory(
  _prev: CategoryState,
  formData: FormData,
): Promise<CategoryState> {
  const name = String(formData.get("name") ?? "").trim();
  const kindRaw = String(formData.get("kind") ?? "expense");
  const kind: TransactionKind = kindRaw === "income" ? "income" : "expense";
  const icon = String(formData.get("icon") ?? "").trim() || null;
  const color = String(formData.get("color") ?? "").trim() || null;

  if (!name) return { error: "Category name is required." };
  if (color && !/^#[0-9A-Fa-f]{6}$/.test(color)) {
    return { error: "Color must be a hex code like #3B82F6." };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const { error } = await supabase.from("categories").insert({
    user_id: user.id,
    name,
    kind,
    icon,
    color,
    is_system: false,
  });
  if (error) {
    return {
      error: error.message.includes("duplicate")
        ? "You already have a category with that name and type."
        : error.message,
    };
  }

  revalidate();
  return { error: null, ok: true };
}

export async function createSubcategory(
  _prev: CategoryState,
  formData: FormData,
): Promise<CategoryState> {
  const category_id = String(formData.get("category_id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  if (!category_id) return { error: "Missing category." };
  if (!name) return { error: "Subcategory name is required." };
  if (name.length > 60) return { error: "Name must be 60 characters or fewer." };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Not authenticated." };

  const { error } = await supabase
    .from("subcategories")
    .insert({ category_id, user_id: user.id, name, is_system: false });
  if (error) {
    return {
      error: error.message.includes("duplicate")
        ? "You already have a subcategory with that name."
        : error.message,
    };
  }

  revalidate();
  return { error: null, ok: true };
}

export async function deleteCategory(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  // RLS restricts deletes to the owner; system categories (user_id NULL) are
  // unaffected. Transactions referencing this category fall back to NULL.
  await supabase.from("categories").delete().eq("id", id).eq("user_id", user.id);
  revalidate();
}

export async function deleteSubcategory(formData: FormData): Promise<void> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("subcategories")
    .delete()
    .eq("id", id)
    .eq("user_id", user.id);
  revalidate();
}
