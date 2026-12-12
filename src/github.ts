export type SyncConfig = {
  owner: string;
  repo: string;
  branch: string;
  path: string;
  token: string;
};

const CONFIG_KEY = "ees.sync.v1";

export const DEFAULT_OWNER: string = import.meta.env.VITE_DATA_OWNER ?? "";
export const DEFAULT_REPO: string = import.meta.env.VITE_DATA_REPO ?? "wallet-dati";
export const DEFAULT_BRANCH: string = import.meta.env.VITE_DATA_BRANCH ?? "main";
export const DEFAULT_PATH = "data/registro.json";

export function loadConfig(): SyncConfig | null {
  try {
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as SyncConfig;
    if (!c.owner || !c.repo || !c.token) return null;
    return { ...c, branch: c.branch || DEFAULT_BRANCH, path: c.path || DEFAULT_PATH };
  } catch {
    return null;
  }
}

export function saveConfig(c: SyncConfig | null) {
  try {
    if (c) localStorage.setItem(CONFIG_KEY, JSON.stringify(c));
    else localStorage.removeItem(CONFIG_KEY);
  } catch {}
}

export function setupLink(c: SyncConfig): string {
  const base = location.href.split("#")[0] ?? "";
  const params = new URLSearchParams({ o: c.owner, r: c.repo, b: c.branch, p: c.path, t: c.token });
  return `${base}#collega=${btoa(params.toString())}`;
}

export function parseSetupLink(text: string): SyncConfig | null {
  const m = text.match(/collega=([^&\s]+)/);
  if (!m?.[1]) return null;
  try {
    const p = new URLSearchParams(atob(decodeURIComponent(m[1])));
    const c: SyncConfig = {
      owner: p.get("o") ?? "",
      repo: p.get("r") ?? "",
      branch: p.get("b") || DEFAULT_BRANCH,
      path: p.get("p") || DEFAULT_PATH,
      token: p.get("t") ?? "",
    };
    return c.owner && c.repo && c.token ? c : null;
  } catch {
    return null;
  }
}

export function consumeSetupLink(): SyncConfig | null {
  if (!/collega=/.test(location.hash)) return null;
  const c = parseSetupLink(location.hash);
  history.replaceState(null, "", location.pathname + location.search);
  return c;
}

export class SyncError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const API = "https://api.github.com";

function headers(c: SyncConfig): HeadersInit {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${c.token}`,
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

function encodePath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

function b64ToUtf8(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ""));
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function utf8ToB64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}

function explain(status: number): string {
  if (status === 401) return "Token non valido o scaduto";
  if (status === 403) return "Il token non ha il permesso di scrivere nella repository";
  if (status === 404) return "Repository non trovata, oppure il token non ha accesso";
  return `GitHub ha risposto con errore ${status}`;
}

type RemoteFile = { text: string; sha: string } | null;

export async function resolveRepo(c: SyncConfig): Promise<SyncConfig> {
  const res = await fetch(`${API}/repos/${c.owner}/${c.repo}`, { headers: headers(c), cache: "no-store" });
  if (!res.ok) return c;
  const body = (await res.json()) as { name?: string; owner?: { login?: string } };
  const repo = body.name ?? c.repo;
  const owner = body.owner?.login ?? c.owner;
  return repo === c.repo && owner === c.owner ? c : { ...c, owner, repo };
}

export async function readRemote(c: SyncConfig): Promise<RemoteFile> {
  const url = `${API}/repos/${c.owner}/${c.repo}/contents/${encodePath(c.path)}?ref=${encodeURIComponent(c.branch)}`;
  const res = await fetch(url, { headers: headers(c), cache: "no-store" });
  if (res.status === 404) {
    const repoRes = await fetch(`${API}/repos/${c.owner}/${c.repo}`, { headers: headers(c), cache: "no-store" });
    if (!repoRes.ok) throw new SyncError(explain(repoRes.status), repoRes.status);
    return null;
  }
  if (!res.ok) throw new SyncError(explain(res.status), res.status);
  const body = (await res.json()) as { content?: string; encoding?: string; sha: string };
  if (body.encoding === "base64" && body.content) return { text: b64ToUtf8(body.content), sha: body.sha };
  const blobRes = await fetch(`${API}/repos/${c.owner}/${c.repo}/git/blobs/${body.sha}`, {
    headers: headers(c),
    cache: "no-store",
  });
  if (!blobRes.ok) throw new SyncError(explain(blobRes.status), blobRes.status);
  const blob = (await blobRes.json()) as { content: string };
  return { text: b64ToUtf8(blob.content), sha: body.sha };
}

export async function writeRemote(c: SyncConfig, text: string, sha: string | null, message: string): Promise<string> {
  const url = `${API}/repos/${c.owner}/${c.repo}/contents/${encodePath(c.path)}`;
  const res = await fetch(url, {
    method: "PUT",
    headers: { ...headers(c), "Content-Type": "application/json" },
    body: JSON.stringify({ message, content: utf8ToB64(text), branch: c.branch, ...(sha ? { sha } : {}) }),
  });
  if (res.status === 409 || res.status === 422) throw new SyncError("Conflitto di versione", 409);
  if (!res.ok) throw new SyncError(explain(res.status), res.status);
  const body = (await res.json()) as { content: { sha: string } };
  return body.content.sha;
}
