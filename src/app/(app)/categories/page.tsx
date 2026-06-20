import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { CategoryForm } from "@/components/category-form";
import { SubcategoryForm } from "@/components/subcategory-form";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { deleteCategory, deleteSubcategory } from "./actions";

export default async function CategoriesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: cats }, { data: subs }] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, kind, icon, color, is_system, user_id")
      .order("kind")
      .order("name"),
    supabase
      .from("subcategories")
      .select("id, category_id, name, user_id")
      .order("name"),
  ]);

  const categories = cats ?? [];
  const subsByCat = new Map<string, Sub[]>();
  for (const s of subs ?? []) {
    const list = subsByCat.get(s.category_id) ?? [];
    list.push({ id: s.id, category_id: s.category_id, name: s.name });
    subsByCat.set(s.category_id, list);
  }

  const own = categories.filter((c) => c.user_id === user.id);
  const system = categories.filter((c) => c.user_id === null);

  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="mb-6 text-2xl font-semibold text-slate-900">Categories</h1>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.4fr]">
        <section className="h-fit rounded-2xl border border-slate-200 bg-white p-6">
          <h2 className="mb-4 text-sm font-semibold text-slate-700">
            New category
          </h2>
          <CategoryForm />
        </section>

        <div className="space-y-6">
          <CategoryGroup
            title="Your categories"
            categories={own}
            subsByCat={subsByCat}
            editable
            deleteCategory={deleteCategory}
            deleteSubcategory={deleteSubcategory}
          />
          <CategoryGroup
            title="Default categories"
            subtitle="Shared starting points — read-only"
            categories={system}
            subsByCat={subsByCat}
          />
        </div>
      </div>
    </div>
  );
}

type Cat = {
  id: string;
  name: string;
  kind: "income" | "expense";
  icon: string | null;
  color: string | null;
};
type Sub = { id: string; category_id: string; name: string };

function CategoryGroup({
  title,
  subtitle,
  categories,
  subsByCat,
  editable = false,
  deleteCategory,
  deleteSubcategory,
}: {
  title: string;
  subtitle?: string;
  categories: Cat[];
  subsByCat: Map<string, Sub[]>;
  editable?: boolean;
  deleteCategory?: (formData: FormData) => Promise<void>;
  deleteSubcategory?: (formData: FormData) => Promise<void>;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white">
      <div className="border-b border-slate-100 px-6 py-4">
        <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </div>

      {categories.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-slate-500">
          {editable ? "No custom categories yet." : "None."}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {categories.map((c) => {
            const cSubs = subsByCat.get(c.id) ?? [];
            return (
              <li key={c.id} className="px-6 py-4">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-medium text-slate-800">
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: c.color ?? "#cbd5e1" }}
                    />
                    {c.icon ? `${c.icon} ` : ""}
                    {c.name}
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-500">
                      {c.kind}
                    </span>
                  </span>
                  {editable && deleteCategory && (
                    <form action={deleteCategory}>
                      <input type="hidden" name="id" value={c.id} />
                      <ConfirmSubmit
                        message={`Delete "${c.name}"? Its transactions will become uncategorised (they won't be deleted).`}
                        className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        Delete
                      </ConfirmSubmit>
                    </form>
                  )}
                </div>

                {(cSubs.length > 0 || editable) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-5">
                    {cSubs.map((s) => (
                      <span
                        key={s.id}
                        className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                      >
                        {s.name}
                        {editable && deleteSubcategory && (
                          <form action={deleteSubcategory} className="inline">
                            <input type="hidden" name="id" value={s.id} />
                            <button
                              type="submit"
                              className="text-slate-400 hover:text-red-600"
                              aria-label={`Delete ${s.name}`}
                            >
                              ×
                            </button>
                          </form>
                        )}
                      </span>
                    ))}

                    {editable && <SubcategoryForm categoryId={c.id} />}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
