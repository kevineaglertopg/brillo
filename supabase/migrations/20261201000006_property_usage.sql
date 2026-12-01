-- Properties can be short-term rentals (Airbnb) or a household's own home.
alter table public.properties
  add column usage text not null default 'short_rental' check (usage in ('short_rental', 'home'));
