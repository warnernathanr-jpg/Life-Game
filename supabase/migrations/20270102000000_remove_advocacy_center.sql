-- Remove the LGBT Advocacy Center at the owner's request: placed ones are taken down (no refund) and the type is deleted.
delete from public.placed_buildings where type_id = 'advocacy_center';
delete from public.building_types where id = 'advocacy_center';
