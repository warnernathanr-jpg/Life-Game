"use client";

// Getting started's "Name your city" step: a name box right in the guide (the card and the full-screen bubble).
import { useState, useTransition } from "react";
import { renameCity } from "@/app/(game)/actions";
import { track } from "@/lib/analytics";
import { haptic } from "@/lib/native";

export function NameCityForm({ where, onNamed }: { where: "card" | "city"; onNamed?: () => void }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const id = `city-name-${where}`;
  return (
    <form
      className="mt-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        track("tutorial_cta", { step: "name", action: "save_name", where });
        start(async () => {
          const r = await renameCity(name);
          if (!r.ok) return setError(r.error);
          haptic("success");
          onNamed?.();
        });
      }}
    >
      <label htmlFor={id} className="sr-only">City name</label>
      <div className="flex gap-2">
        <input
          id={id}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          placeholder="e.g. Maple Bay"
          autoComplete="off"
          autoCapitalize="words"
          enterKeyHint="done"
          aria-describedby={error ? `${id}-error` : undefined}
          className="input min-w-0 flex-1"
        />
        <button type="submit" disabled={pending || !name.trim()} className="btn-primary min-h-10 shrink-0 px-3 py-1 text-sm">
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
      {error && <p id={`${id}-error`} role="alert" className="mt-1 text-sm text-bad">{error}</p>}
    </form>
  );
}
