"use client";

import React, { useState, useEffect } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Tabs } from "@/components/ui/Tabs";
import {
  Cpu,
  User,
  Volume2,
  CheckCircle2,
  AlertCircle,
  Save,
  RefreshCw,
  Sparkles,
  ListFilter,
  Zap,
  ChevronDown,
  Check,
  Fingerprint,
  Shield,
  Database,
  Download,
  Upload,
  FileText,
  Printer,
} from "lucide-react";
import { AIProviderType } from "@/types/ai";
import { CEFRLevel, SkillRadarData } from "@/types/profile";
import { EMPTY_SKILL_RADAR, buildSkillRadar } from "@/lib/skill-radar";
import { createClient } from "@/lib/supabase/client";
import { saveVoicePreferences, loadVoicePreferences, playPronunciation } from "@/lib/audio";
import { FluencyReportModal } from "@/components/settings/FluencyReportModal";


const NVIDIA_RECOMMENDED_MODELS = [
  { id: "meta/llama-3.1-70b-instruct", label: "Llama 3.1 70B (Recomendado)", badge: "Conversação Natural" },
  { id: "mistralai/mistral-large-2-instruct", label: "Mistral Large 2", badge: "Vocabulário Rico" },
  { id: "meta/llama-3.1-8b-instruct", label: "Llama 3.1 8B", badge: "Ultra Rápido" },
  { id: "deepseek-ai/deepseek-r1", label: "DeepSeek R1", badge: "Raciocínio Profundo" },
  { id: "qwen/qwen2.5-72b-instruct", label: "Qwen 2.5 72B", badge: "Fluência Global" },
  { id: "google/gemma-2-27b-it", label: "Gemma 2 27B", badge: "Google" },
];

