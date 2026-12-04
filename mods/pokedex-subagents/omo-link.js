#!/usr/bin/env bun
// Talks to a running OmO sub-agent (a senpi-task worker session) over its RPC host socket, the way
// `omo --attach` talks to a session, which can't reach workers: it lists them only with include_workers.
// Usage: bun omo-link.js say <socket> <durableSessionId> <message>
//        bun omo-link.js stop <socket> <durableSessionId>
// Prints one JSON line: {"ok":true,"sent":"steer"|"prompt"|"abort"} or {"ok":false,"error":"..."}.
// It attaches, acts and releases its attachment; the worker is retained on disconnect, so it keeps running.
import { randomUUID } from "node:crypto";

const [action, socket, durable, ...rest] = process.argv.slice(2);
const message = rest.join(" ");

function connect(path) {
  let buf = "";
  const decoder = new TextDecoder();
  const waiting = new Map();
  let sock;
  let pending = new Uint8Array(0);
  let closed = false;
  const flush = () => {
    while (pending.length) {
      const n = sock.write(pending);
      if (n <= 0) return;
      pending = pending.subarray(n);
    }
  };
  const ready = Bun.connect({
    unix: path,
    socket: {
      open(s) { sock = s; },
      data(_s, d) {
        buf += decoder.decode(d, { stream: true });
        for (let i; (i = buf.indexOf("\n")) >= 0;) {
          const line = buf.slice(0, i);
          buf = buf.slice(i + 1);
          let r;
          try { r = JSON.parse(line); } catch { continue; }
          if (r.type === "response" && waiting.has(r.id)) { waiting.get(r.id)(r); waiting.delete(r.id); }
        }
      },
      drain() { flush(); },
      error(_s, e) { closed = true; for (const done of waiting.values()) done({ success: false, error: String(e) }); waiting.clear(); },
      close() { closed = true; for (const done of waiting.values()) done({ success: false, error: "disconnected" }); waiting.clear(); },
    },
  });
  const request = async (command) => {
    await ready;
    const id = randomUUID();
    const answer = new Promise((resolve) => {
      waiting.set(id, resolve);
      setTimeout(() => { if (waiting.delete(id)) resolve({ success: false, error: `no answer to ${command.type}` }); }, 8000);
    });
    if (closed) {
      waiting.delete(id);
      throw new Error(`${command.type}: disconnected`);
    }
    const bytes = new TextEncoder().encode(JSON.stringify({ ...command, id }) + "\n");
    const joined = new Uint8Array(pending.length + bytes.length);
    joined.set(pending);
    joined.set(bytes, pending.length);
    pending = joined;
    flush();
    const r = await answer;
    if (!r.success) throw new Error(`${command.type}: ${r.error ?? "refused"}`);
    return r.data ?? {};
  };
  return { request, close: async () => { await ready; sock.end(); } };
}

async function main() {
  if (!["say", "stop"].includes(action) || !socket || !durable || (action === "say" && !message.trim())) {
    throw new Error("usage: omo-link.js say <socket> <durableSessionId> <message> | stop <socket> <durableSessionId>");
  }
  const link = connect(socket);
  try {
    const { sessions = [] } = await link.request({ type: "list_sessions", include_workers: true });
    const row = sessions.find((s) => s.durableSessionId === durable);
    if (!row) throw new Error("this sub-agent is no longer running on its host");
    await link.request({ type: "attach_session", sessionId: row.sessionId, durableSessionId: durable, expectedHostInstance: row.hostInstanceId });
    let sent;
    try {
      if (action === "stop") {
        await link.request({ type: "abort", sessionId: row.sessionId });
        sent = "abort";
      } else {
        const state = await link.request({ type: "get_state", sessionId: row.sessionId, observe: true });
        sent = state.isStreaming ? "steer" : "prompt";
        await link.request({ type: sent, sessionId: row.sessionId, message, clientMessageId: randomUUID() });
      }
    } finally {
      await link.request({ type: "release_attachment", sessionId: row.sessionId }).catch(() => {});
    }
    console.log(JSON.stringify({ ok: true, sent }));
  } finally {
    await link.close();
  }
}

main().then(() => process.exit(0), (error) => { console.log(JSON.stringify({ ok: false, error: error.message })); process.exit(1); });
