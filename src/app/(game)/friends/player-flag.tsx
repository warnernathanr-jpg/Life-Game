"use client";

import { Flag } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { blockPlayer, reportPlayer, type ReportReason } from "../actions";

const REASONS: { id: ReportReason; label: string }[] = [
  { id: "name", label: "Offensive name or city name" },
  { id: "harassment", label: "Harassment" },
  { id: "cheating", label: "Cheating" },
  { id: "other", label: "Something else" },
];

/** The flag beside another player: report them, block them, or both. */
export function PlayerFlag({ id, cityName }: { id: string; cityName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label={`Report or block ${cityName}`}
        onClick={() => setOpen(true)}
        className="flex size-10 shrink-0 items-center justify-center rounded-lg text-faint hover:bg-raised hover:text-ink"
      >
        <Flag className="size-4" aria-hidden />
      </button>
      {open && createPortal(<FlagDialog id={id} cityName={cityName} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function FlagDialog({ id, cityName, onClose }: { id: string; cityName: string; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [block, setBlock] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function send() {
    setError(null);
    start(async () => {
      if (reason) {
        const r = await reportPlayer(id, reason);
        if (!r.ok) return setError(r.error);
      }
      // Blocking last: it takes this player, and so this dialog, off the page.
      if (block) {
        const r = await blockPlayer(id);
        if (!r.ok) return setError(r.error);
        return onClose();
      }
      setDone("Thanks. We'll look at it within 24 hours.");
    });
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="flag-h" className="w-full max-w-sm rounded-2xl bg-surface p-5 text-ink shadow-2xl ring-1 ring-line" onClick={(e) => e.stopPropagation()}>
        <h2 id="flag-h" className="text-lg font-bold break-words">Report or block {cityName}</h2>
        {done ? (
          <>
            <p role="status" className="mt-2 text-sm text-good">{done}</p>
            <button type="button" className="btn-primary mt-4 w-full" onClick={onClose}>Close</button>
          </>
        ) : (
          <>
            <fieldset className="mt-3 space-y-1">
              <legend className="text-sm font-medium">What&apos;s wrong?</legend>
              {REASONS.map((r) => (
                <label key={r.id} className="flex min-h-10 cursor-pointer items-center gap-3 text-sm">
                  <input type="radio" name="flag-reason" className="size-5 accent-[var(--t-accent)]" checked={reason === r.id} onChange={() => setReason(r.id)} />
                  {r.label}
                </label>
              ))}
            </fieldset>
            <label className="mt-2 flex cursor-pointer items-start gap-3 border-t border-line pt-3 text-sm">
              <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--t-accent)]" checked={block} onChange={(e) => setBlock(e.target.checked)} />
              <span>
                Block this player
                <span className="block text-xs text-muted">You won&apos;t see each other&apos;s cities, and they can&apos;t send you requests. You can undo it in Settings.</span>
              </span>
            </label>
            {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary min-h-11 px-4" onClick={onClose}>Cancel</button>
              <button type="button" className="btn-primary min-h-11 px-4" disabled={pending || (!reason && !block)} onClick={send}>
                {pending ? "Sending…" : reason ? "Send report" : "Block"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
