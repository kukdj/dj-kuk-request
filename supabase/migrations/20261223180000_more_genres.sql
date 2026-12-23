-- Kizomba, Português, Brasileira and Rock (labels in pt-PT come from src/lib/genres.ts).
alter type public.genre add value if not exists 'Kizomba' before 'Other';
alter type public.genre add value if not exists 'Portuguese' before 'Other';
alter type public.genre add value if not exists 'Brazilian' before 'Other';
alter type public.genre add value if not exists 'Rock' before 'Other';
