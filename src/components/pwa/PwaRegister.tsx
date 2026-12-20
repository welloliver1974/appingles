"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function PwaRegister() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [legacyConfig, setLegacyConfig] = useState<Record<string, unknown> | null>(null);
  const [migrationMessage, setMigrationMessage] = useState("");

  useEffect(() => {
    const legacy = localStorage.getItem("english-lab-ai-config");
    if (legacy) {
      try {
        const config = JSON.parse(legacy);
        if (config?.apiKey) queueMicrotask(() => setLegacyConfig(config));
      } catch {}
      localStorage.removeItem("english-lab-ai-config");
    }
    for (const key of ["english-lab-biometric-registered", "english-lab-biometric-email", "english-lab-biometric-tokens"]) localStorage.removeItem(key);
    // 1. Registra o Service Worker
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      const register = () => {
        navigator.serviceWorker
          .register("/sw.js")
          .then((reg) => {
            console.log("✓ Service Worker do English Lab registrado:", reg.scope);
          })
          .catch((err) => {
            console.warn("Falha ao registrar Service Worker:", err);
          });
      };
      if (document.readyState === "complete") register();
      else window.addEventListener("load", register, { once: true });
      window.addEventListener("pagehide", () => window.removeEventListener("load", register), { once: true });
    }

    // 2. Captura o evento de instalação do PWA
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      // Exibe o banner apenas se não foi dispensado recentemente
      const dismissed = localStorage.getItem("pwa_install_dismissed");
      if (!dismissed) {
        setShowInstallBanner(true);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    setShowInstallBanner(false);
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      console.log("✓ Usuário instalou o English Lab como App PWA");
    }
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setShowInstallBanner(false);
    localStorage.setItem("pwa_install_dismissed", "true");
  };

  const migrateLocalKey = async () => {
    if (!legacyConfig) return;
    try {
      const res = await fetch("/api/ai/credentials", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...legacyConfig, baseUrl: ["custom", "ollama"].includes(String(legacyConfig.provider)) ? legacyConfig.baseUrl : "" }),
      });
      if (!res.ok) throw new Error();
      setLegacyConfig(null); setMigrationMessage("");
    } catch { setMigrationMessage("Não foi possível migrar. Entre na conta correta e configure a chave novamente se necessário."); }
  };
  if (legacyConfig) return <div role="alert" className="fixed bottom-4 left-4 right-4 z-50 rounded-xl bg-amber-950 p-4 text-sm text-amber-100">
    Uma chave antiga foi retirada do armazenamento local. Se ela pertence à conta atual, você pode salvá-la no servidor.
    <button className="ml-2 underline" onClick={migrateLocalKey}>Salvar na conta atual</button>
    <button className="ml-2 underline" onClick={() => setLegacyConfig(null)}>Descartar</button>
    {migrationMessage && <p>{migrationMessage}</p>}
  </div>;
  if (!showInstallBanner) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-sm z-50 animate-in slide-in-from-bottom-5">
      <div className="p-4 rounded-2xl bg-[#0e0e17] border border-amber-500/40 shadow-2xl backdrop-blur-xl flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-400 flex items-center justify-center text-zinc-950 font-black shrink-0 shadow-md shadow-amber-500/20">
            EL
          </div>
          <div>
            <h4 className="text-xs font-bold text-white leading-tight">Instalar English Lab</h4>
            <p className="text-[11px] text-zinc-400">Adicione à tela inicial para acesso instantâneo e offline.</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handleInstallClick}
            className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-mono font-bold transition-all shadow-md shadow-amber-500/20 flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Instalar</span>
          </button>
          <button
            onClick={handleDismiss}
            className="p-1.5 rounded-xl text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
            title="Dispensar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
