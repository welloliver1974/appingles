-- Scores only. Conversation text and provider credentials are never stored here.
BEGIN;
CREATE TABLE IF NOT EXISTS public.practice_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  cefr_level text NOT NULL CHECK (cefr_level IN ('A1','A2','B1','B1+','B2','C1','C2')),
  overall_score numeric NOT NULL CHECK (overall_score BETWEEN 1 AND 10),
  fluency_score numeric NOT NULL CHECK (fluency_score BETWEEN 1 AND 10),
  vocabulary_score numeric NOT NULL CHECK (vocabulary_score BETWEEN 1 AND 10),
  grammar_score numeric NOT NULL CHECK (grammar_score BETWEEN 1 AND 10),
  naturalness_score numeric NOT NULL CHECK (naturalness_score BETWEEN 1 AND 10),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, created_at)
);
CREATE INDEX IF NOT EXISTS practice_assessments_user_created_idx
  ON public.practice_assessments (user_id, created_at DESC);
ALTER TABLE public.practice_assessments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own practice assessments" ON public.practice_assessments
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Insert own practice assessments" ON public.practice_assessments
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
GRANT SELECT, INSERT ON public.practice_assessments TO authenticated;

-- Restore the existing backup and assessment scores in the same transaction.
CREATE OR REPLACE FUNCTION public.restore_learning_backup_with_assessments(p_backup jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
DECLARE
  uid uuid := auth.uid();
  item jsonb;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF jsonb_typeof(p_backup->'assessments') IS DISTINCT FROM 'array' OR
     jsonb_array_length(p_backup->'assessments') > 2000 THEN
    RAISE EXCEPTION 'Invalid assessments';
  END IF;
  PERFORM public.restore_learning_backup(p_backup);
  FOR item IN SELECT value FROM jsonb_array_elements(p_backup->'assessments') LOOP
    IF item->>'created_at' IS NULL THEN RAISE EXCEPTION 'Invalid assessment date'; END IF;
    INSERT INTO public.practice_assessments (user_id, cefr_level, overall_score, fluency_score,
      vocabulary_score, grammar_score, naturalness_score, created_at)
    VALUES (uid, item->>'cefr_level', (item->>'overall_score')::numeric, (item->>'fluency_score')::numeric,
      (item->>'vocabulary_score')::numeric, (item->>'grammar_score')::numeric,
      (item->>'naturalness_score')::numeric, (item->>'created_at')::timestamptz)
    ON CONFLICT (user_id, created_at) DO NOTHING;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.restore_learning_backup_with_assessments(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_learning_backup_with_assessments(jsonb) TO authenticated;
COMMIT;
