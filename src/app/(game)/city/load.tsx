// Loads everything the city screen needs (used by /city and the full-screen /play page).
import { requireUser } from "@/lib/auth";
import { CityBoard } from "./city-board";
import { tutorialActive, tutorialState } from "@/lib/tutorial";

type Supabase = Awaited<ReturnType<typeof requireUser>>["supabase"];

/**
 * Every building in the player's city. The API returns at most 1,000 rows per request
 * (max_rows in supabase/config.toml), so big cities are read in pages; otherwise the
 * newest buildings vanish from the map and their tiles look empty but can't be built on.
 */
async function loadPlaced(supabase: Supabase) {
  const PAGE = 1000;
  const all = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("placed_buildings")
      .select("id, type_id, x, y, price_paid, facing, rotated, color_seed")
      .order("created_at")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    all.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return { data: all, error: null };
}

export async function CityLoader({ place, standalone }: { place?: string; standalone?: boolean }) {
  const { supabase } = await requireUser();
  const [{ data: profile }, { data: placed }, { data: types }, { data: progress }, { data: controls }, { data: milestones }] = await Promise.all([
    supabase.from("profiles").select("city_name, city_size, land_purchases").maybeSingle(),
    loadPlaced(supabase),
    supabase.from("building_types").select("*").order("sort_order"),
    supabase.rpc("my_progress").maybeSingle(),
    supabase.from("road_controls").select("x, y, kind"),
    supabase.from("city_milestones").select("population"),
  ]);
  const { data: steps } = standalone ? await supabase.rpc("my_tutorial").maybeSingle() : { data: null };

  if (!profile || !types) {
    return <p className="card">Your city couldn&apos;t be loaded. Refresh to try again.</p>;
  }

  const tutorial = tutorialState(steps, profile.city_name);
  return (
    <CityBoard
      cityName={profile.city_name}
      size={profile.city_size}
      landPurchases={profile.land_purchases}
      placed={placed ?? []}
      controls={controls ?? []}
      claimedMilestones={(milestones ?? []).map((m) => m.population)}
      types={types}
      progress={progress ?? null}
      balance={Number(progress?.balance ?? 0)}
      initialPlace={place}
      standalone={standalone}
      tutorial={tutorialActive(tutorial) ? tutorial : null}
    />
  );
}
