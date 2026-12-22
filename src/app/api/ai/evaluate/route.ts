import { NextResponse } from "next/server";
import { aiError, loadAIConfig, prepareAIRequest, RequestError, validateMessages } from "@/lib/ai/server-security";
import { parseEvaluationReport } from "@/lib/ai/evaluation-report";
import { AIRouter } from "@/lib/ai/router";
import { ChatMessage } from "@/lib/ai/types";
import { createClient } from "@/lib/supabase/server";
import { assessmentRow } from "@/lib/study-plan";
import { logMonitoringEvent } from "@/lib/monitoring/server";

export async function POST(req: Request) {
  try {
    const { user, body } = await prepareAIRequest(req);
    const messages = validateMessages(body.messages);
    const scenarioId = typeof body.scenarioId === "string" ? body.scenarioId.slice(0, 160) : "General Practice";
    const persona = typeof body.persona === "string" ? body.persona.slice(0, 80) : "Sarah";
    const activeConfig = { ...await loadAIConfig(user.id), temperature: 0.3, maxTokens: 2500 };

    const evaluationPrompt = `
You are an expert CEFR English Language Assessor and Pedagogical Coach.
Analyze the following conversation between the student and the AI tutor (${persona || "Sarah"}).

Scenario: ${scenarioId || "General Practice"}

CONVERSATION TRANSCRIPT:
${messages.map((m: ChatMessage) => `${m.role.toUpperCase()}: ${m.content}`).join("\n")}

Respond ONLY with a valid, raw JSON object (without markdown code blocks, backticks, or extra text) following this exact schema:
{
  "cefrLevel": "A1" | "A2" | "B1" | "B1+" | "B2" | "C1" | "C2",
  "overallScore": number between 1.0 and 10.0 (e.g. 8.5),
  "fluencyScore": number between 1.0 and 10.0,
  "vocabularyScore": number between 1.0 and 10.0,
  "grammarScore": number between 1.0 and 10.0,
  "naturalnessScore": number between 1.0 and 10.0,
  "confidenceScore": number between 1.0 and 10.0,
  "feedbackPt": "Resumo pedagógico em português sobre pontos fortes e onde melhorar.",
  "strengths": ["string", "string"],
  "improvements": ["string", "string"],
  "sentenceCorrections": [
    {
      "original": "Frase que o aluno falou",
      "suggested": "Forma nativa polida e natural",
      "explanationPt": "Explicação gramatical ou de nuance em português"
    }
  ],
  "vocabularyToSave": [
    {
      "word": "Palavra ou expressão nativa",
      "phoneticIpa": "/.../",
      "translationPt": "Significado em português",
      "exampleEn": "Frase de exemplo no contexto da conversa"
    }
  ]
}
`;

    const aiResponse = await AIRouter.generate(
      {
        messages: [
          { role: "system", content: "You are a professional CEFR language evaluator that strictly outputs valid JSON." },
          { role: "user", content: evaluationPrompt },
        ],
      },
      activeConfig
    );

    let cleanJson = aiResponse.content.trim();
    if (cleanJson.startsWith("```json")) {
      cleanJson = cleanJson.replace(/^```json/, "").replace(/```$/, "").trim();
    } else if (cleanJson.startsWith("```")) {
      cleanJson = cleanJson.replace(/^```/, "").replace(/```$/, "").trim();
    }

    const firstBrace = cleanJson.indexOf("{");
    const lastBrace = cleanJson.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace >= firstBrace) {
      cleanJson = cleanJson.substring(firstBrace, lastBrace + 1);
    }

    try {
      const report = parseEvaluationReport(cleanJson);
      let historySaved = false;
      try {
        const supabase = await createClient();
        const { error } = await supabase.from("practice_assessments").insert(assessmentRow(user.id, report));
        if (error) throw error;
        historySaved = true;
      } catch (error) {
        logMonitoringEvent("ai_failure", "/api/ai/evaluate", error);
      }
      return NextResponse.json({ ...report, historySaved });
    } catch {
      throw new RequestError(502, "A avaliação veio incompleta. Tente novamente.");
    }
  } catch (error: unknown) {
    return aiError(error, "/api/ai/evaluate");
  }
}

