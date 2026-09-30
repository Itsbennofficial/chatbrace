/**
 * The server the integration suite runs against: the production build,
 * with both upstreams stubbed and a known founder address.
 *
 *   npm run build && npm run test:serve     # leave running
 *   npm run test:integration                # in another terminal
 */
import { spawn } from "node:child_process";
import { startStub } from "./stub-provider.mjs";
import { startPaystackStub } from "./stub-paystack.mjs";

export const TEST_ADMIN = "founder@admin-test.invalid";

await startStub({ port: 4319 });
await startPaystackStub({ port: 4330 });

const env = {
  ...process.env,
  PORT: "3000",
  OPENROUTER_API_KEY: "stub",
  OPENROUTER_BASE_URL: "http://localhost:4319/api/v1",
  PAYSTACK_SECRET_KEY: "sk_test_stub",
  PAYSTACK_BASE_URL: "http://localhost:4330",
  ADMIN_EMAILS: TEST_ADMIN,
};

const child = spawn("npx", ["next", "start"], { env, stdio: "inherit" });
const stop = () => { child.kill("SIGTERM"); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
child.on("exit", (code) => process.exit(code ?? 0));
