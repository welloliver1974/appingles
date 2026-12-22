export type CEFRLevel = "A1" | "A2" | "B1" | "B1+" | "B2" | "C1" | "C2";

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  avatarUrl?: string;
  currentLevel: CEFRLevel;
  targetLevel: CEFRLevel;
  dailyGoalMinutes: number;
  streakDays: number;
  xpPoints: number;
  interests: string[];
  role: "learner" | "admin";
  createdAt: string;
  updatedAt: string;
}

export interface SkillRadarData {
  speaking: number | null; // 0 - 100 when measured, null when unmeasured
  vocabulary: number | null;
  listening: number | null;
  grammar: number | null;
  reading: number | null;
  writing: number | null;
}
