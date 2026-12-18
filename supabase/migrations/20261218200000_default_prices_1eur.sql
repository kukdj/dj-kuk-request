-- Default price for new events: 1.00 for requests and suggestions
alter table public.events alter column request_price_cents set default 100;
alter table public.events alter column suggestion_price_cents set default 100;
