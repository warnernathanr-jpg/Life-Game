"use client";

import { Ban } from "lucide-react";
import { useTransition } from "react";
import { unblockPlayer } from "../actions";

/** Players you've blocked, with Unblock. Only shown when there are any. */
export function BlockedPlayers({ players }: { players: { player_id: string; display_name: string | null; city_name: string }[] }) {
  const [pending, start] = useTransition();
  return (
    <section className="card" aria-labelledby="blocked-h">
      <h2 id="blocked-h" className="flex items-center gap-2 font-semibold">
        <Ban className="size-4" aria-hidden /> Blocked players
      </h2>
      <ul className="mt-2 divide-y divide-line">
        {players.map((p) => (
          <li key={p.player_id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span className="min-w-0 break-words">
              {p.city_name}
              {p.display_name && <span className="block text-xs text-muted">{p.display_name}</span>}
            </span>
            <button type="button" className="btn-secondary min-h-10 shrink-0 px-3 py-1 text-sm" disabled={pending} onClick={() => start(async () => void (await unblockPlayer(p.player_id)))}>
              Unblock
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
