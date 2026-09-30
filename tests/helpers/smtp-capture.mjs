import net from "node:net";

/**
 * An SMTP server that records exactly what was transmitted — envelope and
 * DATA bytes — and nothing else. Tests assert on these bytes rather than on
 * a mail catcher's stored copy, which may add headers for display (Mailpit
 * adds a Bcc header from the envelope; the wire never carries one).
 *
 * `reject` makes it answer the next message with a given SMTP code.
 */
export async function startSmtpCapture({ port = 2526 } = {}) {
  const messages = [];
  let seq = 0;
  let rejectNext = null;

  const server = net.createServer((sock) => {
    let mode = "cmd", buf = "", env = { from: null, to: [] }, data = "";
    sock.write("220 capture ESMTP\r\n");
    sock.on("error", () => {});
    sock.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      while (true) {
        if (mode === "data") {
          const end = buf.indexOf("\r\n.\r\n");
          if (end === -1) { data += buf; buf = ""; return; }
          data += buf.slice(0, end + 2);
          buf = buf.slice(end + 5);
          mode = "cmd";
          if (rejectNext) {
            const code = rejectNext; rejectNext = null;
            sock.write(`${code} rejected by test\r\n`);
          } else {
            const queueId = `CAP${++seq}`;
            // Undo SMTP dot-stuffing so the stored bytes are the message itself.
            messages.push({ queueId, envelope: env, raw: data.replace(/\r\n\.\./g, "\r\n.") });
            sock.write(`250 2.0.0 Ok: queued as ${queueId}\r\n`);
          }
          env = { from: null, to: [] }; data = "";
          continue;
        }
        const nl = buf.indexOf("\r\n");
        if (nl === -1) return;
        const line = buf.slice(0, nl); buf = buf.slice(nl + 2);
        if (/^(EHLO|HELO)/i.test(line)) sock.write("250-capture\r\n250-SIZE 20971520\r\n250 8BITMIME\r\n");
        else if (/^MAIL FROM:/i.test(line)) { env.from = /<([^>]*)>/.exec(line)?.[1] ?? ""; sock.write("250 OK\r\n"); }
        else if (/^RCPT TO:/i.test(line)) { env.to.push(/<([^>]*)>/.exec(line)?.[1] ?? ""); sock.write("250 OK\r\n"); }
        else if (/^DATA/i.test(line)) { mode = "data"; sock.write("354 go ahead\r\n"); }
        else if (/^RSET/i.test(line)) { env = { from: null, to: [] }; sock.write("250 OK\r\n"); }
        else if (/^QUIT/i.test(line)) { sock.write("221 bye\r\n"); sock.end(); return; }
        else sock.write("250 OK\r\n");
      }
    });
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return {
    port,
    messages,
    reject: (code) => { rejectNext = code; },
    clear: () => { messages.length = 0; },
    close: () => new Promise((r) => server.close(r)),
  };
}
