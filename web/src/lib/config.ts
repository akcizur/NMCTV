export const appConfig = {
  name: "NMCTV",
  version: "1.0.0",
  description: "A connected media platform, built web-first.",
} as const;

export function getPublicAppUrl(): string {
  return process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
}
