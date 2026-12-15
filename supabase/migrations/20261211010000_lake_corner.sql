-- The rounded lake tile is now a corner piece: its water edge curves from one corner of the tile to the opposite one.
update public.building_types
set name = 'Rounded Lake Corner',
    description = 'Rounds off a lake''s corner: the shore curves from one corner of the tile to the other. Rotate it to fit.'
where id = 'lake_round';
