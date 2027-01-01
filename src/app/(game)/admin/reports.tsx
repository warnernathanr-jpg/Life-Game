"use client";

import { useState, useTransition } from "react";
import { resolveReport } from "../actions";

const REASON: Record<string, string> = { name: "Offensive name", harassment: "Harassment", cheating: "Cheating", other: "Something else" };

export type Report = { id: number; when: string; reason: string; email: string | null; names: string; reporter: string | null };

/** Open player reports: clear the player's names, or close the report as fine. */
export function Reports({ reports }: { reports: Report[] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const resolve = (id: number, clear: boolean) =>
    start(async () => {
      const r = await resolveReport(id, clear);
      setError(r.ok ? null : r.error);
    });
  return (
    <section className={`card ${reports.length ? "border-bad/50" : ""}`} aria-labelledby="reports-h">
      <h2 id="reports-h" className="font-semibold">Player reports ({reports.length})</h2>
      <p className="text-xs text-muted">The terms promise a look within 24 hours.</p>
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
      <ul className="divide-y divide-line">
        {reports.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <div className="min-w-0">
              <p className="font-semibold break-words">{REASON[r.reason] ?? r.reason}: {r.names}</p>
              <p className="text-xs break-all text-muted">{r.email} · reported by {r.reporter ?? "a deleted account"} · {r.when}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" disabled={pending} className="btn-primary min-h-10 px-3 py-1 text-sm" onClick={() => resolve(r.id, true)}>Clear names</button>
              <button type="button" disabled={pending} className="btn-secondary min-h-10 px-3 py-1 text-sm" onClick={() => resolve(r.id, false)}>Close</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
