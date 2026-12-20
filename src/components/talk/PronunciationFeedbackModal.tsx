"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Volume2 } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { playPronunciation, startSpeechRecognition } from "@/lib/audio";

interface Props {
  isOpen: boolean;
  onClose: () => void;
  targetSentence?: string;
  spokenSentence?: string;
}

const words = (text: string) => text.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || [];

export function PronunciationFeedbackModal({ isOpen, onClose, targetSentence = "", spokenSentence = "" }: Props) {
  const [transcript, setTranscript] = useState(spokenSentence);
  const [recording, setRecording] = useState(false);
  const [notice, setNotice] = useState("");
  const recognition = useRef<ReturnType<typeof startSpeechRecognition>>(null);
  useEffect(() => () => {
    recognition.current?.dispose();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);

  function toggleRecording() {
    if (recording) {
      recognition.current?.stop();
      setRecording(false);
      return;
    }
    setNotice("");
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setRecording(true);
    recognition.current = startSpeechRecognition("en-US", {
      onResult: setTranscript,
      onError: () => { setRecording(false); setNotice("Microfone indisponível. Confira a permissão do navegador ou digite a transcrição."); },
      onEnd: () => setRecording(false),
    });
    if (!recognition.current) setRecording(false);
  }

  const spokenWords = new Set(words(transcript));
  const missing = [...new Set(words(targetSentence).filter((word) => !spokenWords.has(word)))];
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Prática de pronúncia" description="Compare a transcrição com a frase de referência. A comparação não mede sons, ritmo ou sotaque." maxWidth="lg">
      <div className="space-y-4 text-sm">
        <div className="rounded-2xl border border-white/15 p-4 space-y-2">
          <p className="text-xs text-zinc-400">Frase de referência</p>
          <p>{targetSentence}</p>
          <Button variant="outline" onClick={() => playPronunciation(targetSentence)}><Volume2 className="w-4 h-4 mr-2" /> Ouvir referência</Button>
        </div>
        <Button variant="gold" onClick={toggleRecording}>
          {recording ? <MicOff className="w-4 h-4 mr-2" /> : <Mic className="w-4 h-4 mr-2" />}
          {recording ? "Parar microfone" : "Falar a frase"}
        </Button>
        {notice && <p role="status" className="text-amber-300">{notice}</p>}
        <label className="block space-y-2">
          <span>Transcrição da sua fala</span>
          <textarea value={transcript} onChange={(event) => setTranscript(event.target.value)} className="w-full rounded-xl bg-black/30 border border-white/20 p-3" rows={3} />
        </label>
        {transcript.trim() && <p role="status" className="text-zinc-300">{missing.length ? `Palavras da referência ausentes na transcrição: ${missing.join(", ")}.` : "Todas as palavras da referência aparecem na transcrição."}</p>}
      </div>
    </Modal>
  );
}
