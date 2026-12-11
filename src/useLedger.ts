import { useCallback, useEffect, useRef, useState } from "react";
import {
  currentMonthKey,
  emptyLedger,
  materializeRecurring,
  mergeLedgers,
  parseLedger,
  serializeLedger,
  type Ledger,
} from "./ledger";
import { loadConfig, readRemote, resolveRepo, saveConfig, SyncError, writeRemote, type SyncConfig } from "./github";

const LEDGER_KEY = "ees.ledger.v2";
const DIRTY_KEY = "ees.dirty";

export type SyncStatus =
  | { state: "local" }
  | { state: "syncing" }
  | { state: "synced"; at: number }
  | { state: "offline" }
  | { state: "error"; message: string };

function loadLocal(): Ledger {
  try {
    const raw = localStorage.getItem(LEDGER_KEY);
    if (raw) return materializeRecurring(parseLedger(JSON.parse(raw)));
  } catch {}
  return emptyLedger();
}

function storeLocal(l: Ledger) {
  try {
    localStorage.setItem(LEDGER_KEY, JSON.stringify(l));
  } catch {}
}

function setDirty(v: boolean) {
  try {
    if (v) localStorage.setItem(DIRTY_KEY, "1");
    else localStorage.removeItem(DIRTY_KEY);
  } catch {}
}

function deviceName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iPad";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/Android/.test(ua)) return "Android";
  if (/Windows/.test(ua)) return "Windows";
  return "browser";
}

export function useLedger() {
  const [ledger, setLedgerState] = useState<Ledger>(loadLocal);
  const [config, setConfigState] = useState<SyncConfig | null>(loadConfig);
  const [status, setStatus] = useState<SyncStatus>(() => (loadConfig() ? { state: "syncing" } : { state: "local" }));

  const ledgerRef = useRef(ledger);
  const configRef = useRef(config);
  const running = useRef(false);
  const again = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const repoChecked = useRef(false);

  const commit = useCallback((next: Ledger) => {
    ledgerRef.current = next;
    storeLocal(next);
    setLedgerState(next);
  }, []);

  const sync = useCallback(async () => {
    const initial = configRef.current;
    if (!initial) {
      setStatus({ state: "local" });
      return true;
    }
    let cfg: SyncConfig = initial;
    if (running.current) {
      again.current = true;
      return false;
    }
    running.current = true;
    setStatus({ state: "syncing" });
    try {
      if (!repoChecked.current) {
        repoChecked.current = true;
        const fixed = await resolveRepo(cfg).catch(() => cfg);
        if (fixed !== cfg) {
          configRef.current = fixed;
          saveConfig(fixed);
          setConfigState(fixed);
          cfg = fixed;
        }
      }
      for (let attempt = 0; attempt < 4; attempt++) {
        const snapshot = ledgerRef.current;
        const remote = await readRemote(cfg);
        const remoteLedger = remote ? parseLedger(JSON.parse(remote.text)) : emptyLedger();
        const merged = materializeRecurring(mergeLedgers(snapshot, remoteLedger));
        const text = serializeLedger(merged);
        if (!remote || text !== remote.text) {
          try {
            await writeRemote(cfg, text, remote?.sha ?? null, `Registro aggiornato da ${deviceName()}`);
          } catch (e) {
            if (e instanceof SyncError && e.status === 409) continue;
            throw e;
          }
        }
        const latest = ledgerRef.current;
        if (latest === snapshot) {
          commit(merged);
          setDirty(false);
        } else {
          commit(mergeLedgers(latest, merged));
          again.current = true;
        }
        setStatus({ state: "synced", at: Date.now() });
        return true;
      }
      throw new SyncError("Troppi salvataggi in contemporanea, riprovo tra poco", 409);
    } catch (e) {
      if (e instanceof SyncError) setStatus({ state: "error", message: e.message });
      else if (!navigator.onLine || e instanceof TypeError) setStatus({ state: "offline" });
      else setStatus({ state: "error", message: e instanceof Error ? e.message : "Errore sconosciuto" });
      return false;
    } finally {
      running.current = false;
      if (again.current) {
        again.current = false;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void sync(), 400);
      }
    }
  }, [commit]);

  const scheduleSync = useCallback(
    (delay = 1200) => {
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void sync(), delay);
    },
    [sync],
  );

  const update = useCallback(
    (fn: (l: Ledger) => Ledger) => {
      const next = materializeRecurring(fn(ledgerRef.current));
      commit(next);
      setDirty(true);
      if (configRef.current) {
        setStatus({ state: "syncing" });
        scheduleSync();
      }
    },
    [commit, scheduleSync],
  );

  const setConfig = useCallback(
    (c: SyncConfig | null) => {
      configRef.current = c;
      saveConfig(c);
      setConfigState(c);
      if (c) void sync();
      else setStatus({ state: "local" });
    },
    [sync],
  );

  const deleteAll = useCallback(async () => {
    window.clearTimeout(timer.current);
    while (running.current) await new Promise((r) => window.setTimeout(r, 200));
    const now = Date.now();
    commit({ ...emptyLedger(), clearedAt: now, initialBalanceUpdatedAt: now, initialCashUpdatedAt: now });
    setDirty(true);
    if (configRef.current) {
      const ok = await sync();
      if (!ok) return false;
    }
    setConfig(null);
    setDirty(false);
    try {
      localStorage.removeItem("ees.welcome");
    } catch {}
    return true;
  }, [commit, sync, setConfig]);

  useEffect(() => {
    void sync();
    const onVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    const onOnline = () => void sync();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    window.addEventListener("focus", onVisible);
    const poll = window.setInterval(() => {
      if (document.visibilityState === "visible") void sync();
    }, 90_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("focus", onVisible);
      window.clearInterval(poll);
    };
  }, [sync]);

  const [monthKey, setMonthKey] = useState(currentMonthKey);
  useEffect(() => {
    const check = () => setMonthKey((cur) => (cur === currentMonthKey() ? cur : currentMonthKey()));
    const t = window.setInterval(check, 30_000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      window.clearInterval(t);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, []);
  useEffect(() => {
    const next = materializeRecurring(ledgerRef.current);
    if (next !== ledgerRef.current) {
      commit(next);
      setDirty(true);
      if (configRef.current) scheduleSync(300);
    }
  }, [monthKey, commit, scheduleSync]);

  useEffect(() => {
    const OLD = "Spesa alimentare";
    const l = ledgerRef.current;
    if (!l.transactions.some((t) => t.category === OLD) && !l.rules.some((r) => r.category === OLD)) return;
    const now = Date.now();
    update((cur) => ({
      ...cur,
      transactions: cur.transactions.map((t) => (t.category === OLD ? { ...t, category: "Spesa", updatedAt: now } : t)),
      rules: cur.rules.map((r) => (r.category === OLD ? { ...r, category: "Spesa", updatedAt: now } : r)),
    }));
  }, [update, ledger]);

  return { ledger, update, config, setConfig, status, syncNow: sync, deleteAll, monthKey };
}
