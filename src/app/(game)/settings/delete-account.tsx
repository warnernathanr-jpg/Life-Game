"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useConfirm } from "@/components/confirm";
import { deleteAccount } from "../actions";

/** Deletes the account and everything in it (Apple requires this inside the app). */
export function DeleteAccount() {
  const [words, setWords] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirm, confirmDialog] = useConfirm();
  const [pending, start] = useTransition();
  return (
    <>
      {confirmDialog}
      <section className="card border border-bad/40" aria-labelledby="del-h">
        <h2 id="del-h" className="flex items-center gap-2 font-semibold text-bad">
          <Trash2 className="size-4" aria-hidden /> Delete account
        </h2>
        <p className="mt-1 text-sm">
          This permanently deletes <strong>your account, city, tasks, goals, friends and history</strong>. It can&apos;t be undone.
        </p>
        <label className="mt-3 block">
          <span className="text-sm font-medium">Type <span className="font-mono">DELETE</span> to confirm</span>
          <input value={words} onChange={(e) => setWords(e.target.value)} autoComplete="off" autoCapitalize="characters" className="input mt-1" />
        </label>
        <button
          type="button"
          disabled={words !== "DELETE" || pending}
          onClick={async () => {
            setError(null);
            const ok = await confirm({ title: "Delete your account?", message: "Everything in it will be gone for good.", confirmLabel: "Delete account", tone: "danger" });
            if (!ok) return;
            start(async () => {
              const r = await deleteAccount(words);
              if (r && !r.ok) setError(r.error);
            });
          }}
          className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl bg-red-600 px-4 font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Trash2 className="size-4" aria-hidden /> {pending ? "Deleting…" : "Delete account"}
        </button>
        {error && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
      </section>
      <nav aria-label="About LifeCity" className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
        <Link href="/support" className="link">Support</Link>
        <Link href="/privacy" className="link">Privacy policy</Link>
        <Link href="/terms" className="link">Terms of use</Link>
      </nav>
    </>
  );
}
