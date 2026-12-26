import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = "gemini-helium";
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    const err = new Error(
      "未检测到可用的 API 密钥，请在左侧 Settings > Secrets 面板检查或配置 GEMINI_API_KEY。"
    ) as Error & { statusCode?: number };
    err.statusCode = 500;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function mapGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  const statusCode =
    typeof error === "object" && error !== null && "statusCode" in error
      ? Number((error as { statusCode?: number }).statusCode)
      : typeof error === "object" && error !== null && "status" in error
      ? Number((error as { status?: number }).status)
      : 500;

  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || statusCode === 403) {
    return {
      status: 403,
      message: "API 密钥无效或权限不足，请在 Settings > Secrets 面板检查 GEMINI_API_KEY。",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || statusCode === 429) {
    return {
      status: 429,
      message: "请求过于频繁或当前配额已用尽，请稍后再试，或在 Settings > Secrets 中切换计费密钥。",
    };
  }
  if (raw.includes("GEMINI_API_KEY")) {
    return { status: 500, message: raw };
  }
  return {
    status: statusCode >= 400 && statusCode < 600 ? statusCode : 500,
    message: raw || "服务暂时不可用，请稍后重试。",
  };
}

async function callWithRetry<T>(fn: () => Promise<T>, retries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        msg.includes("503") ||
        msg.includes("502") ||
        msg.includes("500") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("overloaded") ||
        msg.includes("DEADLINE_EXCEEDED");
      if (!isRetryable || attempt === retries) {
        throw err;
      }
      const delayMs = 600 * Math.pow(2, attempt);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function safeParseJson<T>(rawText: string | undefined, fallbackHint: string): T {
  if (!rawText || !rawText.trim()) {
    throw new Error(`模型返回内容为空，无法解析${fallbackHint}。`);
  }
  const trimmed = rawText.trim();
  const cleaned = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error(`解析${fallbackHint}时遇到格式异常，请重试。`);
  }
}

const ocrSchema = {
  type: "object",
  properties: {
    subject: {
      type: "string",
      description:
        "学科名称，如：数学、物理、化学、英语、语文、生物、历史、地理、道德与法治、综合。",
    },
    questionText: {
      type: "string",
      description:
        "完整的题干文本（不含选项列表，选项放入 options 数组）。数学公式、分式、根号、化学方程式、希腊字母等请使用标准 LaTeX 并以 $...$ 包裹（独立公式用 $$...$$）。",
    },
    options: {
      type: "array",
      items: { type: "string" },
      description:
        "选择题选项列表，如 [\"A. ...\", \"B. ...\"]；若不是选择题则为空数组。",
    },
    userAnswer: {
      type: "string",
      description:
        "图片中可见的学生手写/勾选的原答案（如有）；没有则返回空字符串。",
    },
    standardAnswer: {
      type: "string",
      description:
        "图片中可见的标准答案或教师批改订正答案（如有）；没有则返回空字符串。",
    },
    knowledgePoints: {
      type: "array",
      items: { type: "string" },
      description:
        "1至3个精准的核心知识点名称，例如：一元二次方程根的判别式、现在完成时态、欧姆定律与串并联分压。",
    },
    errorHint: {
      type: "string",
      description:
        "若图中同时存在原答案和标准答案且两者不同，用一句话概括可能错因；否则返回空字符串。",
    },
  },
  required: [
    "subject",
    "questionText",
    "options",
    "userAnswer",
    "standardAnswer",
    "knowledgePoints",
    "errorHint",
  ],
};

const analyzeTextSchema = {
  type: "object",
  properties: {
    subject: {
      type: "string",
      description: "学科名称，如：数学、物理、化学、英语、语文、生物、历史、地理、道德与法治、综合。",
    },
    knowledgePoints: {
      type: "array",
      items: { type: "string" },
      description: "1至3个精准的核心知识点名称。",
    },
    errorHint: {
      type: "string",
      description: "根据题目与答案简短总结易错点或错因方向（若无明显错因可留空）。",
    },
  },
  required: ["subject", "knowledgePoints", "errorHint"],
};

