import { createServer } from "node:http";
import { createHmac } from "node:crypto";

/**
 * A Paystack stand-in faithful enough to break billing code that is wrong:
 *
 *  - charges can come back success, failed, or PENDING and resolve later
 *  - a charge can be "lost in transit": the request times out and Paystack
 *    never records it, so verify answers "Transaction reference not found"
 *  - amounts can be tampered, to prove settle() refuses a mismatch
 *  - duplicate references are rejected, as the real API does
 *
 * Webhooks are signed exactly like Paystack's: HMAC-SHA512 of the raw body
 * with the SECRET KEY.
 */
export async function startPaystackStub({ port = 4320, secret = "sk_test_stub" } = {}) {
  const txs = new Map();          // reference -> transaction
  const calls = { initialize: 0, verify: 0, charge: 0 };
  const plan = [];                // queued outcomes for charge_authorization
  let authSeq = 0;

  const send = (res, code, body) => {
    res.writeHead(code, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  const card = (email) => ({
    authorization_code: `AUTH_${++authSeq}`, reusable: true,
    brand: "visa", last4: "4081", exp_month: "12", exp_year: "2030",
  });

  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      if (req.headers.authorization !== `Bearer ${secret}` && !req.url.startsWith("/checkout/")) {
        return send(res, 401, { status: false, message: "Invalid key" });
      }
      const url = new URL(req.url, "http://stub");
      const json = body ? JSON.parse(body) : {};

      if (req.method === "POST" && url.pathname === "/transaction/initialize") {
        calls.initialize++;
        if (txs.has(json.reference)) return send(res, 400, { status: false, message: "Duplicate Transaction Reference" });
        txs.set(json.reference, {
          reference: json.reference, amount: Number(json.amount), currency: json.currency,
          status: "abandoned", metadata: json.metadata, customer: { email: json.email, customer_code: "CUS_stub" },
          callback_url: json.callback_url,
        });
        return send(res, 200, { status: true, message: "ok", data: {
          authorization_url: `http://localhost:${port}/checkout/${json.reference}`,
          access_code: `ac_stub_${json.reference}`,
          reference: json.reference,
        } });
      }

      // The hosted payment page: ?outcome=success|failed, then back to the merchant.
      if (req.method === "GET" && url.pathname.startsWith("/checkout/")) {
        const ref = decodeURIComponent(url.pathname.slice("/checkout/".length));
        const tx = txs.get(ref);
        if (!tx) return send(res, 404, { status: false, message: "no such checkout" });
        const outcome = url.searchParams.get("outcome") ?? "success";
        tx.status = outcome;
        if (outcome === "success") tx.authorization = card(tx.customer.email);
        res.writeHead(302, { Location: `${tx.callback_url}?trxref=${ref}&reference=${ref}` });
        return res.end();
      }

      if (req.method === "GET" && url.pathname.startsWith("/transaction/verify/")) {
        calls.verify++;
        const ref = decodeURIComponent(url.pathname.slice("/transaction/verify/".length));
        const tx = txs.get(ref);
        if (!tx) return send(res, 400, { status: false, message: "Transaction reference not found" });
        return send(res, 200, { status: true, message: "Verification successful", data: tx });
      }

      if (req.method === "POST" && url.pathname === "/transaction/charge_authorization") {
        calls.charge++;
        const step = plan.shift() ?? { status: "success" };
        if (step.lost) {
          // Simulate the request never arriving: record nothing, hang up.
          req.socket.destroy();
          return;
        }
        if (txs.has(json.reference)) return send(res, 400, { status: false, message: "Duplicate Transaction Reference" });
        const tx = {
          reference: json.reference,
          amount: step.amount ?? Number(json.amount),
          currency: json.currency,
          status: step.status,
          gateway_response: step.status === "failed" ? "Insufficient Funds" : step.status === "success" ? "Approved" : "Pending",
          metadata: json.metadata,
          customer: { email: json.email, customer_code: "CUS_stub" },
          authorization: { authorization_code: json.authorization_code, reusable: true, brand: "visa", last4: "4081", exp_month: "12", exp_year: "2030" },
        };
        txs.set(json.reference, tx);
        return send(res, 200, { status: true, message: "Charge attempted", data: tx });
      }

      send(res, 404, { status: false, message: "stub: unknown route" });
    });
  });

  await new Promise((r) => server.listen(port, r));
  return {
    url: `http://localhost:${port}`,
    secret,
    txs,
    calls,
    /** Queue what the next charge_authorization calls return. */
    queueCharges: (...steps) => plan.push(...steps),
    /** Resolve a pending transaction later, as Paystack does. */
    resolve: (reference, status) => { const t = txs.get(reference); if (t) t.status = status; },
    /** Tamper with what Paystack reports, to prove settle() refuses it. */
    tamper: (reference, fields) => Object.assign(txs.get(reference), fields),
    sign: (raw) => createHmac("sha512", secret).update(raw).digest("hex"),
    reset: () => { txs.clear(); plan.length = 0; calls.initialize = calls.verify = calls.charge = 0; },
    close: () => new Promise((r) => server.close(r)),
  };
}
