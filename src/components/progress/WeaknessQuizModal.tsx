"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import {
  CheckCircle2,
  AlertCircle,
  Award,
  RotateCcw,
  TrendingUp,
} from "lucide-react";
import confetti from "canvas-confetti";
import { createClient } from "@/lib/supabase/client";
import { CURRICULUM_LESSONS } from "@/lib/curriculum-data";
import { saveVocabularyReview } from "@/lib/vocabulary-review";
import {
  buildTargetedExercises,
  calculateAttemptStats,
  type PracticeAttemptRow,
  type PracticeVocabCandidate,
  type TargetedExercise,
  type TargetedSkill,
} from "@/lib/targeted-practice";
import type { CEFRLevel, SkillRadarData } from "@/types/profile";
import type { VocabularyItem } from "@/types/vocabulary";

interface WeaknessQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  userLevel?: CEFRLevel;
  radarData?: SkillRadarData;
  onRewardXp?: (xp: number) => void;
}

const SKILL_LABELS: Record<TargetedSkill, string> = {
  speaking: "Speaking",
  vocabulary: "Vocabulary",
  grammar: "Grammar",
};

function toVocabularyItem(row: PracticeVocabCandidate): VocabularyItem {
  return {
    id: row.id,
    word: row.word,
    phoneticIpa: "/.../",
    partOfSpeech: "noun",
    cefrLevel: (row.cefr_level as CEFRLevel) || "B1",
    translationPt: row.translation_pt,
    definitionEn: "",
    exampleSentence: row.example_sentence || "",
    repetitionCount: row.repetition_count || 0,
    intervalDays: row.interval_days || 1,
    easeFactor: Number(row.ease_factor) || 2.5,
    nextReviewDate: row.next_review_at || new Date().toISOString(),
    status: (row.status as VocabularyItem["status"]) || "learning",
  };
}