const variantsSchema = {
  type: "object",
  properties: {
    variants: {
      type: "array",
      description: "恰好 3 道高质量举一反三变式题。",
      items: {
        type: "object",
        properties: {
          variantLabel: {
            type: "string",
            description: "考查角度标签，4字左右，例如：同源基础、逆向变式、综合易错。",
          },
          difficulty: {
            type: "string",
            enum: ["基础", "中等", "拔高"],
            description: "难度梯度。",
          },
          question: {
            type: "string",
            description:
              "完整的变式题题干（不含选项列表），数学公式/物理化学符号使用标准 LaTeX 并以 $...$ 包裹。",
          },
          options: {
            type: "array",
            items: { type: "string" },
            description:
              "若原题为选择题，提供4个合理选项（包含常见错解干扰项）；否则为空数组。",
          },
          answer: {
            type: "string",
            description: "准确无误的标准答案（公式用 $...$ 包裹）。",
          },
          solutionSteps: {
            type: "string",
            description: "条理清晰的解题步骤与推理过程（公式用 $...$ 包裹，可用换行分步）。",
          },
          pitfallAnalysis: {
            type: "string",
            description:
              "侧重易错点的深度解析：明确指出学生在此题最容易犯的错误、出错原因以及防错检查方法。",
          },
          pitfallKeywords: {
            type: "array",
            items: { type: "string" },
            description:
              "2至4个必须原样出现在 pitfallAnalysis 中的简短易错关键词，用于在界面中醒目高亮。",
          },
        },
        required: [
          "variantLabel",
          "difficulty",
          "question",
          "options",
          "answer",
          "solutionSteps",
          "pitfallAnalysis",
          "pitfallKeywords",
        ],
      },
    },
  },
  required: ["variants"],
};

const app = express();
app.use(express.json({ limit: "15mb" }));

