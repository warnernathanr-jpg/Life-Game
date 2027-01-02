// Getting started: the seven steps of the guided start (public.my_tutorial() reports which are done, except naming the city,
// which is read from the city's name: see tutorialState()). Each step is ticked
// by what the player has actually done; finishing pays 100 coins (claim_reward('tutorial')).

export type TutorialState = {
  has_task: boolean;
  has_checkoff: boolean;
  has_name: boolean;
  has_road: boolean;
  has_home: boolean;
  has_resident: boolean;
  has_color: boolean;
  has_shop: boolean;
  hidden: boolean;
  claimed: boolean;
};

export type TutorialStep = {
  id: "task" | "check" | "name" | "road" | "home" | "color" | "shop";
  title: string;
  /** How to do it. */
  how: string;
  /** Where it's done: the Tasks page or the full-screen city. */
  where: "tasks" | "city";
  done: (s: TutorialState) => boolean;
  /** A nudge when it's half done (e.g. built, but not beside the road). */
  hint?: (s: TutorialState) => string | null;
};

/** What a city is called until its player names it (the column's default now, and the one before it). */
export const DEFAULT_CITY_NAME = "Click Here to Name City";
const UNNAMED = [DEFAULT_CITY_NAME, "My City"];

/** Has the player given their city a name of its own? */
export function cityIsNamed(name: string | null | undefined): boolean {
  return !!name && !UNNAMED.includes(name);
}

/** my_tutorial() plus the naming step, or null when either couldn't be read. */
export function tutorialState(row: Omit<TutorialState, "has_name"> | null | undefined, cityName: string | null | undefined): TutorialState | null {
  return row && cityName ? { ...row, has_name: cityIsNamed(cityName) } : null;
}

export const TUTORIAL_REWARD = 100; // claim_reward('tutorial')

/**
 * One-tap first tasks offered by Getting started, so a new player can add a task and check it off within seconds of
 * signing up (players who check off a task in their first session are the ones who come back). Small daily habits,
 * easy tier (10 coins). Icons are names from src/lib/task-icons.ts.
 */
export const STARTER_TASKS = [
  { key: "water", title: "Drink a glass of water", area: "health", icon: "glass-water" },
  { key: "bed", title: "Make my bed", area: "personal", icon: "bed" },
  { key: "walk", title: "Take a 10-minute walk", area: "health", icon: "footprints" },
  { key: "read", title: "Read for 10 minutes", area: "knowledge", icon: "book-open" },
] as const;

/** The task the guide offers to check off right in the card (the first one still to do today). */
export type GuideTask = { id: string; title: string; icon: string | null; area: string; coins: number; slot?: "morning" | "afternoon" | "night" };

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: "task",
    title: "Pick your first task",
    how: "Something small you can do right now. Checking it off earns the coins you build with.",
    where: "tasks",
    done: (s) => s.has_task,
  },
  {
    id: "check",
    title: "Check it off",
    how: "Tap the circle when it's done. Every check-off earns coins to build with.",
    where: "tasks",
    done: (s) => s.has_checkoff,
  },
  // After the first check-off, not before it: getting to that first check-off quickly is what brings new players back.
  {
    id: "name",
    title: "Name your city",
    how: "This is the city your tasks will build. You can change its name any time.",
    where: "city",
    done: (s) => s.has_name,
  },
  {
    id: "road",
    title: "Lay a road",
    how: "Tap Roads and pick Dirt Road. Tap where the road starts, then where it ends, and tap Build. It costs 1 coin a tile.",
    where: "city",
    done: (s) => s.has_road,
  },
  {
    id: "home",
    title: "Build a home beside the road",
    how: "Tap Residential, pick Small Cottage (25 coins) and put it right next to your road. People move in once it touches a road.",
    where: "city",
    done: (s) => s.has_resident,
    hint: (s) => (s.has_home && !s.has_resident ? "Your home isn't touching a road yet. Select it and move it next to the road." : null),
  },
  {
    id: "color",
    title: "Give it your own colors",
    how: "Tap your new home to select it, then pick one of the colors in the panel. Changing colors is free.",
    where: "city",
    done: (s) => s.has_color,
  },
  {
    id: "shop",
    title: "Open a shop beside the road",
    how: "Tap Commercial, pick Convenience Store (60 coins) and put it next to the road too. Shops give your residents jobs.",
    where: "city",
    done: (s) => s.has_shop,
  },
];

/** The first step not done yet, or null when every step is done. */
export function currentStep(s: TutorialState): TutorialStep | null {
  return TUTORIAL_STEPS.find((step) => !step.done(s)) ?? null;
}

/** Whether the guide should show at all. */
export function tutorialActive(s: TutorialState | null | undefined): s is TutorialState {
  return !!s && !s.hidden && !s.claimed;
}