export function WeaknessQuizModal({
  isOpen,
  onClose,
  userLevel = "B1+",
  radarData,
}: WeaknessQuizModalProps) {
  const [loading, setLoading] = useState(false);
  const [vocabMap, setVocabMap] = useState<Map<string, PracticeVocabCandidate>>(new Map());
  const [exercises, setExercises] = useState<TargetedExercise[]>([]);
  const [focusSkill, setFocusSkill] = useState<TargetedSkill | null>(null);
  const [attempts, setAttempts] = useState<PracticeAttemptRow[]>([]);
  const [attemptsTableAvailable, setAttemptsTableAvailable] = useState(true);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [correctCount, setCorrectCount] = useState(0);
  const [isCompleted, setIsCompleted] = useState(false);
  const [srsUpdated, setSrsUpdated] = useState(false);

  const [sessionKey, setSessionKey] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    async function load() {
      setLoading(true);
      setCurrentIndex(0);
      setSelectedAnswer(null);
      setIsAnswered(false);
      setCorrectCount(0);
      setIsCompleted(false);
      setSrsUpdated(false);

      let vocabRows: PracticeVocabCandidate[] = [];
      let pastAttempts: PracticeAttemptRow[] = [];
      let tableOk = true;

      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const [vocabRes, attemptsRes] = await Promise.all([
            supabase
              .from("user_vocabulary")
              .select("id,word,translation_pt,example_sentence,status,cefr_level,next_review_at,repetition_count,interval_days,ease_factor")
              .eq("user_id", user.id)
              .limit(100),
            supabase
              .from("practice_attempts")
              .select("exercise_id,source,skill,is_correct,created_at")
              .eq("user_id", user.id)
              .order("created_at", { ascending: false })
              .limit(200),
          ]);

          if (!vocabRes.error && vocabRes.data) {
            vocabRows = vocabRes.data as PracticeVocabCandidate[];
          }
          if (attemptsRes.error) {
            tableOk = false;
          } else if (attemptsRes.data) {
            pastAttempts = attemptsRes.data as PracticeAttemptRow[];
          }
        }
      } catch {
        tableOk = false;
      }

      if (!active) return;
      const map = new Map<string, PracticeVocabCandidate>();
      for (const row of vocabRows) map.set(row.id, row);

      const generated = buildTargetedExercises({
        level: userLevel,
        radarData,
        vocabulary: vocabRows,
        lessons: CURRICULUM_LESSONS,
        limit: 5,
      });

      setVocabMap(map);
      setExercises(generated.exercises);
      setFocusSkill(generated.focusSkill);
      setAttempts(pastAttempts);
      setAttemptsTableAvailable(tableOk);
      setLoading(false);
    }
    void load();
    return () => { active = false; };
  }, [isOpen, userLevel, radarData, sessionKey]);

  const currentQ = exercises[currentIndex];
  const stats = useMemo(() => calculateAttemptStats(attempts), [attempts]);

  const handleSelectOption = async (idx: number) => {
    if (isAnswered || !currentQ) return;
    const isCorrect = idx === currentQ.correctIndex;
    setSelectedAnswer(idx);
    setIsAnswered(true);
    setSrsUpdated(false);
    if (isCorrect) setCorrectCount((prev) => prev + 1);

    const newAttempt: PracticeAttemptRow = {
      exercise_id: currentQ.id,
      source: currentQ.source,
      skill: currentQ.skill,
      is_correct: isCorrect,
      created_at: new Date().toISOString(),
    };
    setAttempts((prev) => [newAttempt, ...prev]);

    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user && attemptsTableAvailable) {
        const { error } = await supabase.from("practice_attempts").insert({
          user_id: user.id,
          exercise_id: newAttempt.exercise_id,
          source: newAttempt.source,
          skill: newAttempt.skill,
          is_correct: newAttempt.is_correct,
        });
        if (error) setAttemptsTableAvailable(false);
      }
    } catch {
      setAttemptsTableAvailable(false);
    }

    if (currentQ.source === "vocabulary" && currentQ.vocabId) {
      const candidate = vocabMap.get(currentQ.vocabId);
      if (candidate) {
        try {
          await saveVocabularyReview(toVocabularyItem(candidate), isCorrect ? 4 : 1);
          setSrsUpdated(true);
        } catch {
          // Keep quiz responsive even if SRS update fails
        }
      }
    }
  };

  const handleNext = () => {
    if (currentIndex + 1 < exercises.length) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedAnswer(null);
      setIsAnswered(false);
      setSrsUpdated(false);
    } else {
      setIsCompleted(true);
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#f59e0b", "#10b981", "#ffffff"],
      });
    }
  };

  const handleRestart = () => {
    setSessionKey((k) => k + 1);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Exercícios Personalizados (P6)"
      description={
        focusSkill
          ? `Foco atual em ${SKILL_LABELS[focusSkill]}, combinando currículo ${userLevel} e vocabulário SRS.`
          : `Prática direcionada para o nível ${userLevel} com currículo verificado e vocabulário SRS.`
      }
      maxWidth="lg"
    >
      {loading ? (
        <div className="py-10 text-center text-sm text-zinc-400">
          Preparando exercícios para o seu nível e dificuldades...
        </div>
      ) : exercises.length === 0 ? (
        <div className="py-10 text-center space-y-3">
          <p className="text-sm text-zinc-300">Não há exercícios disponíveis no momento.</p>
          <Button variant="outline" onClick={onClose}>Fechar</Button>
        </div>
      ) : !isCompleted && currentQ ? (
        <div className="space-y-5">
          {/* Progress header */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 font-mono">
            <span>
              Questão {currentIndex + 1} de {exercises.length}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30">
              {SKILL_LABELS[currentQ.skill]} • {currentQ.source === "vocabulary" ? "SRS" : currentQ.level}
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-amber-400 transition-all duration-300"
              style={{ width: `${((currentIndex + (isAnswered ? 1 : 0)) / exercises.length) * 100}%` }}
            />
          </div>

          {!attemptsTableAvailable && (
            <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
              Histórico permanente aguardando migração do banco (<code>practice_attempts</code>). Os acertos desta sessão continuam sendo mostrados.
            </p>
          )}

          {/* Question */}
          <div className="p-4 rounded-2xl bg-[#14141e] border border-white/10 space-y-1.5">
            <p className="text-xs text-zinc-400">{currentQ.contextPt}</p>
            <h4 className="text-base font-bold text-white leading-snug">{currentQ.question}</h4>
          </div>

          {/* Options */}
          <div className="space-y-2">
            {currentQ.options.map((opt, idx) => {
              const isSelected = selectedAnswer === idx;
              const isCorrect = idx === currentQ.correctIndex;
              let style = "bg-white/5 border-white/10 text-zinc-200 hover:bg-white/10";
              if (isAnswered) {
                if (isCorrect) style = "bg-emerald-500/20 border-emerald-400/50 text-emerald-200";
                else if (isSelected) style = "bg-red-500/20 border-red-400/50 text-red-200";
                else style = "bg-white/5 border-white/5 text-zinc-500";
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={isAnswered}
                  onClick={() => void handleSelectOption(idx)}
                  className={`w-full text-left px-4 py-3 rounded-2xl border text-sm font-medium transition-all cursor-pointer flex items-center justify-between gap-2 ${style}`}
                >
                  <span>{opt}</span>
                  {isAnswered && isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                  {isAnswered && isSelected && !isCorrect && <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />}
                </button>
              );
            })}
          </div>

          {/* Explanation */}
          {isAnswered && (
            <div className="p-4 rounded-2xl bg-[#14141e] border border-white/10 space-y-1.5 text-xs">
              <div className={`font-bold ${selectedAnswer === currentQ.correctIndex ? "text-emerald-400" : "text-amber-300"}`}>
                {selectedAnswer === currentQ.correctIndex ? "Resposta correta!" : "Boa tentativa — revise este ponto:"}
              </div>
              <p className="text-zinc-300 leading-relaxed">{currentQ.explanationPt}</p>
              {srsUpdated && (
                <p className="text-emerald-300 font-mono text-[11px]">
                  ✓ Revisão espaçada (SRS) atualizada para esta palavra.
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button variant="gold" disabled={!isAnswered} onClick={handleNext}>
              {currentIndex + 1 < exercises.length ? "Próxima Questão" : "Ver Resultado & Evolução"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-6 py-4 text-center">
          <div className="w-16 h-16 rounded-3xl bg-amber-500/20 border border-amber-400/40 mx-auto flex items-center justify-center text-amber-400">
            <Award className="w-8 h-8" />
          </div>

          <div className="space-y-1">
            <h3 className="text-xl font-black text-white">Sessão concluída!</h3>
            <p className="text-sm text-zinc-400">
              Você acertou <strong className="text-emerald-400">{correctCount}/{exercises.length}</strong> neste treino (
              <strong className="text-white font-mono">{Math.round((correctCount / exercises.length) * 100)}%</strong>).
            </p>
          </div>

          {stats.totalAttempts > 0 && (
            <div className="p-4 rounded-2xl bg-[#14141e] border border-white/10 text-left space-y-3">
              <div className="flex items-center justify-between text-xs font-mono text-zinc-300">
                <span className="flex items-center gap-1.5 uppercase font-bold">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Precisão acumulada ({stats.totalAttempts} tentativas)</span>
                </span>
                <span className="text-white font-bold">{stats.accuracyPercent}%</span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                {(["speaking", "vocabulary", "grammar"] as const).map((skill) => {
                  const s = stats.bySkill[skill];
                  return (
                    <div key={skill} className="rounded-xl bg-[#0d0d14] border border-white/5 p-2.5">
                      <div className="text-[10px] text-zinc-400 font-mono">{SKILL_LABELS[skill]}</div>
                      <div className="text-sm font-black font-mono text-white mt-0.5">
                        {s.accuracyPercent !== null ? `${s.accuracyPercent}%` : "—"}
                      </div>
                      <div className="text-[10px] text-zinc-500">{s.attempts} tent.</div>
                    </div>
                  );
                })}
              </div>

              {stats.trendDeltaPercent !== null && (
                <p className="text-[11px] text-zinc-400">
                  Tendência recente:{" "}
                  <strong className={stats.trendDeltaPercent >= 0 ? "text-emerald-400" : "text-amber-300"}>
                    {stats.trendDeltaPercent >= 0 ? `+${stats.trendDeltaPercent}` : stats.trendDeltaPercent} p.p.
                  </strong>{" "}
                  comparando suas tentativas mais antigas e recentes.
                </p>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button variant="outline" onClick={handleRestart} className="w-full sm:w-auto">
              <RotateCcw className="w-4 h-4 mr-1.5" />
              <span>Novo Treino</span>
            </Button>
            <Button variant="gold" onClick={onClose} className="w-full sm:w-auto">
              Fechar
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
