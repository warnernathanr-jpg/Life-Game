import { Building2, Coins, Settings, Users } from "lucide-react";
import Link from "next/link";
import { headers } from "next/headers";
import { Suspense, cache } from "react";
import { requireUser } from "@/lib/auth";
import { formatCoins } from "@/lib/game";
import { NativeReminders } from "@/components/native-reminders";
import { PhoneWidgets } from "@/components/phone-widgets";
import { RewardPrompts } from "@/components/reward-prompts";
import { isNativeUserAgent } from "@/lib/native-ua";
import { dailyBonus, DEFAULT_REMINDER_HOUR } from "@/lib/reminders";
import { PhoneNav, TopNav } from "./nav";
import { InviteRedeemer } from "@/components/invite";
import { GettingStarted } from "@/components/getting-started";
import { cityIsNamed, currentStep, tutorialActive, tutorialState, type GuideTask } from "@/lib/tutorial";
import { REWARDS } from "@/lib/game";
import { todoToday } from "@/lib/tasks";
import { coinsToCollect } from "@/lib/achievements";

export default function GameLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      {/* .app-frame: in the home-screen app and the iPhone app this fills the screen and only .app-scroll scrolls, so the tab bar
          below it never moves (see globals.css). Elsewhere they're just wrappers: the page scrolls and the bar is fixed. */}
      <div className="app-frame flex flex-1 flex-col">
      <div className="app-scroll flex flex-1 flex-col">
      <header className="shrink-0 bg-header text-white" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2">
          <Link href="/city" className="flex items-center gap-1.5 font-bold">
            <Building2 className="size-5" aria-hidden />
            <span>LifeCity</span>
          </Link>
          <TopNav badges={navBadges()} />
          <div className="ml-auto flex items-center gap-2">
            <Suspense fallback={<span className="h-9 w-20 rounded-full bg-white/10" />}>
              <CoinBadge />
            </Suspense>
            <Suspense fallback={<FriendsLink count={0} />}>
              <FriendsBadge />
            </Suspense>
            <Link href="/settings" aria-label="Settings" className="flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-white/80 hover:bg-white/10">
              <Settings className="size-4" aria-hidden />
              <span className="hidden sm:inline">Settings</span>
            </Link>
          </div>
        </div>
      </header>
      {/* Room at the bottom on phones for the tab bar. */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-[calc(7rem+var(--nav-pad))] md:pb-8">
        <Suspense>
          <TutorialCard />
        </Suspense>
        {children}
      </main>
      </div>
      <PhoneNav badges={navBadges()} />
      </div>
      <InviteRedeemer />
      <Suspense>
        <Rewards />
      </Suspense>
      <Suspense>
        <PhoneReminders />
      </Suspense>
      <Suspense>
        <Widgets />
      </Suspense>
    </>
  );
}

// Tab badges: tasks still to do today (red) and badges with coins to collect (gold). Each is fetched once per request.
const myTasks = cache(async () => {
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("my_tasks");
  return data ?? [];
});
const tasksDue = cache(async () => {
  const rows = await myTasks();
  return rows.length ? todoToday(rows, rows[0].today).length : 0;
});
const myTutorial = cache(async () => {
  const { supabase } = await requireUser();
  const [{ data: steps }, { data: profile }] = await Promise.all([
    supabase.rpc("my_tutorial").maybeSingle(),
    supabase.from("profiles").select("city_name").maybeSingle(),
  ]);
  return tutorialState(steps, profile?.city_name);
});
// Badges with coins to collect, split by where they're shown: the City page or the Achievements page (Stats).
const achievementCoins = cache(async () => {
  const { supabase } = await requireUser();
  await supabase.rpc("sync_achievements");
  const { data } = await supabase.from("achievements").select("id, claimed_at");
  const rows = data ?? [];
  return { city: coinsToCollect(rows, "city"), page: coinsToCollect(rows, "page") };
});

function Count({ n, tone, label }: { n: number; tone: "red" | "gold"; label: string }) {
  if (n <= 0) return null;
  return (
    <span
      role="status"
      aria-label={label}
      className={`ml-1 inline-flex min-w-4.5 items-center justify-center rounded-full px-1 text-[11px] leading-[18px] font-bold ${
        tone === "red" ? "bg-red-600 text-white" : "bg-coin text-on-coin"
      }`}
    >
      {n}
    </span>
  );
}

async function TasksDue() {
  const n = await tasksDue();
  return <Count n={n} tone="red" label={`${n} task${n === 1 ? "" : "s"} to do today`} />;
}

async function CoinsToCollect({ where }: { where: "city" | "page" }) {
  const { badges, coins } = (await achievementCoins())[where];
  return <Count n={badges} tone="gold" label={`${formatCoins(coins)} coins to collect from achievements`} />;
}

