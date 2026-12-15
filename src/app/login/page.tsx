import { redirect } from "next/navigation";
import { Wordmark } from "@/components/ui";
import { hasSupabase, supabaseServer } from "@/lib/supabase";

async function signIn(form: FormData) {
  "use server";
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
  });
  if (error) redirect("/login?error=1");
  redirect("/");
}

export default async function Login({ searchParams }: PageProps<"/login">) {
  if (!hasSupabase) redirect("/");
  const { error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-[400px] flex-col justify-center gap-6 px-6">
      <Wordmark />
      <div>
        <h1 className="display text-[40px]">Sign in</h1>
        <p className="mt-2 text-sm font-medium text-muted">The kitchen iPad signs in once with the family account and stays signed in.</p>
      </div>
      <form action={signIn} className="flex flex-col gap-3">
        <input name="email" type="email" autoComplete="email" required placeholder="Email" className="rounded-btn border border-line bg-card px-4 py-3.5 font-semibold" />
        <input name="password" type="password" autoComplete="current-password" required placeholder="Password" className="rounded-btn border border-line bg-card px-4 py-3.5 font-semibold" />
        {error && <p className="text-sm font-semibold" role="alert">That email and password didn&apos;t match.</p>}
        <button className="mt-1 rounded-btn bg-volt py-4 font-black uppercase italic text-onvolt">Sign in</button>
      </form>
    </main>
  );
}
