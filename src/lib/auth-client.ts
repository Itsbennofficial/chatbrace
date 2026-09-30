"use client";

import { createAuthClient } from "better-auth/react";

/**
 * No baseURL on purpose: in the browser it defaults to the page's own origin,
 * which is always right. Passing NEXT_PUBLIC_SITE_URL here would bake the
 * BUILD machine's value into the bundle — a build made on a laptop would send
 * every visitor's sign-in to http://localhost:3000.
 */
export const authClient = createAuthClient();

export const { signIn, signUp, signOut, useSession } = authClient;
