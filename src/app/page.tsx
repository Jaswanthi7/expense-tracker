import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Root: bounce to the dashboard or the login page based on auth state. */
export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  redirect(user ? "/dashboard" : "/login");
}