function navBadges() {
  return {
    "/tasks": (
      <Suspense fallback={null}>
        <TasksDue />
      </Suspense>
    ),
    "/stats": (
      <Suspense fallback={null}>
        <CoinsToCollect where="page" />
      </Suspense>
    ),
    "/city": (
      <Suspense fallback={null}>
        <CoinsToCollect where="city" />
      </Suspense>
    ),
  };
}

async function CoinBadge() {
  const { supabase } = await requireUser();
  const { data: progress } = await supabase.rpc("my_progress").maybeSingle();
  const balance = Number(progress?.balance ?? 0);
  return (
      <span
        className={`flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-bold ${
          balance < 0 ? "bg-bad-soft text-bad" : "bg-coin text-on-coin"
        }`}
        aria-label={`${formatCoins(balance)} coins`}
      >
        <Coins className="size-4" aria-hidden /> {formatCoins(balance)}
      </span>
  );
}

/** Which one-time rewards are already claimed, for the reminders popup. */
async function Rewards() {
  const { supabase } = await requireUser();
  const [{ data }, tutorial] = await Promise.all([supabase.from("user_rewards").select("reward"), myTutorial()]);
  // A new player's first minutes are for the first task: the reminders popup waits until they've checked one off.
  const hold = tutorialActive(tutorial) && !tutorial.has_checkoff;
  return <RewardPrompts claimed={(data ?? []).map((r) => r.reward)} hold={hold} />;
}

/** iPhone app only: what its on-phone reminders need to know (see src/lib/native.ts). */
async function PhoneReminders() {
  if (!isNativeUserAgent((await headers()).get("user-agent"))) return null;
  const { supabase } = await requireUser();
  const [{ data: profile }, { data: bonus }] = await Promise.all([
    supabase.from("profiles").select("reminders_on, reminder_hour, city_name").maybeSingle(),
    supabase.rpc("my_daily_bonus").maybeSingle(),
  ]);
  if (!profile) return null;
  const doneToday = bonus?.paid_today ?? false;
  const daysPlayed = Number(bonus?.day_number ?? 1) - (doneToday ? 0 : 1);
  return (
    <NativeReminders
      on={profile.reminders_on ?? true}
      hour={profile.reminder_hour ?? DEFAULT_REMINDER_HOUR}
      doneToday={doneToday}
      nextBonus={dailyBonus(daysPlayed)}
      cityName={cityIsNamed(profile.city_name) ? profile.city_name : null}
    />
  );
}

/** iPhone app only: keeps the home screen widgets in step with the account (see src/lib/native-widgets.ts). */
async function Widgets() {
  if (!isNativeUserAgent((await headers()).get("user-agent"))) return null;
  const { supabase, userId } = await requireUser();
  const [due, { data: progress }] = await Promise.all([tasksDue(), supabase.rpc("my_progress").maybeSingle()]);
  return <PhoneWidgets userId={userId} version={`${due}/${progress?.balance ?? 0}`} />;
}

/** Friends link, with a red count of friend requests waiting for you. */
function FriendsLink({ count }: { count: number }) {
  return (
    <Link
      href="/friends"
      aria-label={count > 0 ? `Friends, ${count} friend request${count === 1 ? "" : "s"}` : "Friends"}
      className="relative flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-white/80 hover:bg-white/10"
    >
      <Users className="size-4" aria-hidden />
      <span className="hidden sm:inline">Friends</span>
      {count > 0 && (
        <span aria-hidden className="absolute -top-1 left-4 flex min-w-4.5 items-center justify-center rounded-full bg-red-600 px-1 text-[11px] leading-[18px] font-bold text-white ring-2 ring-header sm:static sm:ring-0">
          {count}
        </span>
      )}
    </Link>
  );
}

async function FriendsBadge() {
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("my_friend_requests");
  return <FriendsLink count={(data ?? []).filter((r) => r.direction === "in").length} />;
}

/** The Getting started guide, for new players until it's finished or skipped. */
async function TutorialCard() {
  const data = await myTutorial();
  if (!tutorialActive(data)) return null;
  // On the "Check it off" step the card offers the first task still to do today, so it can be checked off right there.
  let guideTask: GuideTask | null = null;
  if (currentStep(data)?.id === "check") {
    const rows = await myTasks();
    const t = rows.length ? todoToday(rows, rows[0].today)[0] : undefined;
    if (t) {
      const slot = t.times_of_day?.find((x) => !(t.slots_done ?? []).includes(x));
      guideTask = { id: t.id, title: t.title, icon: t.icon ?? null, area: t.area, coins: REWARDS[t.difficulty], ...(slot ? { slot } : {}) };
    }
  }
  return <GettingStarted state={data} guideTask={guideTask} />;
}