const GROQ_RECOMMENDED_MODELS = [
  { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B (Recomendado)", badge: "Ultra Rápido • 70B" },
  { id: "llama-3.1-70b-versatile", label: "Llama 3.1 70B", badge: "Alta Fidelidade" },
  { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant", badge: "Instantâneo • ~800 t/s" },
  { id: "mixtral-8x7b-32768", label: "Mixtral 8x7B", badge: "Contexto 32k" },
  { id: "gemma2-9b-it", label: "Gemma 2 9B", badge: "Google LPU" },
];

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window === "undefined") return "ai";
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get("tab");
    return tabParam && ["ai", "profile", "voice"].includes(tabParam) ? tabParam : "ai";
  });

  // AI Configuration State with lazy initializers
  const [provider, setProvider] = useState<AIProviderType>("openrouter");
  const [apiKey, setApiKey] = useState<string>("");
  const [model, setModel] = useState<string>("meta-llama/llama-3.3-70b-instruct");
  const [baseUrl, setBaseUrl] = useState<string>("");
  const [temperature, setTemperature] = useState<number>(0.7);
  const [maxTokens, setMaxTokens] = useState<number>(2048);

  const [testStatus, setTestStatus] = useState<"idle" | "testing" | "success" | "error">("idle");
  const [testFeedback, setTestFeedback] = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Dynamic Models State
  const [fetchedModels, setFetchedModels] = useState<{ id: string; name?: string; latencyMs?: number }[]>([]);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [isAutoDetecting, setIsAutoDetecting] = useState(false);
  const [modelsFeedback, setModelsFeedback] = useState<string | null>(null);
  const [isCustomModelInput, setIsCustomModelInput] = useState(false);

  // Profile States
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [cefrLevel, setCefrLevel] = useState<CEFRLevel>("B1+");
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(20);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileFeedback, setProfileFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Voice States
  const [sttProvider, setSttProvider] = useState("web-speech");
  const [sarahVoice, setSarahVoice] = useState<string | null>(null);
  const [marcusVoice, setMarcusVoice] = useState<string | null>(null);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [voiceSaveSuccess, setVoiceSaveSuccess] = useState(false);
  const [isReloadingVoices, setIsReloadingVoices] = useState(false);
  const [voiceReloadFeedback, setVoiceReloadFeedback] = useState(false);
  const [customTestVoice, setCustomTestVoice] = useState<string>("");
  const [customTestText, setCustomTestText] = useState("Hello! Welcome to English Lab. How is your pronunciation practice going today?");
  const [isPlayingCustomTest, setIsPlayingCustomTest] = useState(false);

  const [legacyAvailable, setLegacyAvailable] = useState(false);
  const [aiFeedback, setAiFeedback] = useState("");
  const [configured, setConfigured] = useState(false);
  // Data & Report States
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [dataFeedback, setDataFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [totalXp, setTotalXp] = useState(0);
  const [streakDays, setStreakDays] = useState(0);
  const [radarData, setRadarData] = useState<SkillRadarData>(EMPTY_SKILL_RADAR);

  useEffect(() => {
    async function loadUserProfileAndAIConfig() {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();

        if (user) {
          setEmail(user.email || "");
          setFullName(user.user_metadata?.full_name || "");
          if (user.user_metadata?.cefr_level) {
            setCefrLevel(user.user_metadata.cefr_level as CEFRLevel);
          }

          const { data: profile } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .single();

          if (profile) {
            if (profile.full_name) setFullName(profile.full_name);
            if (profile.email) setEmail(profile.email);
            if (profile.cefr_level) setCefrLevel(profile.cefr_level as CEFRLevel);
            if (profile.daily_goal_minutes) setDailyGoalMinutes(profile.daily_goal_minutes);
            if (profile.xp_points !== undefined && profile.xp_points !== null) setTotalXp(profile.xp_points);
            if (profile.streak_days !== undefined && profile.streak_days !== null) setStreakDays(profile.streak_days);
          }

          const { data: assessments, error: assessmentsError } = await supabase
            .from("practice_assessments")
            .select("overall_score,fluency_score,vocabulary_score,grammar_score,naturalness_score")
            .eq("user_id", user.id)
            .order("created_at", { ascending: false })
            .limit(5);

          if (!assessmentsError && assessments) {
            setRadarData(buildSkillRadar(assessments));
          }
        }
      } catch (err) {
        console.error("Error loading user profile & AI config in settings:", err);
      }
    }

    loadUserProfileAndAIConfig();
    fetch("/api/ai/credentials", { cache: "no-store" }).then(async (res) => {
      if (!res.ok) { setAiFeedback("Armazenamento seguro de IA indisponível. Verifique a configuração do servidor."); return; }
      const { config, legacyAvailable } = await res.json();
      setLegacyAvailable(!!legacyAvailable);
      if (config) {
        setConfigured(true); setProvider(config.provider); setModel(config.model);
        setBaseUrl(config.baseUrl || ""); setTemperature(config.temperature ?? 0.7); setMaxTokens(config.maxTokens ?? 2048);
      }
    }).catch(() => setAiFeedback("Não foi possível carregar a configuração segura de IA."));
  }, []);

  // Load available voices and saved preferences
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      queueMicrotask(() => setVoicesLoaded(true));
      return;
    }

    const updateVoices = () => {
      try {
        const voices = window.speechSynthesis.getVoices();
        if (voices && voices.length > 0) {
          setAvailableVoices(voices);
          setVoicesLoaded(true);
        }
      } catch (err) {
        console.warn("Could not read voices:", err);
      }
    };

    // Initial check
    updateVoices();

    // Event listener for browsers that load voices asynchronously (Chrome, Edge, Safari)
    window.speechSynthesis.addEventListener("voiceschanged", updateVoices);
    if ("onvoiceschanged" in window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = updateVoices;
    }

    // Polling fallbacks to capture voices loaded slightly after mount
    const timer1 = setTimeout(updateVoices, 200);
    const timer2 = setTimeout(updateVoices, 800);
    const timer3 = setTimeout(() => {
      updateVoices();
      setVoicesLoaded(true);
    }, 1500);

    // Load saved voice preferences
    try {
      const prefs = loadVoicePreferences();
      if (prefs) queueMicrotask(() => {
        setSarahVoice(prefs.sarahVoice ?? null);
        setMarcusVoice(prefs.marcusVoice ?? null);
      });
    } catch (e) {
      console.warn("Could not load voice preferences:", e);
    }

    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", updateVoices);
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, []);

  const handleSelectModel = (selectedModelId: string) => {
    setModel(selectedModelId);
    setTestStatus("idle");
    setTestFeedback("");
    setModelsFeedback(null);
    // Garante que o modelo selecionado exista na lista fetchedModels para que o <select> reflita a seleção
    setFetchedModels((prev) => {
      if (prev.length === 0) return prev;
      const exists = prev.some((m) => m.id === selectedModelId);
      if (!exists) {
        return [{ id: selectedModelId, name: selectedModelId }, ...prev];
      }
      return prev;
    });
  };

  const handleProviderChange = (newProvider: AIProviderType) => {
    setProvider(newProvider);
    setApiKey(""); setConfigured(false);
    setFetchedModels([]);
    setModelsFeedback(null);
    if (newProvider === "groq") {
      setModel("llama-3.3-70b-versatile");
      setBaseUrl("");
    } else if (newProvider === "nvidia") {
      setModel("meta/llama-3.1-70b-instruct");
      setBaseUrl("");
    } else if (newProvider === "openrouter") {
      setModel("meta-llama/llama-3.3-70b-instruct");
      setBaseUrl("");
    } else if (newProvider === "openai") {
      setModel("gpt-4o-mini");
      setBaseUrl("");
    } else if (newProvider === "gemini") {
      setModel("gemini-2.0-flash");
      setBaseUrl("");
    } else if (newProvider === "anthropic") {
      setModel("claude-3-5-sonnet-20241022");
      setBaseUrl("");
    } else if (newProvider === "ollama") {
      setModel("llama3.2");
      setBaseUrl("http://localhost:11434/v1");
    }
  };

  const handleAutoDetectOnlineModels = async () => {
    if (!apiKey && !configured && provider !== "ollama") {
      setModelsFeedback("Cole sua chave de API primeiro para testar os modelos.");
      return;
    }

    setIsAutoDetecting(true);
    setModelsFeedback(null);

    try {
      const res = await fetch("/api/ai/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          apiKey,
          model,
          baseUrl: ["custom", "ollama"].includes(provider) ? baseUrl : "",
          action: "auto-detect",
        }),
      });

      const data = await res.json();
      if (data.success && Array.isArray(data.onlineModels) && data.onlineModels.length > 0) {
        setFetchedModels(data.onlineModels);
        if (data.bestModel) {
          setModel(data.bestModel);
        }
        setModelsFeedback(`✓ Sucesso! ${data.onlineModels.length} modelo(s) de chat ativos encontrados e validados na sua conta! Selecionamos: ${data.bestModel}`);
      } else {
        setModelsFeedback(data.message || data.error || "Nenhum modelo respondeu com sucesso.");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao auto-detectar modelos.";
      setModelsFeedback(message);
    } finally {
      setIsAutoDetecting(false);
    }
  };

  const handleFetchAvailableModels = async () => {
    if (!apiKey && !configured && provider !== "ollama") {
      setModelsFeedback("Cole sua chave de API acima para listar os modelos disponíveis.");
      return;
    }

    setIsLoadingModels(true);
    setModelsFeedback(null);

    try {
      const res = await fetch("/api/ai/models", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          apiKey,
          model,
          baseUrl: ["custom", "ollama"].includes(provider) ? baseUrl : "",
        }),
      });

      const data = await res.json();
      if (data.success && Array.isArray(data.models) && data.models.length > 0) {
        setFetchedModels(data.models);
        setModelsFeedback(`✓ ${data.models.length} modelos de chat encontrados na sua conta do provedor.`);
      } else {
        setModelsFeedback(data.error || "Nenhum modelo retornado pelo provedor.");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao buscar modelos do provedor.";
      setModelsFeedback(message);
    } finally {
      setIsLoadingModels(false);
    }
  };

  const getApiKeyPlaceholder = () => {
    switch (provider) {
      case "groq":
        return "Cole sua chave Groq (gsk_...)";
      case "nvidia":
        return "Cole sua chave NVIDIA (nvapi-...)";
      case "openrouter":
        return "Cole sua chave OpenRouter (sk-or-v1-...)";
      case "openai":
        return "Cole sua chave OpenAI (sk-proj-...)";
      case "gemini":
        return "Cole sua chave Google Gemini (AIzaSy...)";
      case "anthropic":
        return "Cole sua chave Anthropic (sk-ant-...)";
      case "ollama":
        return "Opcional para servidor Ollama Local";
      default:
        return "Cole sua chave de API (sk-...)";
    }
  };

  const handleTestConnection = async () => {
    setTestStatus("testing");
    setTestFeedback("");

    try {
      const res = await fetch("/api/ai/test-connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          apiKey,
          model,
          baseUrl: ["custom", "ollama"].includes(provider) ? baseUrl : "",
        }),
      });

      const data = await res.json();
      if (data.success) {
        setTestStatus("success");
        setTestFeedback(data.message || "Conexão realizada com sucesso!");
      } else {
        setTestStatus("error");
        setTestFeedback(data.message || "Não foi possível conectar com o provedor.");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro de rede ao testar conexão.";
      setTestStatus("error");
      setTestFeedback(message);
    }
  };

  const handleSaveAIConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    const config = {
      provider,
      apiKey,
      model,
      baseUrl,
      temperature,
      maxTokens,
    };

    try {
      const res = await fetch("/api/ai/credentials", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...config, baseUrl: ["custom", "ollama"].includes(provider) ? baseUrl : "" }) });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Falha ao salvar.");
      setConfigured(true); setLegacyAvailable(false); setApiKey(""); setAiFeedback("Configuração salva com segurança.");
      setSaveSuccess(true); setTimeout(() => setSaveSuccess(false), 3500);
    } catch (err) { setAiFeedback(err instanceof Error ? err.message : "Falha ao salvar."); }
  };

  const migrateLegacy = async () => {
    try {
      const res = await fetch("/api/ai/credentials", { method: "POST" });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Falha na migração.");
      window.location.reload();
    } catch (err) { setAiFeedback(err instanceof Error ? err.message : "Falha na migração."); }
  };

  const deleteAICredentials = async () => {
    if (!window.confirm("Excluir a configuração e a chave de IA salvas nesta conta?")) return;
    try {
      const res = await fetch("/api/ai/credentials", { method: "DELETE" });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error || "Falha ao excluir.");
      setConfigured(false); setLegacyAvailable(false); setApiKey(""); setAiFeedback("Configuração de IA excluída.");
    } catch (err) { setAiFeedback(err instanceof Error ? err.message : "Falha ao excluir."); }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    setProfileFeedback(null);

    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();

      if (!user) {
        throw new Error("Usuário não autenticado.");
      }

      // 1. Update profiles table
      const { error: profileError } = await supabase
        .from("profiles")
        .upsert({
          id: user.id,
          email: email || user.email,
          full_name: fullName,
          cefr_level: cefrLevel,
          daily_goal_minutes: dailyGoalMinutes,
          updated_at: new Date().toISOString(),
        });

      if (profileError) {
        throw new Error("Não foi possível salvar o perfil. Tente novamente.");
      }

      // 2. Update auth metadata
      const { error: authError } = await supabase.auth.updateUser({
        data: {
          full_name: fullName,
          cefr_level: cefrLevel,
        },
      });

      if (authError) {
        throw authError;
      }

      setProfileFeedback({
        type: "success",
        message: "Perfil atualizado com sucesso! Suas alterações já estão ativas.",
      });
      setTimeout(() => setProfileFeedback(null), 4000);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Erro ao atualizar perfil.";
      setProfileFeedback({
        type: "error",
        message,
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSaveVoiceConfig = (e: React.FormEvent) => {
    e.preventDefault();

    // Save voice preferences for TTS
    saveVoicePreferences(sarahVoice, marcusVoice);

    // Save STT config (keeping existing structure for compatibility)
    localStorage.setItem(
      "english-lab-voice-config",
      JSON.stringify({ sttProvider, ttsVoice: "browser-native" }) // Keep ttsVoice for backward compatibility
    );

    setVoiceSaveSuccess(true);
    setTimeout(() => setVoiceSaveSuccess(false), 3000);
  };

  const handleReloadVoices = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    setIsReloadingVoices(true);
    window.speechSynthesis.cancel();

    try {
      const voices = window.speechSynthesis.getVoices();
      if (voices && voices.length > 0) {
        setAvailableVoices(voices);
        setVoicesLoaded(true);
      }
    } catch {}

    setTimeout(() => {
      try {
        const refreshed = window.speechSynthesis.getVoices();
        if (refreshed && refreshed.length > 0) {
          setAvailableVoices(refreshed);
        }
      } catch {}
      setIsReloadingVoices(false);
      setVoiceReloadFeedback(true);
      setTimeout(() => setVoiceReloadFeedback(false), 2500);
    }, 400);
  };

  const handlePlayCustomTest = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;

    if (isPlayingCustomTest) {
      window.speechSynthesis.cancel();
      setIsPlayingCustomTest(false);
      return;
    }

    window.speechSynthesis.cancel();
    setIsPlayingCustomTest(true);

    const textToSpeak = customTestText.trim() || "Hello! Testing this voice in English.";
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    utterance.rate = 0.95;

    if (customTestVoice) {
      const found = availableVoices.find((v) => v.name === customTestVoice);
      if (found) {
        utterance.voice = found;
        utterance.lang = found.lang;
      }
    }

    utterance.onend = () => setIsPlayingCustomTest(false);
    utterance.onerror = () => setIsPlayingCustomTest(false);

    window.speechSynthesis.speak(utterance);
  };

  const handleExportData = async () => {
    setIsExporting(true);
    setDataFeedback(null);
    try {
      const response = await fetch("/api/learning-backup", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Falha ao exportar.");
      const backupObj = {
        ...data,
        voicePreferences: { sarahVoice, marcusVoice },
      };

      const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backupObj, null, 2));
      const downloadAnchor = document.createElement("a");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute("download", `english-lab-backup-${new Date().toISOString().split("T")[0]}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();

      setDataFeedback({ type: "success", message: "Backup completo exportado com sucesso (.JSON)!" });
    } catch (err: unknown) {
      setDataFeedback({ type: "error", message: err instanceof Error ? err.message : "Erro ao exportar dados." });
    } finally {
      setIsExporting(false);
      setTimeout(() => setDataFeedback(null), 4000);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    setDataFeedback(null);

    try {
      if (file.size > 4000000) throw new Error("Backup muito grande.");
      const json = JSON.parse(await file.text());
      const response = await fetch("/api/learning-backup", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(json),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Falha ao restaurar.");
      if (json.voicePreferences && typeof json.voicePreferences === "object") {
        const sarah = typeof json.voicePreferences.sarahVoice === "string" ? json.voicePreferences.sarahVoice.slice(0, 200) : null;
        const marcus = typeof json.voicePreferences.marcusVoice === "string" ? json.voicePreferences.marcusVoice.slice(0, 200) : null;
        saveVoicePreferences(sarah, marcus);
        setSarahVoice(sarah); setMarcusVoice(marcus);
      }


      setDataFeedback({ type: "success", message: "Dados restaurados e sincronizados com sucesso!" });
    } catch (err: unknown) {
      setDataFeedback({ type: "error", message: err instanceof Error ? err.message : "Erro ao importar arquivo JSON." });
    } finally {
      setIsImporting(false);
      if (e.target) e.target.value = "";
      setTimeout(() => setDataFeedback(null), 4000);
    }
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <Badge variant="gold">Painel de Controle</Badge>
        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight mt-2">
          Configurações da Plataforma
        </h1>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Configure seus provedores de IA, parâmetros pedagógicos, dados e preferências de voz.
        </p>
      </div>

      <Tabs
        tabs={[
          { id: "ai", label: "Provedor de IA", icon: <Cpu className="w-4 h-4" /> },
          { id: "profile", label: "Perfil & Nível CEFR", icon: <User className="w-4 h-4" /> },
          { id: "voice", label: "Voz & Áudio", icon: <Volume2 className="w-4 h-4" /> },
          { id: "data", label: "Dados & Relatório CEFR", icon: <Database className="w-4 h-4" /> },
        ]}
        activeTab={activeTab}
        onChange={setActiveTab}
      />

      {/* TAB 1: AI ROUTER CONFIG */}
      {activeTab === "ai" && (
        <div className="p-6 sm:p-8 rounded-3xl bg-[#0d0d14] border border-white/10 shadow-2xl">
          <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/10">
            <div>
              <h2 className="text-lg font-bold text-white">Camada de IA Desacoplada (AI Router)</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 font-normal">
                Configure seu provedor. As chaves são criptografadas no servidor e não são exibidas após salvar.
              </p>
            </div>
          </div>

          {legacyAvailable && <button type="button" onClick={migrateLegacy} className="text-amber-400 text-sm">Migrar chave antiga para armazenamento seguro</button>}
          {aiFeedback && <p role="status" className="text-sm text-amber-300">{aiFeedback}</p>}
          <form onSubmit={handleSaveAIConfig} className="space-y-5">
            {/* Provider Selector */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-white/80 font-mono">
                Provedor de IA
              </label>
              <div className="relative">
                <select
                  value={provider}
                  onChange={(e) => handleProviderChange(e.target.value as AIProviderType)}
                  className="w-full appearance-none rounded-2xl bg-[#14141e] border border-white/15 px-4 py-3 pr-10 text-sm text-white focus:outline-none focus:border-amber-400 cursor-pointer shadow-inner"
                >
                  <option value="groq">⚡ Groq LPU (Ultra Rápido — Llama 3.3 70B, Llama 3.1 8B)</option>
                  <option value="openrouter">OpenRouter (Mais de 100 modelos — Multi-Provedores)</option>
                  <option value="nvidia">NVIDIA NIM (Llama 3.3 70B, Nemotron, Mistral)</option>
                  <option value="openai">OpenAI (GPT-4o, GPT-4o-mini)</option>
                  <option value="gemini">Google Gemini (Gemini 2.0 Flash)</option>
                  <option value="anthropic">Anthropic (Claude 3.5 Sonnet / Haiku)</option>
                  <option value="ollama">Ollama (Servidor Local no PC)</option>
                  <option value="custom">Provedor Customizado (Compatível com OpenAI)</option>
                </select>
                <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
              </div>
            </div>

            {/* API Key */}
            <Input
              label="Chave de API (API Key)"
              type="password"
              placeholder={getApiKeyPlaceholder()}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              helperText={configured ? "Chave salva no servidor. Deixe em branco para mantê-la no mesmo provedor." : "A chave será armazenada criptografada no servidor."}
            />

            {/* Model Selection & Dynamic Fetcher */}
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-white/80 font-mono">
                  Modelo de IA ({provider.toUpperCase()})
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {(provider === "nvidia" || provider === "groq") && (
                    <button
                      type="button"
                      onClick={handleAutoDetectOnlineModels}
                      disabled={isAutoDetecting || isLoadingModels}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-mono font-bold transition-all disabled:opacity-50 cursor-pointer shadow-md shadow-amber-500/20"
                    >
                      <Zap className={`w-3.5 h-3.5 ${isAutoDetecting ? "animate-bounce text-zinc-950" : ""}`} />
                      <span>{isAutoDetecting ? "Testando Modelos..." : "⚡ Auto-Detectar Ativo"}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleFetchAvailableModels}
                    disabled={isLoadingModels || isAutoDetecting}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300 text-xs font-mono font-bold transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingModels ? "animate-spin text-amber-400" : ""}`} />
                    <span>{isLoadingModels ? "Consultando..." : "Listar Todos"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsCustomModelInput(!isCustomModelInput)}
                    className="text-[11px] text-zinc-400 hover:text-white underline font-mono"
                  >
                    {isCustomModelInput ? "Usar Lista" : "Digitar Manual"}
                  </button>
                </div>
              </div>

              {modelsFeedback && (
                <div className={`p-3 rounded-2xl text-xs font-mono flex items-center gap-2.5 ${
                  modelsFeedback.startsWith("✓") 
                    ? "bg-emerald-500/15 border border-emerald-400/30 text-emerald-300"
                    : "bg-amber-500/15 border border-amber-400/30 text-amber-300"
                }`}>
                  <ListFilter className="w-4 h-4 shrink-0" />
                  <span>{modelsFeedback}</span>
                </div>
              )}

              {/* Dynamic Select if fetched from API */}
              {fetchedModels.length > 0 && !isCustomModelInput ? (
                <div className="space-y-1.5">
                  <div className="relative">
                    <select
                      value={model}
                      onChange={(e) => handleSelectModel(e.target.value)}
                      className="w-full appearance-none rounded-2xl bg-[#14141e] border border-amber-500/40 px-4 py-3 pr-10 text-sm text-white focus:outline-none focus:border-amber-400 font-mono shadow-lg shadow-amber-500/5 cursor-pointer"
                    >
                      {fetchedModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id} {m.latencyMs ? `(${m.latencyMs}ms - Online)` : ""}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-amber-400 pointer-events-none" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono px-1">
                    <span className="text-emerald-400">
                      ✓ {fetchedModels.length} modelos sincronizados da sua conta.
                    </span>
                    <span className="text-zinc-400">
                      Ativo: <strong className="text-amber-300">{model}</strong>
                    </span>
                  </div>
                </div>
              ) : (
                <Input
                  type="text"
                  placeholder="Ex: llama-3.3-70b-versatile ou meta/llama-3.1-70b-instruct"
                  value={model}
                  onChange={(e) => handleSelectModel(e.target.value)}
                  helperText="Use o botão '⚡ Auto-Detectar Ativo', escolha na lista ou selecione um preset abaixo."
                />
              )}

              {/* Recommended Presets for Groq */}
              {provider === "groq" && (
                <div className="pt-2 space-y-2">
                  <span className="text-[11px] font-mono font-bold uppercase text-zinc-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Modelos Groq LPU Ultrarrápidos (Clique para Selecionar):
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {GROQ_RECOMMENDED_MODELS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectModel(item.id)}
                        className={`p-3 rounded-2xl border text-xs font-mono transition-all flex flex-col justify-between gap-1 text-left cursor-pointer ${
                          model === item.id
                            ? "bg-amber-500/20 border-amber-400 text-white shadow-md shadow-amber-500/20 font-bold ring-1 ring-amber-400/50"
                            : "bg-[#14141e] border-white/10 text-zinc-300 hover:border-white/30 hover:bg-[#181824]"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-bold truncate">{item.label}</span>
                          {model === item.id ? (
                            <span className="text-[10px] text-amber-400 flex items-center gap-1 font-bold">
                              <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              Ativo
                            </span>
                          ) : null}
                        </div>
                        <span className="text-[10px] text-zinc-400">
                          {item.badge}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Recommended Presets for NVIDIA */}
              {provider === "nvidia" && (
                <div className="pt-2 space-y-2">
                  <span className="text-[11px] font-mono font-bold uppercase text-zinc-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Modelos NVIDIA Recomendados (Clique para Selecionar):
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {NVIDIA_RECOMMENDED_MODELS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectModel(item.id)}
                        className={`p-3 rounded-2xl border text-xs font-mono transition-all flex flex-col justify-between gap-1 text-left cursor-pointer ${
                          model === item.id
                            ? "bg-amber-500/20 border-amber-400 text-white shadow-md shadow-amber-500/20 font-bold ring-1 ring-amber-400/50"
                            : "bg-[#14141e] border-white/10 text-zinc-300 hover:border-white/30 hover:bg-[#181824]"
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="font-bold truncate">{item.label}</span>
                          {model === item.id ? (
                            <span className="text-[10px] text-amber-400 flex items-center gap-1 font-bold">
                              <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              Ativo
                            </span>
                          ) : null}
                        </div>
                        <span className="text-[10px] text-zinc-400">
                          {item.badge}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Base URL */}
            {["custom", "ollama"].includes(provider) && <Input
              label="URL Base (Base URL — Opcional)"
              type="text"
              placeholder={provider === "ollama" ? "http://localhost:11434/v1" : "https://api..."}
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
            />}

            {/* Sliders: Temperature and Max Tokens */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-zinc-300">Temperatura (Criatividade)</span>
                  <span className="text-amber-400 font-mono">{temperature}</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="1.5"
                  step="0.1"
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs font-semibold">
                  <span className="text-zinc-300">Tokens Máximos</span>
                  <span className="text-amber-400 font-mono">{maxTokens}</span>
                </div>
                <input
                  type="range"
                  min="512"
                  max="4096"
                  step="256"
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(parseInt(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>
            </div>

            {/* Connection Test Status Feedback */}
            {testStatus === "success" && (
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 flex items-center gap-2.5 shadow-lg">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
                <span>{testFeedback}</span>
              </div>
            )}

            {testStatus === "error" && (
              <div className="p-4 rounded-2xl bg-red-500/15 border border-red-500/40 text-xs text-red-300 flex items-center gap-2.5 shadow-lg">
                <AlertCircle className="w-5 h-5 shrink-0 text-red-400" />
                <span>{testFeedback}</span>
              </div>
            )}

            {saveSuccess && (
              <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-xs text-amber-300 flex items-center gap-2.5 shadow-lg">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-amber-400" />
                <span>Configurações de IA salvas com sucesso!</span>
              </div>
            )}

            {/* Buttons */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-4 border-t border-white/10">
              <Button
                type="button"
                variant="outline"
                onClick={handleTestConnection}
                isLoading={testStatus === "testing"}
                className="w-full sm:w-auto"
              >
                <span>Testar Conexão</span>
              </Button>

              <Button type="submit" variant="gold" className="w-full sm:w-auto">
                <Save className="w-4 h-4 mr-1.5" />
                <span>Salvar Configurações de IA</span>
              </Button>
              {configured && <Button type="button" variant="outline" onClick={deleteAICredentials}>Excluir chave salva</Button>}
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: PROFILE AND CEFR GOALS */}
      {activeTab === "profile" && (
        <div className="p-6 sm:p-8 rounded-3xl bg-[#0d0d14] border border-white/10 shadow-2xl space-y-6">
          <div>
            <h2 className="text-lg font-bold text-white">Perfil e Metas de Estudo</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Personalize seu nome, nível CEFR atual e meta diária de estudo.
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Nome do Aluno"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Seu nome"
                required
              />
              <Input
                label="E-mail"
                value={email}
                disabled
                placeholder="seu@email.com"
                helperText="O e-mail é vinculado à sua conta Supabase."
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-white/80 font-mono">
                Nível Atual no CEFR
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-7 gap-2">
                {(["A1", "A2", "B1", "B1+", "B2", "C1", "C2"] as CEFRLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setCefrLevel(lvl)}
                    className={`py-2.5 px-3 rounded-2xl border text-xs font-bold transition-all cursor-pointer ${
                      cefrLevel === lvl
                        ? "bg-amber-500 border-amber-400 text-zinc-950 shadow-md shadow-amber-500/20"
                        : "bg-[#14141e] border-white/10 text-zinc-400 hover:text-white hover:border-white/20"
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-zinc-300">Meta Diária de Prática</span>
                <span className="text-amber-400 font-mono font-bold">{dailyGoalMinutes} minutos / dia</span>
              </div>
              <input
                type="range"
                min="10"
                max="60"
                step="5"
                value={dailyGoalMinutes}
                onChange={(e) => setDailyGoalMinutes(parseInt(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer"
              />
            </div>

            {profileFeedback && (
              <div
                className={`p-4 rounded-2xl border text-xs flex items-center gap-2.5 shadow-lg ${
                  profileFeedback.type === "success"
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                    : "bg-red-500/15 border-red-500/40 text-red-300"
                }`}
              >
                {profileFeedback.type === "success" ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-5 h-5 shrink-0 text-red-400" />
                )}
                <span>{profileFeedback.message}</span>
              </div>
            )}

            <Button type="submit" variant="gold" isLoading={isSavingProfile}>
              <Save className="w-4 h-4 mr-1.5" />
              <span>Salvar Alterações do Perfil</span>
            </Button>
          </form>

          <p className="text-xs text-zinc-400">Login biométrico temporariamente indisponível. Use senha ou Google.</p>
        </div>
      )}

      {/* TAB 3: VOICE CONFIG */}
      {activeTab === "voice" && (
        <div className="p-6 sm:p-8 rounded-3xl bg-[#0d0d14] border border-white/10 shadow-2xl space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-white">Configurações de Fala & Áudio</h2>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                Defina o reconhecimento de voz (STT) e os sintetizadores de voz para os tutores de conversação.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReloadVoices}
                disabled={isReloadingVoices}
                className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs text-amber-300 hover:text-amber-200 flex items-center gap-1.5 cursor-pointer font-mono transition-all active:scale-95 disabled:opacity-50"
                title="Detectar novamente todas as vozes instaladas no computador"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isReloadingVoices ? "animate-spin text-amber-400" : ""}`} />
                <span>{isReloadingVoices ? "Detectando..." : voiceReloadFeedback ? "✓ Vozes Atualizadas!" : "Recarregar Vozes"}</span>
              </button>
              {voicesLoaded && (
                <div className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs font-mono">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>{availableVoices.length} vozes</span>
                </div>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveVoiceConfig} className="space-y-6">
            <div className="space-y-4">
              {/* STT Config */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-white/80 font-mono">
                  Reconhecimento de Fala (Speech-to-Text)
                </label>
                <div className="relative">
                  <select
                    value={sttProvider}
                    onChange={(e) => setSttProvider(e.target.value)}
                    className="w-full appearance-none rounded-2xl bg-[#14141e] border border-white/15 px-4 py-3 pr-10 text-sm text-white focus:outline-none focus:border-amber-400 cursor-pointer shadow-inner"
                  >
                    <option value="web-speech">Web Speech API (Nativa do Navegador — Gratuita & Instantânea)</option>
                    <option value="whisper">OpenAI Whisper API</option>
                    <option value="groq">Groq Whisper (Ultra Baixa Latência)</option>
                  </select>
                  <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 pointer-events-none" />
                </div>
              </div>

              {/* Tutor Voices Cards */}
              <div className="space-y-3 pt-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-white/80 font-mono">
                  Voz dos Tutores de Conversação
                </label>

                {voicesLoaded ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Sarah Voice Card */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-[#14141e] border border-white/10 space-y-3 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center font-black text-zinc-950 text-xs shadow-sm">
                              GB
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-white leading-tight">Sarah (Tutora UK)</h3>
                              <p className="text-[10px] text-zinc-400">Inglês Britânico (Voz Feminina)</p>
                            </div>
                          </div>
                          {sarahVoice && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              Personalizada
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] text-zinc-300 font-mono">
                            Voz Selecionada
                          </label>
                          <div className="relative">
                            <select
                              value={sarahVoice ?? ""}
                              onChange={(e) => setSarahVoice(e.target.value || null)}
                              className="w-full appearance-none rounded-xl bg-[#0d0d14] border border-white/15 px-3 py-2.5 pr-8 text-xs text-white focus:outline-none focus:border-amber-400 cursor-pointer shadow-inner"
                            >
                              <option value="">✨ Automática (Feminina Britânica Recomendada)</option>
                              
                              {/* UK Voices */}
                              {availableVoices.filter(v => v.lang.toLowerCase().replace("_", "-").startsWith("en-gb") || v.name.toLowerCase().includes("uk") || v.name.toLowerCase().includes("british")).length > 0 && (
                                <optgroup label="🇬🇧 Vozes Britânicas (Recomendadas)">
                                  {availableVoices
                                    .filter(v => v.lang.toLowerCase().replace("_", "-").startsWith("en-gb") || v.name.toLowerCase().includes("uk") || v.name.toLowerCase().includes("british"))
                                    .map(voice => (
                                      <option key={`sarah-uk-${voice.name}`} value={voice.name}>
                                        {voice.name} ({voice.lang})
                                      </option>
                                    ))}
                                </optgroup>
                              )}

                              {/* All other English Voices */}
                              <optgroup label="🌐 Outras Vozes em Inglês">
                                {availableVoices
                                  .filter(v => v.lang.toLowerCase().startsWith("en") && !(v.lang.toLowerCase().replace("_", "-").startsWith("en-gb") || v.name.toLowerCase().includes("uk") || v.name.toLowerCase().includes("british")))
                                  .map(voice => (
                                    <option key={`sarah-en-${voice.name}`} value={voice.name}>
                                      {voice.name} ({voice.lang})
                                    </option>
                                  ))}
                              </optgroup>

                              {/* All Other System Voices */}
                              {availableVoices.filter(v => !v.lang.toLowerCase().startsWith("en")).length > 0 && (
                                <optgroup label="💻 Todas as Vozes do Sistema">
                                  {availableVoices
                                    .filter(v => !v.lang.toLowerCase().startsWith("en"))
                                    .map(voice => (
                                      <option key={`sarah-all-${voice.name}`} value={voice.name}>
                                        {voice.name} ({voice.lang})
                                      </option>
                                    ))}
                                </optgroup>
                              )}
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" />
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          playPronunciation("Hello! I am Sarah, your British English tutor. It is great to practice with you.", 0.95, "en-GB", "sarah");
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-black/50 hover:bg-amber-500/15 border border-white/10 hover:border-amber-400/40 text-amber-300 text-xs font-bold font-mono transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 shadow-sm"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                        <span>▶️ Ouvir Amostra da Sarah</span>
                      </button>
                    </div>

                    {/* Marcus Voice Card */}
                    <div className="p-4 sm:p-5 rounded-2xl bg-[#14141e] border border-white/10 space-y-3 flex flex-col justify-between">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center font-black text-zinc-950 text-xs shadow-sm">
                              US
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-white leading-tight">Marcus (Tutor US)</h3>
                              <p className="text-[10px] text-zinc-400">Inglês Americano (Voz Masculina)</p>
                            </div>
                          </div>
                          {marcusVoice && (
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              Personalizada
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <label className="block text-[11px] text-zinc-300 font-mono">
                            Voz Selecionada
                          </label>
                          <div className="relative">
                            <select
                              value={marcusVoice || ""}
                              onChange={(e) => setMarcusVoice(e.target.value || null)}
                              className="w-full appearance-none rounded-xl bg-[#0d0d14] border border-white/15 px-3 py-2.5 pr-8 text-xs text-white focus:outline-none focus:border-amber-400 cursor-pointer shadow-inner"
                            >
                              <option value="">✨ Automática (Masculina Recomendada)</option>
                              
                              {/* US Voices */}
                              {availableVoices.filter(v => v.lang.toLowerCase().replace("_", "-").startsWith("en-us") || v.name.toLowerCase().includes("us") || v.name.toLowerCase().includes("american")).length > 0 && (
                                <optgroup label="🇺🇸 Vozes Americanas (Recomendadas)">
                                  {availableVoices
                                    .filter(v => v.lang.toLowerCase().replace("_", "-").startsWith("en-us") || v.name.toLowerCase().includes("us") || v.name.toLowerCase().includes("american"))
                                    .map(voice => (
                                      <option key={`marcus-us-${voice.name}`} value={voice.name}>
                                        {voice.name} ({voice.lang})
                                      </option>
                                    ))}
                                </optgroup>
                              )}

                              {/* All other English Voices */}
                              <optgroup label="🌐 Outras Vozes em Inglês">
                                {availableVoices
                                  .filter(v => v.lang.toLowerCase().startsWith("en") && !(v.lang.toLowerCase().replace("_", "-").startsWith("en-us") || v.name.toLowerCase().includes("us") || v.name.toLowerCase().includes("american")))
                                  .map(voice => (
                                    <option key={`marcus-en-${voice.name}`} value={voice.name}>
                                      {voice.name} ({voice.lang})
                                    </option>
                                  ))}
                              </optgroup>

                              {/* All Other System Voices */}
                              {availableVoices.filter(v => !v.lang.toLowerCase().startsWith("en")).length > 0 && (
                                <optgroup label="💻 Todas as Vozes do Sistema">
                                  {availableVoices
                                    .filter(v => !v.lang.toLowerCase().startsWith("en"))
                                    .map(voice => (
                                      <option key={`marcus-all-${voice.name}`} value={voice.name}>
                                        {voice.name} ({voice.lang})
                                      </option>
                                    ))}
                                </optgroup>
                              )}
                            </select>
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" />
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          playPronunciation("Hey, what's up? I'm Marcus, your American English coach. Let's practice together!", 0.95, "en-US", "marcus");
                        }}
                        className="w-full py-2 px-3 rounded-xl bg-black/50 hover:bg-amber-500/15 border border-white/10 hover:border-amber-400/40 text-amber-300 text-xs font-bold font-mono transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95 shadow-sm"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                        <span>▶️ Ouvir Amostra do Marcus</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-center text-zinc-400 py-6 border border-dashed border-white/10 rounded-2xl">
                    Carregando sintetizadores de voz disponíveis no seu navegador...
                  </div>
                )}

                {/* Direct & Simple Universal Voice Tester */}
                {voicesLoaded && availableVoices.length > 0 && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-[#14141e] border border-amber-500/20 space-y-4 shadow-lg">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Volume2 className="w-4 h-4 text-amber-400" />
                        <h3 className="text-sm font-bold text-white">Testador Rápido de Qualquer Voz</h3>
                      </div>
                      <span className="text-[11px] font-mono text-zinc-400">
                        Escolha uma voz para ouvir qualquer frase imediatamente
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Voice Select */}
                      <div className="space-y-1">
                        <label className="block text-[11px] text-zinc-300 font-mono">
                          Escolher Voz para Testar
                        </label>
                        <div className="relative">
                          <select
                            value={customTestVoice}
                            onChange={(e) => setCustomTestVoice(e.target.value)}
                            className="w-full appearance-none rounded-xl bg-[#0d0d14] border border-white/15 px-3 py-2.5 pr-8 text-xs text-white focus:outline-none focus:border-amber-400 cursor-pointer shadow-inner"
                          >
                            <option value="">-- Selecione uma voz da lista --</option>
                            {availableVoices.map((v) => (
                              <option key={`tester-${v.name}`} value={v.name}>
                                {v.name} ({v.lang})
                              </option>
                            ))}
                          </select>
                          <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400 pointer-events-none" />
                        </div>
                      </div>

                      {/* Quick Assign Buttons */}
                      <div className="space-y-1">
                        <label className="block text-[11px] text-zinc-300 font-mono">
                          Atribuir Voz Selecionada ao Tutor
                        </label>
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            disabled={!customTestVoice}
                            onClick={() => {
                              if (customTestVoice) setSarahVoice(customTestVoice);
                            }}
                            className="flex-1 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 hover:border-amber-400/40 text-xs font-mono font-bold text-white transition-all cursor-pointer disabled:opacity-30 active:scale-95"
                          >
                            🇬🇧 Definir p/ Sarah
                          </button>
                          <button
                            type="button"
                            disabled={!customTestVoice}
                            onClick={() => {
                              if (customTestVoice) setMarcusVoice(customTestVoice);
                            }}
                            className="flex-1 py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 hover:border-amber-400/40 text-xs font-mono font-bold text-white transition-all cursor-pointer disabled:opacity-30 active:scale-95"
                          >
                            🇺🇸 Definir p/ Marcus
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Test Phrase Input & Speak Button */}
                    <div className="space-y-1.5">
                      <label className="block text-[11px] text-zinc-300 font-mono">
                        Texto para Falar
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={customTestText}
                          onChange={(e) => setCustomTestText(e.target.value)}
                          placeholder="Digite qualquer texto em inglês para testar..."
                          className="flex-1 rounded-xl bg-[#0d0d14] border border-white/15 px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-amber-400 shadow-inner"
                        />
                        <button
                          type="button"
                          onClick={handlePlayCustomTest}
                          className={`px-4 py-2 rounded-xl text-xs font-bold font-mono transition-all cursor-pointer shrink-0 flex items-center justify-center gap-1.5 active:scale-95 shadow-md ${
                            isPlayingCustomTest
                              ? "bg-amber-500 text-zinc-950 shadow-amber-500/30 animate-pulse"
                              : "bg-gradient-to-r from-amber-400 to-yellow-400 text-zinc-950 shadow-amber-500/20 hover:brightness-110"
                          }`}
                        >
                          <Volume2 className="w-4 h-4" />
                          <span>{isPlayingCustomTest ? "⏹️ Parar Áudio" : "▶️ Falar Texto"}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Helpful info box */}
                <div className="p-4 rounded-2xl bg-amber-500/5 border border-amber-500/20 text-xs space-y-1.5 text-zinc-300">
                  <div className="font-bold text-amber-300 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Dica sobre Vozes Naturais no Windows / Edge / Chrome</span>
                  </div>
                  <p className="leading-relaxed text-zinc-400 text-[11px]">
                    No <strong>Microsoft Edge</strong>, as vozes ultra-naturais da nuvem (como <em>Jenny Natural</em> e <em>Guy Natural</em>) funcionam automaticamente. No <strong>Windows</strong>, você também pode baixar pacotes de voz adicionais em <em>Configurações do Windows &gt; Hora e Idioma &gt; Fala</em>.
                  </p>
                </div>
              </div>
            </div>

            {voiceSaveSuccess && (
              <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300 flex items-center gap-2.5 shadow-lg animate-in fade-in">
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
                <span>Preferências de áudio e vozes salvas com sucesso!</span>
              </div>
            )}

            <Button type="submit" variant="gold">
              <Save className="w-4 h-4 mr-1.5" />
              <span>Salvar Preferências de Áudio</span>
            </Button>
          </form>
        </div>
      )}

      {/* TAB 4: DATA, BACKUP & CEFR REPORT */}
      {activeTab === "data" && (
        <div className="p-6 sm:p-8 rounded-3xl bg-[#0d0d14] border border-white/10 shadow-2xl space-y-6">
          <div>
            <h2 className="text-lg font-bold text-white">Portabilidade de Dados & Certificado CEFR</h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 font-normal">
              Exporte seus dados para backup, restaure seu histórico em outros aparelhos ou emita seu relatório oficial de fluência.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Export Card */}
            <div className="p-5 rounded-2xl bg-[#14141e] border border-white/10 flex flex-col justify-between space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-amber-400">
                  <Download className="w-5 h-5" />
                  <h3 className="text-sm font-bold text-white">Exportar Backup Completo</h3>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed font-normal">
                  Baixe um arquivo estruturado <strong>.JSON</strong> contendo todo seu vocabulário ativo, progresso de lições, pontuação de XP e configurações de IA.
                </p>
              </div>

              <Button
                type="button"
                variant="gold"
                onClick={handleExportData}
                isLoading={isExporting}
                className="w-full text-xs font-bold justify-center shadow-md shadow-amber-500/20"
              >
                <Download className="w-4 h-4 mr-1.5" />
                <span>Exportar Dados (.JSON)</span>
              </Button>
            </div>

            {/* Import Card */}
            <div className="p-5 rounded-2xl bg-[#14141e] border border-white/10 flex flex-col justify-between space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-cyan-400">
                  <Upload className="w-5 h-5" />
                  <h3 className="text-sm font-bold text-white">Importar / Restaurar Backup</h3>
                </div>
                <p className="text-xs text-zinc-400 leading-relaxed font-normal">
                  Carregue um arquivo <strong>.JSON</strong> exportado anteriormente para sincronizar seu vocabulário e preferências neste dispositivo.
                </p>
              </div>

              <label className="w-full cursor-pointer">
                <div className="px-4 py-2.5 rounded-2xl bg-[#181824] hover:bg-white/10 border border-white/15 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-all text-center">
                  <Upload className="w-4 h-4 text-cyan-400" />
                  <span>{isImporting ? "Restaurando..." : "Selecionar Arquivo .JSON"}</span>
                </div>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={handleImportFile}
                  disabled={isImporting}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* CEFR Fluency Certificate Card */}
          <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Certificado & Relatório de Fluência CEFR</h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold">
                  {cefrLevel}
                </span>
              </div>
              <p className="text-xs text-zinc-300 font-normal leading-relaxed">
                Gere um documento de diagnóstico oficial com radar das 6 competências, nível atestado e pontuação total para impressão ou salvamento em PDF.
              </p>
            </div>

            <Button
              type="button"
              variant="gold"
              onClick={() => setIsReportModalOpen(true)}
              className="text-xs font-bold shrink-0 shadow-lg shadow-amber-500/25"
            >
              <Printer className="w-4 h-4 mr-1.5" />
              <span>Emitir Relatório CEFR</span>
            </Button>
          </div>

          {dataFeedback && (
            <div
              className={`p-4 rounded-2xl border text-xs flex items-center gap-2.5 shadow-lg ${
                dataFeedback.type === "success"
                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                  : "bg-red-500/15 border-red-500/40 text-red-300"
              }`}
            >
              {dataFeedback.type === "success" ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400" />
              ) : (
                <AlertCircle className="w-5 h-5 shrink-0 text-red-400" />
              )}
              <span>{dataFeedback.message}</span>
            </div>
          )}
        </div>
      )}

      {/* Official CEFR Diagnostic Certificate Modal */}
      <FluencyReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        userName={fullName}
        userEmail={email}
        cefrLevel={cefrLevel}
        totalXp={totalXp}
        streakDays={streakDays}
        radarData={radarData}
      />
    </div>
  );
}
