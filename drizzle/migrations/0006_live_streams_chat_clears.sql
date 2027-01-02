CREATE TABLE public.chat_clears (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  peer_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  cleared_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, peer_id)
);
CREATE INDEX chat_clears_peer_id_idx ON public.chat_clears (peer_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_clears TO authenticated;
GRANT ALL ON public.chat_clears TO service_role;
ALTER TABLE public.chat_clears ENABLE ROW LEVEL SECURITY;
CREATE POLICY chat_clears_select_own ON public.chat_clears FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));
CREATE POLICY chat_clears_insert_own ON public.chat_clears FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY chat_clears_update_own ON public.chat_clears FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY chat_clears_delete_own ON public.chat_clears FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE FUNCTION public.clear_chat(p_peer_id uuid) RETURNS timestamptz
LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$
  INSERT INTO public.chat_clears (user_id, peer_id, cleared_at)
  VALUES (auth.uid(), p_peer_id, now())
  ON CONFLICT (user_id, peer_id) DO UPDATE SET cleared_at = now()
  RETURNING cleared_at;
$$;
REVOKE EXECUTE ON FUNCTION public.clear_chat(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_chat(uuid) TO authenticated;

CREATE TABLE public.live_streams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT '' CHECK (char_length(title) <= 120),
  stream_id text NOT NULL,
  password text NOT NULL,
  likes_count integer NOT NULL DEFAULT 0,
  is_live boolean NOT NULL DEFAULT true,
  last_ping_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX live_streams_user_idx ON public.live_streams (user_id);
CREATE INDEX live_streams_active_idx ON public.live_streams (last_ping_at DESC) WHERE is_live;
GRANT SELECT ON public.live_streams TO anon;
GRANT SELECT, INSERT ON public.live_streams TO authenticated;
GRANT UPDATE (title, is_live, last_ping_at) ON public.live_streams TO authenticated;
GRANT ALL ON public.live_streams TO service_role;
ALTER TABLE public.live_streams ENABLE ROW LEVEL SECURITY;
CREATE POLICY live_streams_select_all ON public.live_streams FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY live_streams_insert_own ON public.live_streams FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE POLICY live_streams_update_own ON public.live_streams FOR UPDATE TO authenticated USING (user_id = (SELECT auth.uid())) WITH CHECK (user_id = (SELECT auth.uid()));

CREATE TABLE public.live_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stream_id uuid NOT NULL REFERENCES public.live_streams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX live_comments_stream_created_idx ON public.live_comments (stream_id, created_at DESC);
CREATE INDEX live_comments_user_idx ON public.live_comments (user_id);
GRANT SELECT ON public.live_comments TO anon;
GRANT SELECT, INSERT ON public.live_comments TO authenticated;
GRANT ALL ON public.live_comments TO service_role;
ALTER TABLE public.live_comments ENABLE ROW LEVEL SECURITY;
CREATE POLICY live_comments_select_all ON public.live_comments FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY live_comments_insert_own ON public.live_comments FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));

CREATE FUNCTION public.increment_stream_likes(stream_row_id uuid, amount int)
RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.live_streams
  SET likes_count = likes_count + LEAST(GREATEST(amount, 0), 100)
  WHERE id = stream_row_id AND is_live
  RETURNING likes_count;
$$;
REVOKE EXECUTE ON FUNCTION public.increment_stream_likes(uuid, int) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.increment_stream_likes(uuid, int) TO authenticated, service_role;

CREATE FUNCTION public.ping_live_stream(stream_row_id uuid)
RETURNS void LANGUAGE sql SECURITY INVOKER SET search_path = public AS $$
  UPDATE public.live_streams SET last_ping_at = now()
  WHERE id = stream_row_id AND user_id = auth.uid() AND is_live;
$$;
REVOKE EXECUTE ON FUNCTION public.ping_live_stream(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.ping_live_stream(uuid) TO authenticated, service_role;

CREATE FUNCTION public.active_live_streams()
RETURNS TABLE (id uuid, user_id uuid, title text, stream_id text, password text, likes_count integer, username text, display_name text, avatar_url text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT s.id, s.user_id, s.title, s.stream_id, s.password, s.likes_count, p.username, p.display_name, p.avatar_url
  FROM public.live_streams s
  JOIN public.profiles p ON p.id = s.user_id
  WHERE s.is_live AND s.last_ping_at > now() - interval '30 seconds'
  ORDER BY s.likes_count DESC, s.last_ping_at DESC, s.id;
$$;
REVOKE EXECUTE ON FUNCTION public.active_live_streams() FROM public;
GRANT EXECUTE ON FUNCTION public.active_live_streams() TO anon, authenticated, service_role;

ALTER PUBLICATION supabase_realtime ADD TABLE public.live_streams;
ALTER PUBLICATION supabase_realtime ADD TABLE public.live_comments;