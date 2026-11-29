import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const port = process.env.SMOKE_PORT || "3100";
const baseUrl = "http://127.0.0.1:" + port;
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "--hostname", "127.0.0.1", "--port", port],
  {
    env: { ...process.env, NODE_ENV: "production", PORT: port },
    stdio: ["ignore", "pipe", "pipe"],
  },
);

let serverLog = "";
server.stdout.on("data", (chunk) => { serverLog = (serverLog + chunk.toString()).slice(-8000); });
server.stderr.on("data", (chunk) => { serverLog = (serverLog + chunk.toString()).slice(-8000); });

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForServer() {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error("Next.js server exited early.\n" + serverLog);
    }
    try {
      const response = await fetch(baseUrl + "/api/health");
      if (response.ok) return;
    } catch {
      // The server is still starting.
    }
    await delay(300);
  }
  throw new Error("Next.js server did not become ready.\n" + serverLog);
}

function sessionCookie(response) {
  const values = typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [response.headers.get("set-cookie") || ""];
  const header = values.find((value) => value.startsWith("nmctv_session="));
  assert.ok(header, "Expected the server to issue an NMCTV session cookie.");
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Lax/i);
  assert.match(header, /Secure/i);
  return header.split(";")[0];
}

async function postJson(path, payload, cookie) {
  return fetch(baseUrl + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(payload),
  });
}

try {
  await waitForServer();

  const guestWorkspace = await fetch(baseUrl + "/workspace", { redirect: "manual" });
  assert.ok([307, 308].includes(guestWorkspace.status), "Guests must be redirected away from the workspace.");
  assert.match(guestWorkspace.headers.get("location") || "", /\/login/);

  const email = "ci-" + crypto.randomUUID() + "@example.test";
  const password = "NMCTV-CI-Strong-Password-2026!";
  const registration = await postJson("/api/auth/register", {
    displayName: "CI Account",
    email,
    password,
  });
  assert.equal(registration.status, 201, "Registration must create an account.");
  const firstCookie = sessionCookie(registration);

  const authenticated = await fetch(baseUrl + "/api/auth/me", {
    headers: { cookie: firstCookie },
  });
  assert.equal(authenticated.status, 200, "The new session must authenticate.");
  const authData = await authenticated.json();
  assert.equal(authData.user.email, email);

  const protectedWorkspace = await fetch(baseUrl + "/workspace", {
    headers: { cookie: firstCookie },
  });
  assert.equal(protectedWorkspace.status, 200, "An authenticated session must open the workspace.");

  const duplicate = await postJson("/api/auth/register", { email, password });
  assert.equal(duplicate.status, 409, "Duplicate email registration must be rejected.");

  const logout = await postJson("/api/auth/logout", {}, firstCookie);
  assert.equal(logout.status, 200, "Logout endpoint must revoke the current session.");

  const revoked = await fetch(baseUrl + "/api/auth/me", {
    headers: { cookie: firstCookie },
  });
  assert.equal(revoked.status, 401, "A logged-out session must no longer authenticate.");

  const login = await postJson("/api/auth/login", { email, password });
  assert.equal(login.status, 200, "Valid credentials must sign in.");
  const secondCookie = sessionCookie(login);

  const relogin = await fetch(baseUrl + "/api/auth/me", {
    headers: { cookie: secondCookie },
  });
  assert.equal(relogin.status, 200, "The new login session must authenticate.");

  process.stdout.write("NMCTV auth smoke test passed: registration, session, protected workspace, logout and login.\n");
} catch (error) {
  process.stderr.write((error instanceof Error ? error.stack : String(error)) + "\n");
  process.stderr.write(serverLog + "\n");
  process.exitCode = 1;
} finally {
  server.kill("SIGTERM");
  await Promise.race([
    new Promise((resolve) => server.once("exit", resolve)),
    delay(5000),
  ]);
}
