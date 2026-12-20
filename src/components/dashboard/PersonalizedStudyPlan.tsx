"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, Clock, RefreshCw } from "lucide-react";
import { CURRICULUM_LESSONS } from "@/lib/curriculum-data";
import { buildStudyPlan, lessonLevel, type AssessmentScores } from "@/lib/study-plan";
import { createClient } from "@/lib/supabase/client";

type Snapshot = { level: string; goal: number; due: number; completed: string[]; scores: AssessmentScores | null; previous: number | null };

export function PersonalizedStudyPlan() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [minutes, setMinutes] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [historyUnavailable, setHistoryUnavailable] = useState(false);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) throw new Error("Session unavailable");
        const [profile, due, lessons, history] = await Promise.all([
          supabase.from("profiles").select("cefr_level,daily_goal_minutes").eq("id", user.id).single(),
          supabase.from("user_vocabulary").select("id", { count: "exact", head: true }).eq("user_id", user.id)
            .or(`next_review_at.is.null,next_review_at.lte.${new Date().toISOString()}`),
          supabase.from("user_lesson_progress").select("lesson_id").eq("user_id", user.id).eq("is_completed", true),
          supabase.from("practice_assessments").select("overall_score,fluency_score,vocabulary_score,grammar_score,naturalness_score")
            .eq("user_id", user.id).order("created_at", { ascending: false }).limit(2),
        ]);
        if (profile.error || due.error || lessons.error || !profile.data) throw new Error("Plan data unavailable");
        if (!active) return;
        setSnapshot({ level: profile.data.cefr_level || "B1", goal: Math.max(5, Math.min(60, Number(profile.data.daily_goal_minutes) || 20)),
          due: due.count ?? 0, completed: (lessons.data ?? []).map((row) => row.lesson_id),
          scores: history.error ? null : history.data?.[0] ?? null, previous: history.data?.[1]?.overall_score ?? null });
        setHistoryUnavailable(!!history.error);
        setError(false);
      } catch {
        if (active) setError(true);
      }
    }
    void load();
    return () => { active = false; };
  }, [refresh]);

  const duration = minutes ?? snapshot?.goal ?? 20;
  const steps = useMemo(() => snapshot ? buildStudyPlan({ level: snapshot.level, minutes: duration,
    dueCount: snapshot.due, lessons: CURRICULUM_LESSONS, completed: snapshot.completed, scores: snapshot.scores }) : [], [snapshot, duration]);
  const level = lessonLevel(snapshot?.level);
  const levelLessons = CURRICULUM_LESSONS.filter((lesson) => lesson.level === level);
  const completed = levelLessons.filter((lesson) => snapshot?.completed.includes(lesson.id)).length;
  const durations = [...new Set([10, 20, 30, 45, ...(snapshot ? [snapshot.goal] : [])])].sort((a, b) => a - b);

  return (
    <section aria-labelledby="study-plan-title" className="rounded-3xl p-6 sm:p-8 bg-[#0d0d14] border border-amber-500/30 shadow-2xl space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-amber-300 text-xs font-mono font-bold uppercase"><CalendarDays className="w-4 h-4" /> Plano diário</div>
          <h2 id="study-plan-title" className="text-xl sm:text-2xl font-black text-white mt-2">Seu plano de estudos</h2>
          <p className="text-sm text-zinc-400 mt-1">Atividades sugeridas para seu nível e suas revisões.</p>
        </div>
        {snapshot && <div className="flex flex-wrap items-center gap-2" aria-label="Tempo disponível">
          <Clock className="w-4 h-4 text-amber-400" />
          {durations.map((value) => <button key={value} type="button" aria-pressed={duration === value} onClick={() => setMinutes(value)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold ${duration === value ? "bg-amber-500 text-zinc-950" : "bg-white/5 text-zinc-300 hover:bg-white/10"}`}>{value} min</button>)}
        </div>}
      </div>
      {error ? <div role="alert" className="text-sm text-zinc-300">Não foi possível carregar seu plano. <button className="text-amber-300 underline" onClick={() => setRefresh((n) => n + 1)}>Tentar novamente</button></div>
        : !snapshot ? <p role="status" className="text-sm text-zinc-400">Carregando seu plano...</p> : <>
          <div className="flex flex-wrap gap-3 text-xs text-zinc-300">
            <span className="rounded-full bg-white/5 px-3 py-1">Nível {snapshot.level}</span>
            <span className="rounded-full bg-white/5 px-3 py-1">{completed}/{levelLessons.length} lições concluídas</span>
            <span className="rounded-full bg-white/5 px-3 py-1">{snapshot.due} revisões pendentes</span>
            {snapshot.scores && <span className="rounded-full bg-white/5 px-3 py-1">Última avaliação {snapshot.scores.overall_score}/10
              {snapshot.previous !== null && ` · variação ${(snapshot.scores.overall_score - snapshot.previous).toFixed(1)}`}</span>}
          </div>
          {historyUnavailable && <p className="text-xs text-amber-300">Histórico de avaliações indisponível. O plano usa seu nível e suas revisões.</p>}
          {!historyUnavailable && !snapshot.scores && <p className="text-xs text-zinc-400">Finalize uma conversa com avaliação para incluir suas dificuldades nas próximas sugestões.</p>}
          <ol className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {steps.map((step, index) => <li key={step.kind} className="rounded-2xl bg-[#14141e] border border-white/10 p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs text-amber-300 font-mono"><span>Etapa {index + 1}</span><span>{step.minutes} min</span></div>
              <h3 className="font-bold text-white">{step.title}</h3>
              <p className="text-xs text-zinc-400 flex-1">{step.reason}</p>
              <Link href={step.href} className="inline-flex items-center gap-1 text-sm font-semibold text-amber-300 hover:text-amber-200">Começar <ArrowRight className="w-4 h-4" /></Link>
            </li>)}
          </ol>
          {!steps.length && <p className="text-sm text-zinc-400">Escolha mais tempo para receber uma sugestão.</p>}
          <button type="button" onClick={() => setRefresh((n) => n + 1)} className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"><RefreshCw className="w-3.5 h-3.5" /> Atualizar plano</button>
        </>}
    </section>
  );
}
