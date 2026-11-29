import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/src/lib/auth";
import AuthForm from "./auth-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sign in",
  description: "Access your NMCTV media workspace.",
};

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/workspace");
  return <AuthForm />;
}
