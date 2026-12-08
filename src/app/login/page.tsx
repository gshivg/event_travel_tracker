import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import { GoogleButton } from "./google-button";
import { ThemeToggle } from "@/components/misc";

const errors: Record<string, string> = {
  not_invited: "This Google account is not on the invite list. Ask an admin to add your email on the Team page.",
  inactive: "Your access has been removed. Contact an admin.",
  auth: "Sign-in failed. Please try again.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const me = await getMe();
  if (me?.active) redirect("/");
  const { error } = await searchParams;
  const msg = typeof error === "string" ? errors[error] ?? errors.auth : null;

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="absolute top-4 right-4">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm space-y-6">
        <div className="space-y-1">
          <div className="text-xs font-medium uppercase tracking-wider text-muted">IEEE WANTS · IIT Roorkee</div>
          <h1 className="text-2xl font-semibold tracking-tight">Travel Desk</h1>
          <p className="text-sm text-muted">Accommodation and travel for our guests. Invited team members only.</p>
        </div>
        {msg && <p className="rounded-md bg-red-500/10 px-3 py-2 text-sm text-danger">{msg}</p>}
        <GoogleButton />
      </div>
    </main>
  );
}
