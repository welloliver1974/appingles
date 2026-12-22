-- P5: Weekly learning goals per user (additive migration).
-- Apply only after confirming the target Supabase project.
BEGIN;

CREATE TABLE IF NOT EXISTS public.weekly_goals (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  lessons_target integer NOT NULL DEFAULT 2 CHECK (lessons_target BETWEEN 0 AND 30),
  assessments_target integer NOT NULL DEFAULT 2 CHECK (assessments_target BETWEEN 0 AND 30),
  vocabulary_target integer NOT NULL DEFAULT 10 CHECK (vocabulary_target BETWEEN 0 AND 200),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.weekly_goals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Read own weekly goals" ON public.weekly_goals
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Insert own weekly goals" ON public.weekly_goals
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);
CREATE POLICY "Update own weekly goals" ON public.weekly_goals
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT, UPDATE ON public.weekly_goals TO authenticated;

-- Transactional restore including weekly goals when present (compatible with legacy backups).
CREATE OR REPLACE FUNCTION public.restore_learning_backup_with_weekly_goals(p_backup jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
DECLARE
  uid uuid := auth.uid();
  wg jsonb := p_backup->'weeklyGoals';
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  PERFORM public.restore_learning_backup_with_assessments(p_backup);
  IF wg IS NOT NULL AND jsonb_typeof(wg) = 'object' THEN
    INSERT INTO public.weekly_goals (user_id, lessons_target, assessments_target, vocabulary_target, updated_at)
    VALUES (
      uid,
      COALESCE((wg->>'lessons_target')::integer, 2),
      COALESCE((wg->>'assessments_target')::integer, 2),
      COALESCE((wg->>'vocabulary_target')::integer, 10),
      now()
    )
    ON CONFLICT (user_id) DO UPDATE SET
      lessons_target = EXCLUDED.lessons_target,
      assessments_target = EXCLUDED.assessments_target,
      vocabulary_target = EXCLUDED.vocabulary_target,
      updated_at = now();
  END IF;
END $$;

REVOKE ALL ON FUNCTION public.restore_learning_backup_with_weekly_goals(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_learning_backup_with_weekly_goals(jsonb) TO authenticated;

COMMIT;
