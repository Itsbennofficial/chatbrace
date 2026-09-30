/**
 * A signed-in session for integration tests, made the way a real user makes
 * one — sign up over HTTP, then sign in — except that email verification is
 * marked done directly in the database instead of clicking a link.
 */
export async function signedInUser(base, db, s, eq, email, password = "correct-horse-battery-staple") {
  const up = await fetch(`${base}/api/auth/sign-up/email`, {
    method: "POST", headers: { "Content-Type": "application/json", Origin: base },
    body: JSON.stringify({ email, password, name: email.split("@")[0] }),
  });
  if (!up.ok && up.status !== 422) throw new Error(`sign-up ${up.status}: ${await up.text()}`);
  await db.update(s.users).set({ emailVerified: true }).where(eq(s.users.email, email));

  const res = await fetch(`${base}/api/auth/sign-in/email`, {
    method: "POST", headers: { "Content-Type": "application/json", Origin: base },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`sign-in ${res.status}: ${await res.text()}`);
  const cookie = res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const [user] = await db.select().from(s.users).where(eq(s.users.email, email));
  return { cookie, user };
}
