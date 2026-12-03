import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/src/lib/auth";
import AuthForm from "./auth-form";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const [cookieStore, requestHeaders] = await Promise.all([cookies(), headers()]);
  const cookieLocale = cookieStore.get("nmctv_locale")?.value;
  const preferred = requestHeaders.get("accept-language")?.split(",")
    .map((item) => item.split(";")[0].trim().toLowerCase())
    .find((item) => item.startsWith("cs") || item.startsWith("en"));
  const czech = cookieLocale === "cs" || (!cookieLocale && preferred?.startsWith("cs"));
  return {
    title: czech ? "Přihlášení" : "Sign in",
    description: czech
      ? "Přístup k vašemu mediálnímu workspace Czumio."
      : "Access your Czumio media workspace.",
  };
}

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/workspace");
  return <AuthForm />;
}
