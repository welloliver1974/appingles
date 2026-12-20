-- Apply to a test project before deploying backup/restore changes.
BEGIN;
ALTER TABLE public.user_vocabulary ADD COLUMN IF NOT EXISTS phonetic_ipa text;

CREATE OR REPLACE FUNCTION public.restore_learning_backup(p_backup jsonb)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
DECLARE
  uid uuid := auth.uid();
  item jsonb;
  v public.user_vocabulary;
  existing_id uuid;
  p jsonb := p_backup->'profile';
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  IF jsonb_typeof(p_backup->'vocabulary') IS DISTINCT FROM 'array' OR
     jsonb_array_length(p_backup->'vocabulary') > 2000 OR
     jsonb_typeof(p_backup->'lessons') IS DISTINCT FROM 'array' OR
     jsonb_array_length(p_backup->'lessons') > 2000 THEN
    RAISE EXCEPTION 'Invalid backup';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  IF p IS NOT NULL AND jsonb_typeof(p) = 'object' THEN
    UPDATE public.profiles SET
      full_name = coalesce(p->>'full_name', full_name),
      cefr_level = coalesce((p->>'cefr_level')::public.cefr_level, cefr_level),
      target_level = coalesce((p->>'target_level')::public.cefr_level, target_level),
      daily_goal_minutes = coalesce((p->>'daily_goal_minutes')::int, daily_goal_minutes),
      preferred_persona = coalesce(p->>'preferred_persona', preferred_persona),
      xp_points = coalesce((p->>'xp_points')::int, xp_points),
      streak_days = coalesce((p->>'streak_days')::int, streak_days),
      last_activity_date = coalesce((p->>'last_activity_date')::date, last_activity_date), updated_at = now()
    WHERE id = uid;
    IF NOT FOUND THEN RAISE EXCEPTION 'Profile missing'; END IF;
  END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(p_backup->'vocabulary') LOOP
    v := jsonb_populate_record(NULL::public.user_vocabulary, item - 'id' - 'user_id' - 'created_at');
    IF v.word IS NULL OR length(trim(v.word)) NOT BETWEEN 1 AND 300 OR v.translation_pt IS NULL THEN
      RAISE EXCEPTION 'Invalid vocabulary';
    END IF;
    SELECT id INTO existing_id FROM public.user_vocabulary
      WHERE user_id = uid AND lower(trim(word)) = lower(trim(v.word)) ORDER BY created_at, id LIMIT 1;
    IF existing_id IS NULL THEN
      INSERT INTO public.user_vocabulary (user_id, word, translation_pt, phonetic_ipa, definition_en,
        example_sentence, part_of_speech, cefr_level, context_note, status, repetition_count,
        interval_days, ease_factor, retrieval_score, last_reviewed_at, next_review_at)
      VALUES (uid, trim(v.word), v.translation_pt, v.phonetic_ipa, v.definition_en, v.example_sentence,
        coalesce(v.part_of_speech, 'noun'), coalesce(v.cefr_level, 'B1'), v.context_note,
        coalesce(v.status, 'learning'), coalesce(v.repetition_count, 0), coalesce(v.interval_days, 0),
        coalesce(v.ease_factor, 2.5), coalesce(v.retrieval_score, 50), v.last_reviewed_at, coalesce(v.next_review_at, now()));
    ELSE
      UPDATE public.user_vocabulary SET translation_pt = v.translation_pt, phonetic_ipa = v.phonetic_ipa,
        definition_en = v.definition_en, example_sentence = v.example_sentence, part_of_speech = coalesce(v.part_of_speech, part_of_speech),
        cefr_level = coalesce(v.cefr_level, cefr_level), context_note = v.context_note, status = coalesce(v.status, status),
        repetition_count = coalesce(v.repetition_count, repetition_count), interval_days = coalesce(v.interval_days, interval_days),
        ease_factor = coalesce(v.ease_factor, ease_factor), retrieval_score = coalesce(v.retrieval_score, retrieval_score),
        last_reviewed_at = v.last_reviewed_at, next_review_at = coalesce(v.next_review_at, next_review_at)
      WHERE id = existing_id AND user_id = uid;
    END IF;
  END LOOP;
  FOR item IN SELECT value FROM jsonb_array_elements(p_backup->'lessons') LOOP
    IF coalesce(length(item->>'lesson_id'), 0) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid lesson'; END IF;
    INSERT INTO public.user_lesson_progress (user_id, lesson_id, level_category, is_completed, xp_earned, completed_at)
    VALUES (uid, item->>'lesson_id', coalesce(item->>'level_category', 'B1'),
      coalesce((item->>'is_completed')::boolean, true), coalesce((item->>'xp_earned')::int, 50),
      coalesce((item->>'completed_at')::timestamptz, now()))
    ON CONFLICT (user_id, lesson_id) DO UPDATE SET level_category = EXCLUDED.level_category,
      is_completed = EXCLUDED.is_completed, xp_earned = EXCLUDED.xp_earned, completed_at = EXCLUDED.completed_at;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.restore_learning_backup(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_learning_backup(jsonb) TO authenticated;
COMMIT;
