"use client";

// The Getting started card shown at the top of the app until the guide is finished (and its reward claimed) or skipped.
// It lists the steps, ticks the ones already done and shows how to do the next one, with a button that goes there.
// The first three steps happen right here: pick a suggested task (or write your own), check it off, then name the city.
import { haptic } from "@/lib/native";
import { Check, Gift, PartyPopper, Pencil, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { addStarterTask, claimReward, completeTask, hideTutorial } from "@/app/(game)/actions";
import { NameCityForm } from "@/components/name-city-form";
import { CoinIcon, ItemIcon } from "@/components/icons";
import { track, trackOnce } from "@/lib/analytics";
import { STARTER_TASKS, TUTORIAL_REWARD, TUTORIAL_STEPS, currentStep, type GuideTask, type TutorialState } from "@/lib/tutorial";

export function GettingStarted({ state, guideTask }: { state: TutorialState; guideTask?: GuideTask | null }) {
  const [pending, start] = useTransition();
  const [claimed, setClaimed] = useState(false);
  const [earned, setEarned] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [namedHere, setNamedHere] = useState(false); // the coins from the check-off were already announced on that step
  const next = currentStep(state);
  const doneCount = TUTORIAL_STEPS.filter((s) => s.done(state)).length;
  const stepId = next?.id ?? "claim";
  useEffect(() => {
    trackOnce(`guide:${stepId}`, "tutorial_shown", { step: stepId, where: "card" });
  }, [stepId]);

  function pickStarter(key: string) {
    setError(null);
    track("tutorial_cta", { step: "task", action: `starter_${key}` });
    start(async () => {
      const r = await addStarterTask(key);
      if (!r.ok) setError(r.error);
    });
  }

  function checkOff(task: GuideTask) {
    setError(null);
    track("tutorial_cta", { step: "check", action: "check_in_card" });
    start(async () => {
      const r = await completeTask(task.id, task.slot, "guide");
      if (r.ok) {
        haptic("success");
        setEarned(r.coins + r.dailyBonus);
      } else setError(r.error);
    });
  }

  if (claimed) {
    return (
      <section className="card mb-6 border-good/50" role="status">
        <p className="flex items-center gap-2 font-semibold text-good">
          <Sparkles className="size-5" aria-hidden /> +{TUTORIAL_REWARD} coins. Your town is up and running!
        </p>
        <p className="mt-1 text-sm text-muted">Keep checking off tasks to earn more, and build whatever you like.</p>
      </section>
    );
  }

  return (
    <section className="card mb-6 border-accent/60" aria-labelledby="gs-h">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id="gs-h" className="font-semibold">Getting started</h2>
          <p className="text-xs text-muted">
            {doneCount} of {TUTORIAL_STEPS.length} done · finish for <CoinIcon className="size-3" /> {TUTORIAL_REWARD} coins
          </p>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() => start(async () => void (await hideTutorial(stepId)))}
          className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-muted hover:bg-raised"
        >
          <X className="size-3.5" aria-hidden /> Skip
        </button>
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-raised" aria-hidden>
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(doneCount / TUTORIAL_STEPS.length) * 100}%` }} />
      </div>
      <ol className="mt-3 space-y-1.5">
        {TUTORIAL_STEPS.map((step, i) => {
          const done = step.done(state);
          const current = next?.id === step.id;
          const hint = current ? step.hint?.(state) : null;
          return (
            <li key={step.id} className={`rounded-xl px-2 py-1.5 ${current ? "bg-accent-soft" : ""}`}>
              <div className="flex items-center gap-2">
                <span
                  aria-hidden
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    done ? "bg-good text-white" : current ? "bg-accent text-on-accent" : "bg-raised text-muted"
                  }`}
                >
                  {done ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span className={`text-sm ${done ? "text-muted line-through" : current ? "font-semibold" : "text-muted"}`}>
                  {step.title}
                  <span className="sr-only">{done ? " (done)" : current ? " (next)" : ""}</span>
                </span>
              </div>
              {current && step.id === "task" && (
                <div className="mt-1 pl-8">
                  <p className="text-sm text-ink/90">{step.how}</p>
                  <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {STARTER_TASKS.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        disabled={pending}
                        onClick={() => pickStarter(t.key)}
                        className="flex min-h-11 items-center gap-2 rounded-xl bg-surface px-3 py-2 text-left text-sm font-medium ring-1 ring-line hover:ring-accent disabled:opacity-60"
                      >
                        <ItemIcon icon={t.icon} area={t.area} className="size-4 shrink-0 text-accent-text" />
                        {t.title}
                      </button>
                    ))}
                  </div>
                  <Link
                    href="/tasks#add-task"
                    onClick={() => track("tutorial_cta", { step: "task", action: "write_own" })}
                    className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm text-accent-text underline-offset-2 hover:underline"
                  >
                    <Pencil className="size-3.5" aria-hidden /> Or write your own
                  </Link>
                </div>
              )}
              {current && step.id === "check" && guideTask && (
                <div className="mt-1 pl-8">
                  <p className="text-sm text-ink/90">Done it? Check it off to earn your first coins.</p>
                  <div className="mt-2 flex items-center gap-2 rounded-xl bg-surface px-3 py-2 ring-1 ring-line">
                    <ItemIcon icon={guideTask.icon} area={guideTask.area} className="size-4 shrink-0 text-accent-text" />
                    <span className="min-w-0 flex-1 text-sm font-medium break-words">{guideTask.title}</span>
                    <button type="button" disabled={pending} onClick={() => checkOff(guideTask)} className="btn-primary min-h-10 shrink-0 px-3 py-1 text-sm">
                      <Check className="size-4" aria-hidden /> Done · +{guideTask.coins}
                    </button>
                  </div>
                </div>
              )}
              {current && !(step.id === "task" || (step.id === "check" && guideTask)) && (
                <div className="mt-1 pl-8">
                  {earned !== null && (step.id === "name" || (step.id === "road" && !namedHere)) && (
                    <p className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-good" role="status">
                      <PartyPopper className="size-4" aria-hidden /> +{earned} coins! {step.id === "name" ? "Now it's time for your city." : "Now spend them on your city."}
                    </p>
                  )}
                  <p className="text-sm text-ink/90">{hint ?? step.how}</p>
                  {step.id === "name" ? (
                    <NameCityForm where="card" onNamed={() => setNamedHere(true)} />
                  ) : step.where === "tasks" ? (
                    <Link href="/tasks#todo-h" onClick={() => track("tutorial_cta", { step: step.id, action: "go_tasks" })} className="btn-primary mt-2 min-h-10 px-3 py-1 text-sm">
                      Go to my tasks
                    </Link>
                  ) : (
                    // A full page load: the full-screen city is its own page (see hardNavigate in city-board.tsx).
                    <a href="/play" onClick={() => track("tutorial_cta", { step: step.id, action: "open_city" })} className="btn-primary mt-2 min-h-10 px-3 py-1 text-sm">Open my city</a>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {error && next && <p role="alert" className="mt-2 text-sm text-bad">{error}</p>}
      {!next && (
        <div className="mt-3 rounded-xl bg-accent-soft p-3">
          <p className="font-semibold">Your residents moved in and have somewhere to work. Nice!</p>
          <button
            type="button"
            className="btn-primary mt-2 min-h-10 px-3 py-1 text-sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                const r = await claimReward("tutorial");
                if (r.ok) setClaimed(true);
                else setError(r.error);
              })
            }
          >
            <Gift className="size-4" aria-hidden /> Claim {TUTORIAL_REWARD} coins
          </button>
          {error && <p role="alert" className="mt-1 text-sm text-bad">{error}</p>}
        </div>
      )}
    </section>
  );
}
