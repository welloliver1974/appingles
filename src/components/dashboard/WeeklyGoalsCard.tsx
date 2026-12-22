"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  Pencil,
  Save,
  Target,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  DEFAULT_WEEKLY_GOALS,
  WEEKLY_GOAL_LIMITS,
  buildWeeklyReport,
  getWeekBounds,
  normalizeWeeklyGoalsRow,
  validateWeeklyGoals,
  type AssessmentHistoryRow,
  type LessonProgressRow,
  type VocabularyActivityRow,
  type WeeklyGoals,
} from "@/lib/weekly-goals";

interface WeeklyGoalsCardProps {
  compact?: boolean;
}

type LoadedData = {
  lessons: LessonProgressRow[];
  vocabulary: VocabularyActivityRow[];
  assessments: AssessmentHistoryRow[];
  dueCount: number;
  goals: WeeklyGoals;
  goalsTableAvailable: boolean;
};

function formatSignedDelta(value: number): string {
  return value > 0 ? `+${value.toFixed(1)}` : value.toFixed(1);
}

export function WeeklyGoalsCard({ compact = false }: WeeklyGoalsCardProps) {
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const bounds = useMemo(() => (isClient ? getWeekBounds() : null), [isClient]);

  const [data, setData] = useState<LoadedData | null>(null);
  const [error, setError] = useState(false);
  const [refresh, setRefresh] = useState(0);

  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<WeeklyGoals>(DEFAULT_WEEKLY_GOALS);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();
        if (authError || !user) throw new Error("Session unavailable");

        const [lessonsRes, vocabRes, dueRes, assessmentsRes, goalsRes] = await Promise.all([
          supabase
            .from("user_lesson_progress")
            .select("lesson_id,is_completed,completed_at")
            .eq("user_id", user.id),
          supabase
            .from("user_vocabulary")
            .select("id,word,last_reviewed_at")
            .eq("user_id", user.id)
            .not("last_reviewed_at", "is", null),
          supabase
            .from("user_vocabulary")
            .select("id", { count: "exact", head: true })
            .eq("user_id", user.id)
            .or(`next_review_at.is.null,next_review_at.lte.${new Date().toISOString()}`),
          supabase
            .from("practice_assessments")
            .select("overall_score,fluency_score,vocabulary_score,grammar_score,naturalness_score,created_at")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(50),
          supabase
            .from("weekly_goals")
            .select("lessons_target,assessments_target,vocabulary_target")
            .eq("user_id", user.id)
            .maybeSingle(),
        ]);

        if (lessonsRes.error || vocabRes.error || dueRes.error) {
          throw new Error("Weekly activity unavailable");
        }
        if (!active) return;

        const goalsTableAvailable = !goalsRes.error;
        const resolvedGoals = goalsTableAvailable
          ? normalizeWeeklyGoalsRow(goalsRes.data)
          : { ...DEFAULT_WEEKLY_GOALS };

        setData({
          lessons: (lessonsRes.data ?? []) as LessonProgressRow[],
          vocabulary: (vocabRes.data ?? []) as VocabularyActivityRow[],
          assessments: assessmentsRes.error ? [] : ((assessmentsRes.data ?? []) as AssessmentHistoryRow[]),
          dueCount: dueRes.count ?? 0,
          goals: resolvedGoals,
          goalsTableAvailable,
        });
        setDraft(resolvedGoals);
        setError(false);
      } catch {
        if (active) setError(true);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [refresh]);

  const report = useMemo(() => {
    if (!data || !bounds) return null;
    return buildWeeklyReport({
      goals: data.goals,
      bounds,
      lessons: data.lessons,
      vocabulary: data.vocabulary,
      assessments: data.assessments,
      dueCount: data.dueCount,
    });
  }, [data, bounds]);

  const handleSaveGoals = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!data) return;
    setSaveMessage(null);

    let validated: WeeklyGoals;
    try {
      validated = validateWeeklyGoals({
        lessonsTarget: Number(draft.lessonsTarget),
        assessmentsTarget: Number(draft.assessmentsTarget),
        vocabularyTarget: Number(draft.vocabularyTarget),
      });
    } catch (err) {
      setSaveMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Valores inválidos.",
      });
      return;
    }

    if (!data.goalsTableAvailable) {
      setSaveMessage({
        type: "error",
        text: "A tabela weekly_goals ainda não foi aplicada no banco de dados.",
      });
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sessão expirada.");

      const { error: upsertError } = await supabase.from("weekly_goals").upsert(
        {
          user_id: user.id,
          lessons_target: validated.lessonsTarget,
          assessments_target: validated.assessmentsTarget,
          vocabulary_target: validated.vocabularyTarget,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" }
      );
      if (upsertError) throw upsertError;

      setData((prev) => (prev ? { ...prev, goals: validated } : prev));
      setDraft(validated);
      setIsEditing(false);
      setSaveMessage({ type: "success", text: "Metas semanais salvas!" });
    } catch {
      setSaveMessage({
        type: "error",
        text: "Não foi possível salvar suas metas semanais.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-labelledby="weekly-goals-title"
      className="rounded-3xl p-6 sm:p-8 bg-[#0d0d14] border border-white/10 shadow-2xl space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-amber-300 text-xs font-mono font-bold uppercase">
            <CalendarRange className="w-4 h-4" />
            <span>Metas semanais{bounds ? ` · ${bounds.label}` : ""}</span>
          </div>
          <h2 id="weekly-goals-title" className="text-xl sm:text-2xl font-black text-white mt-2">
            {compact ? "Seu ritmo na semana" : "Relatório & Metas Semanais"}
          </h2>
          <p className="text-sm text-zinc-400 mt-1">
            Contagem baseada apenas em atividades registradas entre segunda e domingo.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {data && data.goalsTableAvailable && !isEditing && (
            <button
              type="button"
              onClick={() => {
                setDraft(data.goals);
                setSaveMessage(null);
                setIsEditing(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-200 text-xs font-semibold cursor-pointer transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Editar metas</span>
            </button>
          )}
          {compact && (
            <Link
              href="/progress"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300 text-xs font-semibold transition-colors"
            >
              <span>Ver relatório</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {error ? (
        <div role="alert" className="text-sm text-zinc-300">
          Não foi possível carregar suas metas semanais.{" "}
          <button className="text-amber-300 underline cursor-pointer" onClick={() => setRefresh((n) => n + 1)}>
            Tentar novamente
          </button>
        </div>
      ) : !report || !data ? (
        <p role="status" className="text-sm text-zinc-400">
          Carregando metas da semana...
        </p>
      ) : (
        <>
          {!data.goalsTableAvailable && (
            <p className="text-xs text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
              Metas personalizadas ainda não estão ativas no banco. Exibindo metas padrão (2 lições, 2 avaliações, 10 palavras).
            </p>
          )}

          {saveMessage && (
            <p
              role={saveMessage.type === "error" ? "alert" : "status"}
              className={`text-xs rounded-xl px-3 py-2 border ${
                saveMessage.type === "error"
                  ? "text-red-300 bg-red-500/10 border-red-500/30"
                  : "text-emerald-300 bg-emerald-500/10 border-emerald-500/30"
              }`}
            >
              {saveMessage.text}
            </p>
          )}

          {isEditing && (
            <form
              onSubmit={handleSaveGoals}
              className="rounded-2xl bg-[#14141e] border border-amber-500/30 p-4 space-y-4"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 text-xs text-zinc-300">
                  <span className="font-semibold block">Lições finalizadas / semana</span>
                  <input
                    type="number"
                    min={WEEKLY_GOAL_LIMITS.lessonsTarget.min}
                    max={WEEKLY_GOAL_LIMITS.lessonsTarget.max}
                    value={draft.lessonsTarget}
                    onChange={(e) => setDraft((prev) => ({ ...prev, lessonsTarget: Number(e.target.value) }))}
                    className="w-full rounded-xl bg-[#0d0d14] border border-white/10 px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-400"
                  />
                </label>
                <label className="space-y-1 text-xs text-zinc-300">
                  <span className="font-semibold block">Conversas avaliadas / semana</span>
                  <input
                    type="number"
                    min={WEEKLY_GOAL_LIMITS.assessmentsTarget.min}
                    max={WEEKLY_GOAL_LIMITS.assessmentsTarget.max}
                    value={draft.assessmentsTarget}
                    onChange={(e) => setDraft((prev) => ({ ...prev, assessmentsTarget: Number(e.target.value) }))}
                    className="w-full rounded-xl bg-[#0d0d14] border border-white/10 px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-400"
                  />
                </label>
                <label className="space-y-1 text-xs text-zinc-300">
                  <span className="font-semibold block">Palavras revisadas / semana</span>
                  <input
                    type="number"
                    min={WEEKLY_GOAL_LIMITS.vocabularyTarget.min}
                    max={WEEKLY_GOAL_LIMITS.vocabularyTarget.max}
                    value={draft.vocabularyTarget}
                    onChange={(e) => setDraft((prev) => ({ ...prev, vocabularyTarget: Number(e.target.value) }))}
                    className="w-full rounded-xl bg-[#0d0d14] border border-white/10 px-3 py-2 text-white font-mono focus:outline-none focus:border-amber-400"
                  />
                </label>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setSaveMessage(null);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 text-xs font-semibold cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancelar</span>
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1 px-4 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-zinc-950 text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? "Salvando..." : "Salvar metas"}</span>
                </button>
              </div>
            </form>
          )}

          {!report.hasAnyActivity && (
            <div className="rounded-2xl bg-[#14141e] border border-white/5 p-4 text-xs text-zinc-400">
              Sem atividades registradas nesta semana ainda. Conclua uma lição, revise palavras ou finalize uma conversa avaliada para acompanhar sua evolução.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {report.progress.map((item) => {
              const isDone = item.target > 0 && item.completed >= item.target;
              return (
                <div
                  key={item.key}
                  className={`rounded-2xl bg-[#14141e] border p-4 flex flex-col gap-3 ${
                    isDone ? "border-emerald-500/30" : "border-white/10"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-white">{item.label}</h3>
                      <p className="text-xs font-mono text-zinc-400 mt-0.5">
                        <strong className="text-white">{item.completed}</strong> / {item.target} {item.unit}
                      </p>
                    </div>
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <span className="text-xs font-mono font-bold text-amber-300">{item.percent}%</span>
                    )}
                  </div>

                  <div className="h-2 w-full rounded-full bg-white/5 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        isDone ? "bg-emerald-400" : "bg-amber-400"
                      }`}
                      style={{ width: `${item.percent}%` }}
                    />
                  </div>

                  {!compact && item.note && (
                    <p className="text-[11px] text-zinc-500">{item.note}</p>
                  )}

                  <Link
                    href={item.href}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200 mt-auto"
                  >
                    <span>Praticar</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#14141e] border border-amber-500/20 p-4 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase text-amber-300">
                <Target className="w-3.5 h-3.5" />
                <span>Foco recomendado da semana</span>
              </div>
              <h3 className="text-sm font-bold text-white">{report.recommendation.title}</h3>
              <p className="text-xs text-zinc-400">{report.recommendation.reason}</p>
              <Link
                href={report.recommendation.href}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 hover:text-amber-200 pt-1"
              >
                <span>Começar agora</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="rounded-2xl bg-[#14141e] border border-white/10 p-4 space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase text-zinc-300">
                {report.scoreDelta && report.scoreDelta.overall >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                ) : report.scoreDelta ? (
                  <TrendingDown className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <TrendingUp className="w-3.5 h-3.5 text-zinc-500" />
                )}
                <span>
                  Variação de notas
                  {report.scoreDelta
                    ? report.scoreDelta.scope === "week"
                      ? ` (${report.scoreDelta.comparedCount} avaliações na semana)`
                      : " (2 avaliações mais recentes)"
                    : ""}
                </span>
              </div>

              {!report.scoreDelta ? (
                <p className="text-xs text-zinc-400">
                  Conclua pelo menos 2 conversas avaliadas para acompanhar a variação real das suas notas.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2 text-xs font-mono">
                  <span
                    className={`rounded-full px-2.5 py-1 border ${
                      report.scoreDelta.overall >= 0
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                        : "bg-amber-500/10 border-amber-500/30 text-amber-300"
                    }`}
                  >
                    Geral {formatSignedDelta(report.scoreDelta.overall)}
                  </span>
                  {report.scoreDelta.speaking !== null && (
                    <span className="rounded-full px-2.5 py-1 bg-white/5 border border-white/10 text-zinc-200">
                      Speaking {formatSignedDelta(report.scoreDelta.speaking)}
                    </span>
                  )}
                  {report.scoreDelta.vocabulary !== null && (
                    <span className="rounded-full px-2.5 py-1 bg-white/5 border border-white/10 text-zinc-200">
                      Vocabulary {formatSignedDelta(report.scoreDelta.vocabulary)}
                    </span>
                  )}
                  {report.scoreDelta.grammar !== null && (
                    <span className="rounded-full px-2.5 py-1 bg-white/5 border border-white/10 text-zinc-200">
                      Grammar {formatSignedDelta(report.scoreDelta.grammar)}
                    </span>
                  )}
                </div>
              )}

              <p className="text-[11px] text-zinc-500">
                Escuta, leitura e escrita ainda não possuem histórico estruturado para metas automáticas.
              </p>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
