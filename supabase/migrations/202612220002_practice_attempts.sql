-- P6: Personalized practice attempt history per user (additive migration).
-- Apply only after confirming the target Supabase project.
BEGIN;

CREATE TABLE IF NOT EXISTS public.practice_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  exercise_id text NOT NULL CHECK (char_length(exercise_id) BETWEEN 1 AND 200),
  source text NOT NULL CHECK (source IN ('curriculum', 'vocabulary')),
  skill text NOT NULL CHECK (skill IN ('speaking', 'vocabulary', 'grammar')),
  is_correct boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS practice_attempts_user_created_idx
  ON public.practice_attempts (user_id, created_at DESC);

ALTER TABLE public.practice_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Read own practice attempts" ON public.practice_attempts
  FOR SELECT TO authenticated USING ((SELECT auth.uid()) = user_id);
CREATE POLICY "Insert own practice attempts" ON public.practice_attempts
  FOR INSERT TO authenticated WITH CHECK ((SELECT auth.uid()) = user_id);

GRANT SELECT, INSERT ON public.practice_attempts TO authenticated;

COMMIT;
