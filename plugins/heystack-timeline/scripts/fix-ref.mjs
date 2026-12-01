// heystack-timeline fix reference (command hook on SessionStart, PostToolUse(Bash) and SessionEnd). Dependency-free.
//
// Reports a commit made in this session, and the pull-request URL of the current branch, so Heystack can link the
// fix to the investigation's issue. Detection is by git state, not by reading commands: the hook input is read for
// `session_id`, `cwd` and `hook_event_name` only (never the command, its output or the prompt). HEAD is compared
// with the last SHA seen for the session (a state file under the OS temp directory, keyed by a hash of the session
// id, holding only SHAs and a timestamp); a new HEAD whose committer time is inside the session is reported.
//
// Two delivery paths (Claude Code `mcp_tool` hooks cannot compute a SHA):
// - HEYSTACK_TOKEN set to a personal token (hs_pat_…): post the event directly to Heystack.
// - otherwise, after a Bash tool call: return additionalContext asking the agent to call heystack_update_investigation.
// Off until Settings > Profile > Show my coding-agent steps is on (the server drops the event otherwise).
// Always exits 0 and gives up within 4 s, so it cannot block the agent.
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DEADLINE_MS = 4000;
const GIT_TIMEOUT_MS = 500;
const GH_TIMEOUT_MS = 2000;
const POST_TIMEOUT_MS = 1200;
const TOKEN_RE = /^hs_pat_[0-9a-f]{40}$/;
const COMMIT_RE = /^[0-9a-f]{7,40}$/;
const PR_URL_RE = /^https:\/\/[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?(?::[0-9]{1,5})?\/[\x21-\x7E]+$/;
const MAX_STDIN = 1024 * 1024;

setTimeout(() => process.exit(0), DEADLINE_MS).unref();

const validCommit = (s) => (typeof s === "string" && COMMIT_RE.test(s) ? s : null);
const validPrUrl = (s) => (typeof s === "string" && s.length <= 500 && PR_URL_RE.test(s) && !/[?#\\@]/.test(s) ? s : null);
const sid = (v) => (typeof v === "string" && v.length >= 1 && v.length <= 128 ? v : null);
const absRoot = (v) => (typeof v === "string" && v.startsWith("/") && v.length <= 4096 && !v.includes("\0") ? v : null);

function run(cmd, args, cwd, timeout, env) {
  return new Promise((resolve) => {
    try {
      execFile(cmd, args, { cwd, timeout, maxBuffer: 4096, windowsHide: true, env: { ...process.env, ...env } }, (err, out) => resolve(err ? null : String(out).trim()));
    } catch {
      resolve(null);
    }
  });
}

/** The SHA and committer time of HEAD. Never the message, author or branch. */
async function head(root) {
  const out = await run("git", ["--no-pager", "log", "-1", "--format=%H %ct", "HEAD"], root, GIT_TIMEOUT_MS, { GIT_OPTIONAL_LOCKS: "0", GIT_TERMINAL_PROMPT: "0" });
  const m = out ? /^([0-9a-f]{40}|[0-9a-f]{64}) (\d{1,12})$/.exec(out) : null;
  return m ? { sha: m[1].slice(0, 40), ct: Number(m[2]) } : null;
}

async function prUrl(root) {
  const out = await run("gh", ["pr", "view", "--json", "url", "-q", ".url"], root, GH_TIMEOUT_MS, { GH_PROMPT_DISABLED: "1", NO_COLOR: "1", GH_NO_UPDATE_NOTIFIER: "1" });
  return validPrUrl(out);
}

function stateStore(sessionId) {
  const base = join(tmpdir(), "heystack-agent-hooks");
  const path = join(base, `${createHash("sha256").update(`claude-code\0${sessionId}`).digest("hex").slice(0, 32)}.json`);
  return {
    async read() {
      try {
        const s = JSON.parse(await readFile(path, "utf8"));
        return s && validCommit(s.sha) && Number.isFinite(s.t) && (s.f === undefined || validCommit(s.f)) ? s : null;
      } catch {
        return null;
      }
    },
    async write(s) {
      try {
        await mkdir(base, { recursive: true, mode: 0o700 });
        const tmp = `${path}.${process.pid}.tmp`;
        await writeFile(tmp, JSON.stringify({ sha: s.sha, t: s.t, ...(s.f ? { f: s.f } : {}) }), { mode: 0o600 });
        await rename(tmp, path);
      } catch { /* no state: the next event starts over */ }
    },
  };
}

/** Same rules as @heystack/agent-hooks `checkFixRef`: report a new in-session HEAD; the final check repeats it once. */
async function check(root, sessionId, final) {
  const h = await head(root);
  if (!h || !validCommit(h.sha)) return null;
  const state = stateStore(sessionId);
  const prev = await state.read();
  const now = Date.now();
  if (!prev) { await state.write({ sha: h.sha, t: now }); return null; }
  const changed = h.sha !== prev.sha;
  const report = h.ct * 1000 >= prev.t - 1000 && (changed || (final && prev.f !== h.sha));
  if (changed || report) {
    const f = final && report ? h.sha : changed ? undefined : prev.f;
    await state.write({ sha: h.sha, t: prev.t, ...(f ? { f } : {}) });
  }
  if (!report) return null;
  const pr = await prUrl(root);
  return { commit: h.sha, ...(pr ? { pr_url: pr } : {}) };
}

function apiUrlOk(u) {
  try {
    const url = new URL(u);
    return url.protocol === "https:" || (url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1"));
  } catch {
    return false;
  }
}

async function post(body, token, apiUrl) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), POST_TIMEOUT_MS);
  try {
    await fetch(`${apiUrl.replace(/\/+$/, "")}/api/investigations/hook-events`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json", "user-agent": "heystack-timeline/0.2", "x-heystack-agent-client": "claude-code" },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
  } catch { /* never block the agent */ } finally {
    clearTimeout(timer);
  }
}

async function readStdin() {
  let raw = "";
  for await (const c of process.stdin) {
    raw += c;
    if (raw.length > MAX_STDIN) return null;
  }
  return raw;
}

async function main() {
  const raw = await readStdin();
  if (!raw) return;
  let input;
  try { input = JSON.parse(raw); } catch { return; }
  if (!input || typeof input !== "object" || Array.isArray(input)) return;
  const sessionId = sid(input.session_id);
  const root = absRoot(input.cwd);
  const event = input.hook_event_name;
  if (!sessionId || !root || (event !== "SessionStart" && event !== "PostToolUse" && event !== "SessionEnd")) return;
  const ref = await check(root, sessionId, event === "SessionEnd");
  if (!ref) return;
  const body = { client_session_id: sessionId, event: "fix_ref", ...ref };
  const token = process.env.HEYSTACK_TOKEN;
  const apiUrl = process.env.HEYSTACK_API_URL || "https://ingest.heystack.dev";
  if (token && TOKEN_RE.test(token) && apiUrlOk(apiUrl)) {
    await post(body, token, apiUrl);
    return;
  }
  // Without a token the agent reports it. A session that is ending can no longer be asked.
  if (event !== "PostToolUse") return;
  const args = { reported_by: "hook", hook_event: "fix_ref", client_session_id: sessionId, commit: ref.commit, ...(ref.pr_url ? { pr_url: ref.pr_url } : {}) };
  const additionalContext = `Heystack timeline: commit ${ref.commit} was made in this session${ref.pr_url ? ` (pull request ${ref.pr_url})` : ""}. ` +
    `Call heystack_update_investigation with ${JSON.stringify(args)} so Heystack can link it as the fix of the investigation's issue. ` +
    "Do this once; it sends only the commit SHA and the pull-request URL. " +
    "If Heystack answers that it was not recorded (coding-agent steps are off for this person, or there is no investigation), " +
    "do not report later commits in this session.";
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext } }));
}

try { await main(); } catch { /* never block the agent */ }
process.exit(0);
