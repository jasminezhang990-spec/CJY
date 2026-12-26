export type DifficultyLevel = "基础" | "中等" | "拔高";

export interface OriginalQuestion {
  subject: string;
  questionText: string;
  options: string[];
  userAnswer: string;
  standardAnswer: string;
  knowledgePoints: string[];
  errorHint: string;
}

export interface VariantQuestion {
  id: string;
  variantLabel: string;
  difficulty: DifficultyLevel;
  question: string;
  options: string[];
  answer: string;
  solutionSteps: string;
  pitfallAnalysis: string;
  pitfallKeywords: string[];
}

export interface MistakeRecord {
  id: string;
  createdAt: string;
  original: OriginalQuestion;
  variants: VariantQuestion[];
  imageThumbnail?: string;
}

export type ActiveTab = "recognize" | "notebook";

export type PrintLayoutMode = "inline" | "separated";

export interface PrintOptions {
  title: string;
  subtitle: string;
  includeOriginal: boolean;
  includeOriginalImage: boolean;
  includeVariants: boolean;
  includeAnswers: boolean;
  layoutMode: PrintLayoutMode;
}
