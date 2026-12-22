"use client";

import React, { useState, useEffect, useMemo, useSyncExternalStore } from "react";
import { PersonalizedStudyPlan } from "@/components/dashboard/PersonalizedStudyPlan";
import { WeeklyGoalsCard } from "@/components/dashboard/WeeklyGoalsCard";
import { QuickActions } from "@/components/dashboard/QuickActions";
import { EnglishRadar } from "@/components/dashboard/EnglishRadar";
import { FlashcardModal } from "@/components/vocabulary/FlashcardModal";
import { VoiceOrb } from "@/components/ui/VoiceOrb";
import { CEFRLevel, SkillRadarData } from "@/types/profile";
import { VocabularyItem } from "@/types/vocabulary";
import { EMPTY_SKILL_RADAR, buildSkillRadar } from "@/lib/skill-radar";
import { playPronunciation } from "@/lib/audio";
import { createClient } from "@/lib/supabase/client";
import {
  Brain,
  ArrowRight,
  Volume2,
  Flame,
  Check,
  Target,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { getDailyChallenge } from "@/lib/daily-challenge";
import { claimLearningReward } from "@/lib/learning-rewards";
import { saveVocabularyReview } from "@/lib/vocabulary-review";
import confetti from "canvas-confetti";
import Link from "next/link";

interface DBVocabItem {
  id: string;
  word: string;
  phonetic_ipa?: string;
  part_of_speech?: "noun" | "verb" | "phrasal_verb" | "adjective" | "adverb" | "connector" | "idiom";
  cefr_level?: string;
  translation_pt: string;
  definition_en?: string;
  example_sentence?: string;
  repetition_count?: number;
  interval_days?: number;
  ease_factor?: number;
  next_review_at?: string;
  status?: "new" | "learning" | "reviewing" | "active" | "mastered" | "difficult";
}

export default function DashboardPage() {
  const [level, setLevel] = useState<CEFRLevel>("B1+");
  const [isSRSModalOpen, setIsSRSModalOpen] = useState(false);
  const [srsItems, setSrsItems] = useState<VocabularyItem[]>([]);
  const [streakDays, setStreakDays] = useState(0);
  const [userXp, setUserXp] = useState(0);
  const [userName, setUserName] = useState("");
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(20);

  const [radarData, setRadarData] = useState<SkillRadarData>(EMPTY_SKILL_RADAR);

  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const challenge = useMemo(
    () => (isClient ? getDailyChallenge(level) : null),
    [isClient, level]
  );
  const [claimedDate, setClaimedDate] = useState<string | null>(null);
  const [claimPending, setClaimPending] = useState(false);
  const handleRate = async (item: VocabularyItem, rating: number) => {
    const updated = await saveVocabularyReview(item, rating);
    setSrsItems((previous) => previous.map((entry) => entry.id === item.id ? updated : entry));
  };
  const isChallengeDone = !!challenge && claimedDate === challenge.dateKey;

  useEffect(() => {
    if (!challenge) return;
    const challengeDateKey = challenge.dateKey;
    let active = true;
    async function loadClaim() {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from("learning_reward_claims").select("reward_key")
        .eq("user_id", user.id).eq("reward_key", `daily:${challengeDateKey}`).maybeSingle();
      if (active && data) setClaimedDate(challengeDateKey);
    }
    void loadClaim().catch(() => {});
    return () => { active = false; };
  }, [challenge]);

  const handleCompleteChallenge = async () => {
    if (!challenge || isChallengeDone || claimPending) return;
    setClaimPending(true);
    try {
      const result = await claimLearningReward("daily", challenge.dateKey);
      setClaimedDate(challenge.dateKey);
      setUserXp(result.xp_points);
      if (result.awarded) {
        confetti({ particleCount: 70, spread: 80, origin: { y: 0.6 }, colors: ["#f59e0b", "#10b981", "#ffffff"] });
      }
    } catch (error) {
      alert(error instanceof Error ? error.message : "Falha ao salvar o desafio.");
    } finally { setClaimPending(false); }
  };


  useEffect(() => {
    async function loadDashboardData() {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (user) {
          // 1. Load user profile
          const { data: profile } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .single();

          if (profile) {
            if (profile.cefr_level) setLevel(profile.cefr_level as CEFRLevel);
            if (profile.streak_days !== undefined && profile.streak_days !== null) setStreakDays(profile.streak_days);
            if (profile.xp_points !== undefined && profile.xp_points !== null) setUserXp(profile.xp_points);
            if (profile.daily_goal_minutes) setDailyGoalMinutes(profile.daily_goal_minutes);
            const firstName =
              profile.full_name?.split(" ")[0] ||
              user.user_metadata?.full_name?.split(" ")[0] ||
              "";
            setUserName(firstName);
          }

          // 1b. Load latest practice assessments for skill radar
          const { data: assessments, error: assessmentsError } = await supabase
            .from("practice_assessments")
            .select("overall_score,fluency_score,vocabulary_score,grammar_score,naturalness_score")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(5);

          if (!assessmentsError && assessments) {
            setRadarData(buildSkillRadar(assessments));
          }

          // 2. Load user vocabulary
          const { data: vocab } = await supabase
            .from("user_vocabulary")
            .select("*")
            .eq("user_id", user.id)
            .or(`next_review_at.is.null,next_review_at.lte.${new Date().toISOString()}`)
            .order("next_review_at", { ascending: true, nullsFirst: true })
            .limit(4);

          if (vocab && vocab.length > 0) {
            const mappedVocab: VocabularyItem[] = (vocab as unknown as DBVocabItem[]).map((v) => ({
              id: v.id,
              word: v.word,
              phoneticIpa: v.phonetic_ipa || "/.../",
              partOfSpeech: v.part_of_speech || "noun",
              cefrLevel: (v.cefr_level as CEFRLevel) || "B1+",
              translationPt: v.translation_pt,
              definitionEn: v.definition_en || "",
              exampleSentence: v.example_sentence || "",
              repetitionCount: v.repetition_count || 0,
              intervalDays: v.interval_days || 1,
              easeFactor: Number(v.ease_factor) || 2.5,
              nextReviewDate: v.next_review_at || new Date().toISOString(),
              status: v.status || "learning",
            }));
            setSrsItems(mappedVocab);
          }
        }
      } catch (err) {
        console.error("Dashboard Supabase loading error:", err);
      }
    }

    loadDashboardData();
  }, []);

  // Compute current week calendar days on the client to avoid SSR/client timezone mismatch
  const weekDays = useMemo(() => {
    const dayNames = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
    if (!isClient) {
      return dayNames.map((name) => ({ day: name, date: "--", completed: false, isToday: false }));
    }
    const today = new Date();
    const currentDayIndex = today.getDay(); // 0 is Sunday, 1 is Monday...
    const mondayOffset = currentDayIndex === 0 ? -6 : 1 - currentDayIndex;
    const mondayDate = new Date(today);
    mondayDate.setDate(today.getDate() + mondayOffset);

    return dayNames.map((name, i) => {
      const d = new Date(mondayDate);
      d.setDate(mondayDate.getDate() + i);
      const isPast = d < today && d.toDateString() !== today.toDateString();
      const isToday = d.toDateString() === today.toDateString();
      return {
        day: name,
        date: String(d.getDate()).padStart(2, "0"),
        completed: isPast,
        isToday,
      };
    });
  }, [isClient]);

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Living AI Voice Orb Hero */}
      <VoiceOrb
        userName={userName}
        targetLevel={level}
        streakDays={streakDays}
        dailyGoalMinutes={dailyGoalMinutes}
      />

      {/* Quick Action Cards - 4 Key Pillars */}
      <div>
        <div className="flex items-center justify-between mb-3 px-1">
          <h3 className="text-sm font-bold uppercase tracking-wider text-white/80 font-mono">
            Módulos de Treinamento Rápido
          </h3>
        </div>
        <QuickActions />
      </div>

      {/* Daily Challenge Card (Desafio do Dia) */}
      <div className="p-5 sm:p-7 rounded-3xl bg-[#0d0d14] border border-amber-500/40 shadow-2xl shadow-amber-500/10 space-y-4">
        {!challenge ? (
          <div className="flex items-center gap-3 text-xs text-zinc-400">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-400 shrink-0">
              <Target className="w-6 h-6" />
            </div>
            <span>Carregando desafio do dia...</span>
          </div>
        ) : (
          <>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-400 shadow-lg shadow-amber-500/20 shrink-0">
              <Target className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
                  🏆 DESAFIO DO DIA • {challenge.level}
                </span>
                {isChallengeDone ? (
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Concluído</span>
                  </span>
                ) : (
                  <span className="text-[10px] font-mono font-bold uppercase px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-400/30">
                    +{challenge.xpReward} XP Bônus
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-black text-white tracking-tight mt-1">
                {challenge.title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!isChallengeDone ? (
              <button
                onClick={handleCompleteChallenge}
                disabled={claimPending}
                className="w-full sm:w-auto px-5 py-2.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-md shadow-amber-500/20 cursor-pointer active:scale-95"
              >
                <Sparkles className="w-4 h-4 fill-zinc-950" />
                <span>Marcar Concluído (+{challenge.xpReward} XP)</span>
              </button>
            ) : (
              <div className="text-xs font-mono font-bold text-emerald-400 flex items-center gap-1.5 py-2 px-3 bg-emerald-500/10 rounded-xl border border-emerald-500/30">
                <Check className="w-4 h-4" />
                <span>Desafio diário resgatado!</span>
              </div>
            )}
          </div>
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed font-normal">
          {challenge.description}
        </p>

        <div className="p-3 rounded-2xl bg-[#14141e] border border-white/10 flex items-center justify-between gap-2 text-xs">
          <div className="text-zinc-400">
            <strong className="text-white font-mono font-medium">Missão:</strong> {challenge.taskPrompt}
          </div>
          {challenge.type === "speaking" && (
            <Link href="/talk" className="text-amber-400 hover:text-amber-300 font-bold font-mono text-[11px] shrink-0">
              Ir para o Chat →
            </Link>
          )}
          {challenge.type === "writing" && (
            <Link href="/learn" className="text-amber-400 hover:text-amber-300 font-bold font-mono text-[11px] shrink-0">
              Abrir Writing Lab →
            </Link>
          )}
          {challenge.type === "listening" && (
            <Link href="/progress?tab=listening" className="text-amber-400 hover:text-amber-300 font-bold font-mono text-[11px] shrink-0">
              Ouvir Ditado →
            </Link>
          )}
          {challenge.type === "vocabulary" && (
            <button
              onClick={() => setIsSRSModalOpen(true)}
              className="text-amber-400 hover:text-amber-300 font-bold font-mono text-[11px] shrink-0 cursor-pointer"
            >
              Revisar Cards →
            </button>
          )}
        </div>
          </>
        )}
      </div>

      {/* Main Adaptive Mission Card */}
      <PersonalizedStudyPlan />

      {/* Weekly Goals Overview (P5) */}
      <WeeklyGoalsCard compact />

      {/* 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Spaced Repetition & Streak Engine */}
        <div className="lg:col-span-2 space-y-6">
          {/* Spaced Repetition Active Recall Panel */}
          <div className="card-halo-emerald rounded-3xl p-6 sm:p-7 bg-[#0d0d14] border border-emerald-500/30 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shadow-md shadow-emerald-500/15">
                  <Brain className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white tracking-tight">
                    Active Recall & Vocabulário Ativo
                  </h3>
                  <p className="text-xs text-zinc-400 font-normal">
                    {srsItems.length} palavras prioritárias para revisão hoje no motor SuperMemo-2
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsSRSModalOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-400/30 text-xs font-mono font-bold transition-all cursor-pointer"
              >
                <span>Praticar Flashcards</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Quick Word Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {srsItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-[#14141e] border border-white/5 hover:border-emerald-500/30 transition-all flex flex-col justify-between group"
                >
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-bold text-white group-hover:text-emerald-300 transition-colors">
                        {item.word}
                      </span>
                      <button
                        onClick={() => playPronunciation(item.word, 0.95, "en-US")}
                        className="p-1 rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white transition-colors"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-emerald-300 font-semibold mb-1">
                      {item.translationPt}
                    </p>
                    <p className="text-[11px] text-zinc-400 italic line-clamp-2">
                      &ldquo;{item.exampleSentence}&rdquo;
                    </p>
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-zinc-500 mt-2.5 pt-2 border-t border-white/5 font-mono">
                    <span>{item.partOfSpeech}</span>
                    <span className="text-emerald-400 font-bold">{item.cefrLevel}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 flex sm:hidden">
              <button
                onClick={() => setIsSRSModalOpen(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-400/30 text-xs font-bold"
              >
                <span>Praticar Flashcards 3D</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 7-Day Consistency & Streak Tracker */}
          <div className="p-6 sm:p-7 rounded-3xl bg-[#0d0d14] border border-white/10 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-400">
                  <Flame className="w-4 h-4 fill-amber-400" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-white">Ofensiva de Consistência</h4>
                  <p className="text-xs text-zinc-400 font-normal">
                    {streakDays} dias seguidos praticando em inglês
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono font-bold text-amber-400 bg-amber-500/10 border border-amber-400/20 px-2.5 py-1 rounded-full">
                {userXp} XP Total
              </span>
            </div>

            {/* 7 Day Visual Checkmark Grid */}
            <div className="grid grid-cols-7 gap-2 pt-2">
              {weekDays.map((item, idx) => (
                <div
                  key={idx}
                  className={`p-2.5 rounded-2xl border text-center transition-all ${
                    item.isToday
                      ? "bg-amber-500/20 border-amber-400 shadow-md shadow-amber-500/20"
                      : item.completed
                      ? "bg-[#14141e] border-amber-500/40"
                      : "bg-[#101018] border-white/5"
                  }`}
                >
                  <span className="text-[10px] font-mono text-zinc-400 block uppercase">
                    {item.day}
                  </span>
                  <span className="text-xs font-bold text-white block my-1">{item.date}</span>
                  <div className="flex justify-center">
                    {item.completed ? (
                      <div className="w-4 h-4 rounded-full bg-amber-400 flex items-center justify-center text-zinc-950">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    ) : (
                      <div className="w-4 h-4 rounded-full border border-white/10" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right 1 Column: English Radar & Quick Actions */}
        <div className="space-y-6">
          <EnglishRadar data={radarData} currentLevel={level} />
        </div>
      </div>

      {/* Spaced Repetition Modal */}
      <FlashcardModal
        onRate={handleRate}
        isOpen={isSRSModalOpen}
        onClose={() => setIsSRSModalOpen(false)}
        items={srsItems}
      />
    </div>
  );
}
