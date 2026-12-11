-- Rounded lake end: a 1x1 landscape tile with a half circle of water. It is placed (and moved) like a building, and its
-- flat edge turns to face the pond with set_building_facing (any side). Trees and water are still only painted.
insert into public.building_types
  (id, name, category, icon, description, cost, size, w, d, population, jobs, happiness, unlock_area, unlock_points, sort_order)
values
  ('lake_round', 'Rounded Lake End', 'landscape', '💧', 'A half circle of water that rounds off a pond. Rotate it to face the lake.', 8, 1, 1, 1, 0, 0, 1, null, null, 4);

-- Buy and move: the rounded lake end is the one landscape item placed like a building.
create or replace function public.buy_building(p_type_id text, p_x integer, p_y integer, p_rotated boolean default false)
returns table (building_id uuid, balance bigint)
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles;
  v_type public.building_types;
  v_rot boolean;
  v_id uuid;
begin
  v_profile := private.lock_profile(v_user);

  select * into v_type from public.building_types where id = p_type_id;
  if not found or v_type.category = 'road' or (v_type.category = 'landscape' and v_type.id <> 'lake_round') then
    raise exception 'unknown_building' using errcode = 'P0002';
  end if;
  if not private.is_unlocked(v_user, v_type) then
    raise exception 'locked' using errcode = '42501';
  end if;
  v_rot := coalesce(p_rotated, false) and v_type.w <> v_type.d;
  if not private.lot_free_rect(v_user, v_profile.city_size, p_x, p_y, private.fw(v_type, v_rot), private.fd(v_type, v_rot), null) then
    raise exception 'lot_taken' using errcode = '23P01';
  end if;
  if private.balance(v_user) < v_type.cost then
    raise exception 'not_enough_coins' using errcode = '22023';
  end if;

  insert into public.placed_buildings (user_id, type_id, x, y, price_paid, rotated)
  values (v_user, v_type.id, p_x, p_y, v_type.cost, v_rot)
  returning id into v_id;

  insert into public.coin_ledger (user_id, amount, kind, reason, building_id)
  values (v_user, -v_type.cost, 'building', 'Bought: ' || v_type.name, v_id);

  return query select v_id, private.balance(v_user);
end $$;
revoke execute on function public.buy_building(text, integer, integer, boolean) from public, anon;
grant execute on function public.buy_building(text, integer, integer, boolean) to authenticated;

create or replace function public.move_building(p_building_id uuid, p_x integer, p_y integer, p_rotated boolean default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_profile public.profiles;
  v_b public.placed_buildings;
  v_type public.building_types;
  v_rot boolean;
begin
  v_profile := private.lock_profile(v_user);
  select * into v_b from public.placed_buildings where id = p_building_id and user_id = v_user;
  if not found then
    raise exception 'building_not_found' using errcode = 'P0002';
  end if;
  select * into v_type from public.building_types where id = v_b.type_id;
  if v_type.category = 'road' or (v_type.category = 'landscape' and v_type.id <> 'lake_round') then
    raise exception 'cant_move' using errcode = '22023';
  end if;
  v_rot := coalesce(p_rotated, v_b.rotated) and v_type.w <> v_type.d;
  if not private.lot_free_rect(v_user, v_profile.city_size, p_x, p_y, private.fw(v_type, v_rot), private.fd(v_type, v_rot), v_b.id) then
    raise exception 'lot_taken' using errcode = '23P01';
  end if;
  update public.placed_buildings set x = p_x, y = p_y, rotated = v_rot, facing = case when v_rot <> v_b.rotated then null else facing end
  where id = v_b.id;
end $$;
revoke execute on function public.move_building(uuid, integer, integer, boolean) from public, anon;
grant execute on function public.move_building(uuid, integer, integer, boolean) to authenticated;

