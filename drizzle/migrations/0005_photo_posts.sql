ALTER TABLE public.videos ADD COLUMN photo_urls text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.videos ADD COLUMN auto_edit boolean NOT NULL DEFAULT false;
ALTER TABLE public.videos ADD CONSTRAINT videos_photo_urls_max_5 CHECK (cardinality(photo_urls) <= 5);