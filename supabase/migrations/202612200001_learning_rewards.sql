BEGIN;
CREATE TABLE IF NOT EXISTS public.learning_reward_claims (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reward_key text NOT NULL,
  xp integer NOT NULL CHECK (xp >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, reward_key)
);
ALTER TABLE public.learning_reward_claims ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.learning_reward_claims FROM anon, authenticated;
GRANT SELECT ON public.learning_reward_claims TO authenticated;
CREATE POLICY "Read own reward claims" ON public.learning_reward_claims FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.claim_learning_reward(p_kind text, p_key text, p_level text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  uid uuid := auth.uid();
  reward integer;
  claim_key text;
  lesson_level text;
  profile_level text;
  total integer;
  already_completed boolean := false;
  inserted integer;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  SELECT xp_points, cefr_level::text INTO total, profile_level FROM public.profiles WHERE id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile missing'; END IF;
  IF p_kind = 'lesson' THEN
    SELECT x.level, x.xp INTO lesson_level, reward FROM (VALUES
      ('a1_1','A1',50), ('a1_2','A1',55), ('a2_1','A2',60), ('b1_1','B1',70),
      ('b2_1','B2',80), ('c1_1','C1',90), ('c2_1','C2',100), ('exam_ielts_1','EXAM_PREP',120)
    ) AS x(id,level,xp) WHERE x.id = p_key;
    IF reward IS NULL THEN RAISE EXCEPTION 'Unknown lesson'; END IF;
    SELECT coalesce(is_completed,false) INTO already_completed FROM public.user_lesson_progress
      WHERE user_id = uid AND lesson_id = p_key;
    claim_key := 'lesson:' || p_key;
  ELSIF p_kind IN ('daily','writing') THEN
    IF p_key IS NULL OR p_key !~ '^\d{4}-\d{2}-\d{2}$' OR abs(p_key::date - current_date) > 1 THEN
      RAISE EXCEPTION 'Invalid date';
    END IF;
    claim_key := p_kind || ':' || p_key;
    reward := CASE WHEN p_kind = 'writing' THEN 50 WHEN profile_level IN ('C1','C2') THEN 100
      WHEN profile_level = 'B2' THEN 75 WHEN profile_level = 'B1+' THEN 60 ELSE 50 END;
  ELSIF p_kind = 'placement' THEN
    IF p_level IS NULL OR p_level NOT IN ('A1','A2','B1','B1+','B2','C1','C2') THEN RAISE EXCEPTION 'Invalid level'; END IF;
    UPDATE public.profiles SET cefr_level = p_level::public.cefr_level, updated_at = now() WHERE id = uid;
    claim_key := 'placement'; reward := 100;
  ELSE RAISE EXCEPTION 'Unknown reward'; END IF;

  INSERT INTO public.learning_reward_claims(user_id,reward_key,xp) VALUES(uid,claim_key,CASE WHEN already_completed THEN 0 ELSE reward END)
    ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;
  IF p_kind = 'lesson' AND NOT coalesce(already_completed,false) THEN
    INSERT INTO public.user_lesson_progress(user_id,lesson_id,level_category,is_completed,xp_earned)
      VALUES(uid,p_key,lesson_level,true,reward)
      ON CONFLICT(user_id,lesson_id) DO UPDATE SET is_completed = true, level_category = EXCLUDED.level_category,
        xp_earned = EXCLUDED.xp_earned, completed_at = now();
  END IF;
  IF inserted = 1 AND NOT coalesce(already_completed,false) THEN
    UPDATE public.profiles SET xp_points = coalesce(xp_points,0) + reward, updated_at = now() WHERE id = uid RETURNING xp_points INTO total;
    RETURN jsonb_build_object('awarded',true,'xp_points',total);
  END IF;
  RETURN jsonb_build_object('awarded',false,'xp_points',coalesce(total,0));
END $$;
REVOKE ALL ON FUNCTION public.claim_learning_reward(text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_learning_reward(text,text,text) TO authenticated;
COMMIT;
