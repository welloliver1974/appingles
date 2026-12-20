-- Apply in a test project first. Back up securely before deployment.
BEGIN;
CREATE TABLE IF NOT EXISTS public.ai_credentials (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  encrypted_config text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.ai_legacy_credentials (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  config jsonb NOT NULL
);
CREATE TABLE IF NOT EXISTS public.ai_request_limits (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  minute timestamptz NOT NULL,
  requests integer NOT NULL
);
ALTER TABLE public.ai_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_legacy_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_request_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_credentials, public.ai_legacy_credentials, public.ai_request_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_credentials, public.ai_legacy_credentials, public.ai_request_limits TO service_role;

-- Move existing keys out of the browser-readable profile. They can be
-- encrypted through the authenticated migration endpoint after deployment.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'ai_api_key') THEN
    INSERT INTO public.ai_legacy_credentials (user_id, config)
    SELECT id, jsonb_build_object('provider', coalesce(ai_provider, 'openrouter'),
      'apiKey', ai_api_key, 'model', coalesce(ai_model, 'meta-llama/llama-3.3-70b-instruct'),
      'baseUrl', CASE WHEN ai_provider IN ('custom', 'ollama') THEN nullif(ai_base_url, '') ELSE NULL END, 'temperature', coalesce(ai_temperature, 0.7),
      'maxTokens', coalesce(ai_max_tokens, 2048))
    FROM public.profiles WHERE ai_api_key IS NOT NULL AND ai_api_key <> ''
    ON CONFLICT (user_id) DO NOTHING;
    ALTER TABLE public.profiles DROP COLUMN ai_api_key;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.consume_ai_request(p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE n integer;
BEGIN
  INSERT INTO public.ai_request_limits AS l (user_id, minute, requests)
  VALUES (p_user_id, date_trunc('minute', now()), 1)
  ON CONFLICT (user_id) DO UPDATE SET
    minute = EXCLUDED.minute,
    requests = CASE WHEN l.minute = EXCLUDED.minute THEN least(l.requests + 1, 31) ELSE 1 END
  RETURNING requests INTO n;
  RETURN n <= 30;
END $$;
REVOKE ALL ON FUNCTION public.consume_ai_request(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_ai_request(uuid) TO service_role;
COMMIT;