app.post("/api/ocr", async (req, res) => {
  try {
    const { imageBase64, mimeType } = req.body ?? {};
    if (typeof imageBase64 !== "string" || imageBase64.trim().length < 32) {
      res.status(400).json({ error: "请上传有效的错题图片。" });
      return;
    }
    const cleanMime = typeof mimeType === "string" ? mimeType.toLowerCase().trim() : "image/jpeg";
    if (!ALLOWED_IMAGE_MIME_TYPES.has(cleanMime)) {
      res.status(400).json({ error: "暂不支持该图片格式，请上传 JPG、PNG 或 WebP 图片。" });
      return;
    }

    const ai = getGeminiClient();
    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          "你是一位经验丰富的全科教研老师与高精度OCR助手。请准确识别图片中的题目文本、选项、学生手写/标记的原答案以及标准答案，区分印刷体题干与手写痕迹，避免遗漏负号、平方、下标、单位、括号和标点。所有数学公式、分式、根号、上标下标、化学式和物理符号请规范使用 LaTeX 语法并用 $...$ 包裹（如 $x^2 - 2x + 1 = 0$、$\\Delta = b^2 - 4ac$、$\\text{H}_2\\text{SO}_4$、$\\Omega$）。若图片包含多道题，请优先提取最清晰完整或被圈出/打叉的那一道错题。同时精准提炼该题对应的1~3个核心知识点。",
        input: [
          {
            type: "image",
            mime_type: cleanMime,
            data: imageBase64.trim(),
          },
          {
            type: "text",
            text: "请识别这张图片中的错题内容，提取学科、题干、选项、用户原答案、标准答案、核心知识点及可能错因，并严格按 JSON Schema 返回。",
          },
        ],
        generation_config: {
          thinking_level: "low",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: ocrSchema,
        },
        store: false,
      })
    );

    const parsed = safeParseJson<{
      subject: string;
      questionText: string;
      options: string[];
      userAnswer: string;
      standardAnswer: string;
      knowledgePoints: string[];
      errorHint: string;
    }>(interaction.output_text, "识别结果");

    res.json({
      subject: (parsed.subject || "综合").trim(),
      questionText: (parsed.questionText || "").trim(),
      options: Array.isArray(parsed.options)
        ? parsed.options.map((o) => String(o).trim()).filter(Boolean)
        : [],
      userAnswer: (parsed.userAnswer || "").trim(),
      standardAnswer: (parsed.standardAnswer || "").trim(),
      knowledgePoints: Array.isArray(parsed.knowledgePoints)
        ? parsed.knowledgePoints.map((k) => String(k).trim()).filter(Boolean).slice(0, 4)
        : [],
      errorHint: (parsed.errorHint || "").trim(),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    console.error("[/api/ocr error]", err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post("/api/analyze-knowledge", async (req, res) => {
  try {
    const { questionText, options, userAnswer, standardAnswer } = req.body ?? {};
    if (typeof questionText !== "string" || questionText.trim().length < 2) {
      res.status(400).json({ error: "请先输入或识别原错题内容。" });
      return;
    }

    const ai = getGeminiClient();
    const prompt = [
      `原题题干：${questionText.trim()}`,
      Array.isArray(options) && options.length > 0
        ? `选项：\n${options.map((o) => String(o).trim()).join("\n")}`
        : "",
      userAnswer ? `学生原答案：${String(userAnswer).trim()}` : "",
      standardAnswer ? `标准答案：${String(standardAnswer).trim()}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction:
          "你是一位全科教研老师，请根据给定的错题准确判断学科、提炼1~3个精准核心知识点，并给出一句简洁的易错方向提示。",
        input: prompt,
        generation_config: {
          thinking_level: "low",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: analyzeTextSchema,
        },
        store: false,
      })
    );

    const parsed = safeParseJson<{
      subject: string;
      knowledgePoints: string[];
      errorHint: string;
    }>(interaction.output_text, "知识点");

    res.json({
      subject: (parsed.subject || "综合").trim(),
      knowledgePoints: Array.isArray(parsed.knowledgePoints)
        ? parsed.knowledgePoints.map((k) => String(k).trim()).filter(Boolean).slice(0, 4)
        : [],
      errorHint: (parsed.errorHint || "").trim(),
    });
  } catch (err) {
    const mapped = mapGeminiError(err);
    console.error("[/api/analyze-knowledge error]", err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

app.post("/api/generate", async (req, res) => {
  try {
    const {
      subject,
      questionText,
      options,
      userAnswer,
      standardAnswer,
      knowledgePoints,
      excludeQuestions,
    } = req.body ?? {};

    if (typeof questionText !== "string" || questionText.trim().length < 2) {
      res.status(400).json({ error: "原错题内容不能为空，请先识别或填写题目。" });
      return;
    }

    const kpList = Array.isArray(knowledgePoints)
      ? knowledgePoints.map((k) => String(k).trim()).filter(Boolean)
      : [];
    const optList = Array.isArray(options)
      ? options.map((o) => String(o).trim()).filter(Boolean)
      : [];
    const excludeList = Array.isArray(excludeQuestions)
      ? excludeQuestions.map((q) => String(q).trim()).filter(Boolean).slice(0, 12)
      : [];

    const ai = getGeminiClient();

    const userPrompt = [
      `学科：${subject ? String(subject).trim() : "待判定"}`,
      kpList.length > 0 ? `核心知识点：${kpList.join("、")}` : "核心知识点：请结合题干自动锁定",
      `原错题：\n${questionText.trim()}`,
      optList.length > 0 ? `原题选项：\n${optList.join("\n")}` : "",
      userAnswer ? `学生原答案（可能错误）：${String(userAnswer).trim()}` : "",
      standardAnswer ? `原题标准答案：${String(standardAnswer).trim()}` : "",
      excludeList.length > 0
        ? `请务必避免与以下已生成过的题干雷同，换用新的数值、情境或设问角度：\n${excludeList
            .map((q, idx) => `${idx + 1}. ${q.slice(0, 140)}`)
            .join("\n")}`
        : "",
      "请生成恰好 3 道举一反三变式题，务必逐题验算确保答案与解题过程完全正确。",
    ]
      .filter(Boolean)
      .join("\n\n");

    const interaction = await callWithRetry(() =>
      ai.interactions.create({
        model: MODEL_NAME,
        system_instruction: [
          "你是一位资深的全科命题专家，擅长「错题举一反三」精准训练。",
          "请严格基于原错题的核心知识点，生成恰好 3 道高质量相似变式题，呈现清晰梯度：",
          "1. 第 1 题（同源基础 / 基础）：紧扣原题知识点与解法，更换数值、语境或句型，帮助巩固基础。",
          "2. 第 2 题（进阶变式 / 中等）：变换设问角度、逆向求解或增加一个常见约束条件。",
          "3. 第 3 题（综合易错 / 拔高）：精准埋入该知识点最高频的命题陷阱或边界情况。",
          "严格要求：",
          "- 题型尽量与原题保持一致（原题是选择题则提供 A/B/C/D 四个选项，且干扰项必须对应真实常见错解）。",
          "- 所有数学/物理/化学公式与符号统一用标准 LaTeX 并以 $...$ 包裹。",
          "- 在输出答案前必须自行完整演算一遍，保证数值、单位、逻辑与语言表达 100% 准确无误，绝不能出现无解或选项无正确答案的瑕疵。",
          "- 每道题的 pitfallAnalysis（易错点解析）必须切中要害，写出学生最容易踩的坑（如忘记讨论二次项系数为零、忽视根的判别式边界、漏写单位、混淆时态标志词等）及自查方法。",
          "- pitfallKeywords 数组中的每个关键词必须为 2~10 个字且**原样出现**在 pitfallAnalysis 文本中，用于页面与 PDF 中的醒目高亮。",
        ].join("\n"),
        input: userPrompt,
        generation_config: {
          thinking_level: "medium",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: variantsSchema,
        },
        store: false,
      })
    );

    const parsed = safeParseJson<{
      variants: Array<{
        variantLabel: string;
        difficulty: "基础" | "中等" | "拔高";
        question: string;
        options: string[];
        answer: string;
        solutionSteps: string;
        pitfallAnalysis: string;
        pitfallKeywords: string[];
      }>;
    }>(interaction.output_text, "变式题");

    if (!Array.isArray(parsed.variants) || parsed.variants.length === 0) {
      res.status(502).json({ error: "未能生成有效变式题，请点击重新生成再试一次。" });
      return;
    }

    const normalized = parsed.variants.slice(0, 3).map((v, i) => ({
      id: `var_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      variantLabel: (v.variantLabel || ["同源基础", "进阶变式", "综合易错"][i] || "变式练习").trim(),
      difficulty:
        v.difficulty === "基础" || v.difficulty === "中等" || v.difficulty === "拔高"
          ? v.difficulty
          : (["基础", "中等", "拔高"][i] as "基础" | "中等" | "拔高"),
      question: (v.question || "").trim(),
      options: Array.isArray(v.options)
        ? v.options.map((o) => String(o).trim()).filter(Boolean)
        : [],
      answer: (v.answer || "").trim(),
      solutionSteps: (v.solutionSteps || "").trim(),
      pitfallAnalysis: (v.pitfallAnalysis || "").trim(),
      pitfallKeywords: Array.isArray(v.pitfallKeywords)
        ? v.pitfallKeywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 5)
        : [],
    }));

    res.json({ variants: normalized });
  } catch (err) {
    const mapped = mapGeminiError(err);
    console.error("[/api/generate error]", err);
    res.status(mapped.status).json({ error: mapped.message });
  }
});

async function startServer() {
  const isProduction = process.env.NODE_ENV === "production";
  const distPath = path.resolve(__dirname, "dist");

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
