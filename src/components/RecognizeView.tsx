import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  PenLine,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
  AlertTriangle,
  BookOpen,
} from "lucide-react";
import type { OriginalQuestion, VariantQuestion } from "../types";
import { prepareImageForOcr } from "../utils/image";
import { MathText } from "./MathText";

interface RecognizeViewProps {
  imageDataUrl: string | null;
  imageBase64: string | null;
  imageMimeType: string;
  original: OriginalQuestion;
  variants: VariantQuestion[];
  isSavedCurrent: boolean;
  onImageChange: (data: { dataUrl: string; base64: string; mimeType: string } | null) => void;
  onOriginalChange: (next: OriginalQuestion) => void;
  onVariantsChange: (next: VariantQuestion[]) => void;
  onSaveCurrent: () => void;
  onPrintCurrent: () => void;
  onGoToNotebook: () => void;
  onNotify: (message: string, tone?: "info" | "success" | "error") => void;
}

const SUBJECT_PRESETS = ["数学", "物理", "化学", "英语", "语文", "生物", "历史", "地理", "道德与法治", "综合"];

export const RecognizeView: React.FC<RecognizeViewProps> = ({
  imageDataUrl,
  imageBase64,
  imageMimeType,
  original,
  variants,
  isSavedCurrent,
  onImageChange,
  onOriginalChange,
  onVariantsChange,
  onSaveCurrent,
  onPrintCurrent,
  onGoToNotebook,
  onNotify,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isOcrLoading, setIsOcrLoading] = useState(false);
  const [isAnalyzingKp, setIsAnalyzingKp] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [newKpInput, setNewKpInput] = useState("");
  const [showAllAnswers, setShowAllAnswers] = useState(true);
  const [expandedMap, setExpandedMap] = useState<Record<string, boolean>>({});
  const [showZoomImage, setShowZoomImage] = useState(false);

  // Sync expand state when a fresh batch of variants arrives
  useEffect(() => {
    const next: Record<string, boolean> = {};
    for (const v of variants) {
      next[v.id] = showAllAnswers;
    }
    setExpandedMap(next);
  }, [variants, showAllAnswers]);

  // Support Ctrl+V pasting screenshots directly
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void handleFileSelected(file);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  });

  const runOcr = async (base64: string, mimeType: string) => {
    setIsOcrLoading(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/ocr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageBase64: base64, mimeType }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "识别失败，请重试。");
      }
      onOriginalChange({
        subject: data.subject || "综合",
        questionText: data.questionText || "",
        options: Array.isArray(data.options) ? data.options : [],
        userAnswer: data.userAnswer || "",
        standardAnswer: data.standardAnswer || "",
        knowledgePoints: Array.isArray(data.knowledgePoints) ? data.knowledgePoints : [],
        errorHint: data.errorHint || "",
      });
      onVariantsChange([]);
      setIsEditing(false);
      onNotify("识别完成，请核对题干与知识点后生成变式题。", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "图片识别失败，请重试。";
      setErrorBanner(msg);
      onNotify(msg, "error");
    } finally {
      setIsOcrLoading(false);
    }
  };

  const handleFileSelected = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      onNotify("请选择 JPG、PNG 或 WebP 格式的错题图片。", "error");
      return;
    }
    setErrorBanner(null);
    try {
      const compressed = await prepareImageForOcr(file);
      onImageChange(compressed);
      await runOcr(compressed.base64, compressed.mimeType);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "读取图片失败。";
      setErrorBanner(msg);
      onNotify(msg, "error");
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleFileSelected(file);
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFileSelected(file);
  };

  const handleAnalyzeKnowledge = async () => {
    if (!original.questionText.trim()) {
      onNotify("请先上传图片识别或输入原错题内容。", "error");
      return;
    }
    setIsAnalyzingKp(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/analyze-knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionText: original.questionText,
          options: original.options,
          userAnswer: original.userAnswer,
          standardAnswer: original.standardAnswer,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "提取知识点失败。");
      onOriginalChange({
        ...original,
        subject: data.subject || original.subject,
        knowledgePoints: Array.isArray(data.knowledgePoints)
          ? data.knowledgePoints
          : original.knowledgePoints,
        errorHint: data.errorHint || original.errorHint,
      });
      onNotify("已更新核心知识点。", "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "提取知识点失败。";
      setErrorBanner(msg);
      onNotify(msg, "error");
    } finally {
      setIsAnalyzingKp(false);
    }
  };

  const handleGenerate = async (isRegenerate = false) => {
    if (!original.questionText.trim()) {
      onNotify("请先上传图片或手动输入原错题内容。", "error");
      setIsEditing(true);
      return;
    }
    setIsGenerating(true);
    setErrorBanner(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subject: original.subject,
          questionText: original.questionText,
          options: original.options,
          userAnswer: original.userAnswer,
          standardAnswer: original.standardAnswer,
          knowledgePoints: original.knowledgePoints,
          excludeQuestions: isRegenerate ? variants.map((v) => v.question) : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "生成举一反三题目失败。");
      if (!Array.isArray(data.variants) || data.variants.length === 0) {
        throw new Error("未返回有效的变式题，请重试。");
      }
      onVariantsChange(data.variants);
      onNotify(
        isRegenerate ? "已更换一组新的 3 道举一反三变式题。" : "已生成 3 道举一反三变式题及易错点解析。",
        "success"
      );
      setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "生成失败，请稍后重试。";
      setErrorBanner(msg);
      onNotify(msg, "error");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAddKp = () => {
    const trimmed = newKpInput.trim();
    if (!trimmed) return;
    if (!original.knowledgePoints.includes(trimmed)) {
      onOriginalChange({
        ...original,
        knowledgePoints: [...original.knowledgePoints, trimmed],
      });
    }
    setNewKpInput("");
  };

  const handleRemoveKp = (kp: string) => {
    onOriginalChange({
      ...original,
      knowledgePoints: original.knowledgePoints.filter((item) => item !== kp),
    });
  };

  const handleOptionChange = (index: number, value: string) => {
    const next = [...original.options];
    next[index] = value;
    onOriginalChange({ ...original, options: next });
  };

  const handleAddOption = () => {
    const letter = String.fromCharCode(65 + original.options.length);
    onOriginalChange({
      ...original,
      options: [...original.options, `${letter}. `],
    });
  };

  const handleRemoveOption = (index: number) => {
    onOriginalChange({
      ...original,
      options: original.options.filter((_, idx) => idx !== index),
    });
  };

  const handleClearAll = () => {
    onImageChange(null);
    onOriginalChange({
      subject: "数学",
      questionText: "",
      options: [],
      userAnswer: "",
      standardAnswer: "",
      knowledgePoints: [],
      errorHint: "",
    });
    onVariantsChange([]);
    setErrorBanner(null);
    setIsEditing(false);
  };

  const hasQuestion = original.questionText.trim().length > 0;

  return (
    <div className="space-y-8">
      {/* Error notice */}
      {errorBanner && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="关闭提示"
            className="shrink-0 rounded p-1 text-amber-800 hover:bg-amber-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Hidden inputs for file picker & mobile camera */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleInputChange}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={handleInputChange}
      />

      {/* Zone 1: Upload & OCR Confirmation Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        {/* Left: Image Upload / Preview */}
        <section className="flex flex-col rounded-xl border border-[#E4E4DF] bg-white p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-editorial text-lg font-bold tracking-tight text-[#18181B]">
              01. 上传错题图片
            </h2>
            {imageDataUrl && (
              <div className="flex items-center gap-1">
                {imageBase64 && (
                  <button
                    type="button"
                    onClick={() => void runOcr(imageBase64, imageMimeType)}
                    disabled={isOcrLoading}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-[#52525B] transition-colors hover:bg-[#F4F4F0] hover:text-[#18181B] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isOcrLoading ? "animate-spin" : ""}`} />
                    重新识别
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-md px-2.5 text-xs font-medium text-[#52525B] transition-colors hover:bg-red-50 hover:text-red-700 whitespace-nowrap shrink-0"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  清空
                </button>
              </div>
            )}
          </div>

          {!imageDataUrl ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`paper-grid flex min-h-[260px] flex-1 flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center transition-colors ${
                isDragging
                  ? "border-[#1E40AF] bg-[#EFF6FF]"
                  : "border-[#C7C6BE] bg-[#FAFAF8] hover:border-[#71717A]"
              }`}
            >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-[#E4E4DF] bg-white text-[#18181B]">
                <Upload className="h-5 w-5" />
              </div>
              <p className="text-base font-semibold text-[#18181B]">
                拖拽错题照片至此，或点击上传
              </p>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#71717A]">
                支持 JPG、PNG、WebP 及剪贴板粘贴（Ctrl+V），自动识别中英文、数学公式与手写答案
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E3A8A] whitespace-nowrap shrink-0"
                >
                  <Upload className="h-4 w-4" />
                  上传图片
                </button>
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#D4D4CE] bg-white px-5 py-2.5 text-sm font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F0] whitespace-nowrap shrink-0"
                >
                  <Camera className="h-4 w-4" />
                  拍照上传
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsEditing(true)}
                className="mt-4 text-xs font-medium text-[#52525B] underline decoration-[#D4D4CE] underline-offset-4 transition-colors hover:text-[#18181B]"
              >
                没有图片？点击直接手动录入错题
              </button>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-3">
              <div className="relative flex min-h-[240px] flex-1 items-center justify-center overflow-hidden rounded-lg border border-[#E4E4DF] bg-[#FAFAF8]">
                <img
                  src={imageDataUrl}
                  alt="已上传的错题原图"
                  referrerPolicy="no-referrer"
                  onClick={() => setShowZoomImage(true)}
                  className="max-h-[340px] w-full cursor-zoom-in object-contain"
                />
                {isOcrLoading && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/88 backdrop-blur-[2px]">
                    <Loader2 className="h-7 w-7 animate-spin text-[#1E40AF]" />
                    <div className="text-center">
                      <p className="text-sm font-semibold text-[#18181B]">
                        正在识别题目、公式与知识点…
                      </p>
                      <p className="mt-1 text-xs text-[#71717A]">
                        通常需要 2–5 秒，请稍候
                      </p>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#71717A]">
                <span>点击图片可放大查看原图核对公式</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#E4E4DF] bg-white px-3 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F0] whitespace-nowrap shrink-0"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    更换图片
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraInputRef.current?.click()}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md border border-[#E4E4DF] bg-white px-3 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F0] whitespace-nowrap shrink-0"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    重拍
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right: Recognition Result & Editable Confirmation */}
        <section className="flex flex-col rounded-xl border border-[#E4E4DF] bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-editorial text-lg font-bold tracking-tight text-[#18181B]">
              02. 核对原题与知识点
            </h2>
            <div className="flex items-center gap-2">
              {hasQuestion && (
                <button
                  type="button"
                  onClick={() => void handleAnalyzeKnowledge()}
                  disabled={isAnalyzingKp || isOcrLoading}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md px-3 text-xs font-medium text-[#52525B] transition-colors hover:bg-[#F4F4F0] hover:text-[#18181B] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isAnalyzingKp ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  重新提取知识点
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsEditing((prev) => !prev)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  isEditing
                    ? "border-[#18181B] bg-[#18181B] text-white"
                    : "border-[#E4E4DF] bg-white text-[#18181B] hover:bg-[#F4F4F0]"
                }`}
              >
                {isEditing ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    完成编辑
                  </>
                ) : (
                  <>
                    <PenLine className="h-3.5 w-3.5" />
                    {hasQuestion ? "手动修正" : "手动录入"}
                  </>
                )}
              </button>
            </div>
          </div>

          {!hasQuestion && !isEditing && !isOcrLoading ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-[#F0EFEA] bg-[#FAFAF8] px-6 py-12 text-center">
              <p className="text-sm font-medium text-[#52525B]">
                上传图片后，这里会自动展示识别出的题干、选项、原答案与核心知识点
              </p>
              <p className="mt-1.5 text-xs text-[#71717A]">
                识别后如有公式或符号偏差，可随时点击「手动修正」微调
              </p>
            </div>
          ) : isOcrLoading ? (
            <div className="flex flex-1 flex-col justify-center gap-4 py-6">
              <div className="h-4 w-32 animate-pulse rounded bg-[#ECECE7]" />
              <div className="space-y-2.5">
                <div className="h-4 w-full animate-pulse rounded bg-[#ECECE7]" />
                <div className="h-4 w-11/12 animate-pulse rounded bg-[#ECECE7]" />
                <div className="h-4 w-3/4 animate-pulse rounded bg-[#ECECE7]" />
              </div>
              <div className="mt-2 h-16 w-full animate-pulse rounded-lg bg-[#F4F4F0]" />
            </div>
          ) : isEditing ? (
            <div className="flex flex-1 flex-col gap-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#52525B]">学科</label>
                  <select
                    value={original.subject}
                    onChange={(e) =>
                      onOriginalChange({ ...original, subject: e.target.value })
                    }
                    className="h-10 w-full rounded-lg border border-[#D4D4CE] bg-white px-3 text-sm text-[#18181B] focus:border-[#1E40AF] focus:outline-none"
                  >
                    {SUBJECT_PRESETS.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                    {!SUBJECT_PRESETS.includes(original.subject) && original.subject && (
                      <option value={original.subject}>{original.subject}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#52525B]">
                    我的原答案（选填）
                  </label>
                  <input
                    type="text"
                    value={original.userAnswer}
                    onChange={(e) =>
                      onOriginalChange({ ...original, userAnswer: e.target.value })
                    }
                    placeholder="如：B 或 x=2"
                    className="h-10 w-full rounded-lg border border-[#D4D4CE] bg-white px-3 text-sm text-[#18181B] focus:border-[#1E40AF] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#52525B]">
                    标准答案（选填）
                  </label>
                  <input
                    type="text"
                    value={original.standardAnswer}
                    onChange={(e) =>
                      onOriginalChange({ ...original, standardAnswer: e.target.value })
                    }
                    placeholder="如：C 或 x=±2"
                    className="h-10 w-full rounded-lg border border-[#D4D4CE] bg-white px-3 text-sm text-[#18181B] focus:border-[#1E40AF] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-medium text-[#52525B]">
                    题干内容（公式可用 $...$ 包裹，如 $x^2 - 4 = 0$）
                  </label>
                </div>
                <textarea
                  rows={4}
                  value={original.questionText}
                  onChange={(e) =>
                    onOriginalChange({ ...original, questionText: e.target.value })
                  }
                  placeholder="请输入或粘贴原错题题干…"
                  className="w-full rounded-lg border border-[#D4D4CE] bg-white p-3 text-sm leading-relaxed text-[#18181B] focus:border-[#1E40AF] focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-medium text-[#52525B]">
                    选择题选项（非选择题可留空）
                  </label>
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#1E40AF] hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    添加选项
                  </button>
                </div>
                {original.options.length > 0 && (
                  <div className="space-y-2">
                    {original.options.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => handleOptionChange(idx, e.target.value)}
                          className="h-9 flex-1 rounded-lg border border-[#D4D4CE] bg-white px-3 text-sm text-[#18181B] focus:border-[#1E40AF] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(idx)}
                          aria-label="删除选项"
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#71717A] hover:bg-red-50 hover:text-red-700"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#52525B]">
                  核心知识点
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {original.knowledgePoints.map((kp) => (
                    <span
                      key={kp}
                      className="inline-flex items-center gap-1 rounded border border-[#D4D4CE] bg-[#FAFAF8] px-2.5 py-1 text-xs text-[#18181B]"
                    >
                      {kp}
                      <button
                        type="button"
                        onClick={() => handleRemoveKp(kp)}
                        aria-label={`移除知识点 ${kp}`}
                        className="text-[#71717A] hover:text-red-700"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newKpInput}
                      onChange={(e) => setNewKpInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddKp();
                        }
                      }}
                      placeholder="新增知识点后回车"
                      className="h-8 w-40 rounded-md border border-[#D4D4CE] bg-white px-2.5 text-xs text-[#18181B] focus:border-[#1E40AF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddKp}
                      className="h-8 rounded-md border border-[#D4D4CE] bg-[#FAFAF8] px-2.5 text-xs font-medium text-[#18181B] hover:bg-[#F0EFEA]"
                    >
                      添加
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col gap-5">
              {/* Quiet unboxed metadata line (Zero-Pill Discipline) */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-[#EFEFE9] pb-3 text-xs text-[#52525B]">
                <span className="font-semibold text-[#18181B]">{original.subject || "综合"}</span>
                {original.knowledgePoints.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#C7C6BE]">
                      ·
                    </span>
                    <span className="text-[#1E40AF] font-medium">
                      核心知识点：{original.knowledgePoints.join(" / ")}
                    </span>
                  </>
                )}
              </div>

              {/* Question stem */}
              <div className="text-[15px] leading-relaxed text-[#18181B]">
                <MathText text={original.questionText} />
              </div>

              {/* Options */}
              {original.options.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {original.options.map((opt, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-[#EFEFE9] bg-[#FAFAF8] px-3.5 py-2.5 text-sm text-[#18181B]"
                    >
                      <MathText text={opt} />
                    </div>
                  ))}
                </div>
              )}

              {/* Original vs Standard Answer */}
              {(original.userAnswer || original.standardAnswer || original.errorHint) && (
                <div className="mt-auto space-y-2 border-t border-[#EFEFE9] pt-4 text-sm">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
                    {original.userAnswer && (
                      <div>
                        <span className="text-xs text-[#71717A]">我的原答案：</span>
                        <span className="font-medium text-[#92400E]">
                          <MathText text={original.userAnswer} />
                        </span>
                      </div>
                    )}
                    {original.standardAnswer && (
                      <div>
                        <span className="text-xs text-[#71717A]">标准答案：</span>
                        <span className="font-semibold text-[#065F46]">
                          <MathText text={original.standardAnswer} />
                        </span>
                      </div>
                    )}
                  </div>
                  {original.errorHint && (
                    <p className="text-xs leading-relaxed text-[#78350F]">
                      <span className="font-semibold">错因提示：</span>
                      <MathText text={original.errorHint} />
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Primary Generation CTA inside Step 2 footer */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEFE9] pt-4">
            <p className="text-xs text-[#71717A]">
              确认无误后，生成 3 道覆盖同一知识点的梯度变式题与易错点解析
            </p>
            <button
              type="button"
              onClick={() => void handleGenerate(false)}
              disabled={isGenerating || isOcrLoading || !hasQuestion}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E3A8A] disabled:cursor-not-allowed disabled:bg-[#C7C6BE] whitespace-nowrap shrink-0"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  正在命制变式题…
                </>
              ) : (
                "生成举一反三题目"
              )}
            </button>
          </div>
        </section>
      </div>

      {/* Zone 2: Generated 3 Variant Questions */}
      <section ref={resultsRef} className="scroll-mt-20">
        {isGenerating && (
          <div className="rounded-xl border border-[#E4E4DF] bg-white p-6">
            <div className="flex items-center gap-3">
              <Loader2 className="h-5 w-5 animate-spin text-[#1E40AF]" />
              <div>
                <h3 className="text-sm font-semibold text-[#18181B]">
                  正在围绕「{original.knowledgePoints.join("、") || original.subject}」命制 3 道变式题…
                </h3>
                <p className="mt-0.5 text-xs text-[#71717A]">
                  包含基础巩固、进阶变式与综合易错梯度，并逐题验算易错点解析
                </p>
              </div>
            </div>
            <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="space-y-3 rounded-lg border border-[#EFEFE9] bg-[#FAFAF8] p-4">
                  <div className="h-3.5 w-24 animate-pulse rounded bg-[#E4E4DF]" />
                  <div className="h-4 w-full animate-pulse rounded bg-[#E4E4DF]" />
                  <div className="h-4 w-5/6 animate-pulse rounded bg-[#E4E4DF]" />
                  <div className="h-20 w-full animate-pulse rounded bg-[#EFEFE9]" />
                </div>
              ))}
            </div>
          </div>
        )}

        {!isGenerating && variants.length > 0 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E4E4DF] pb-4">
              <div>
                <h2 className="font-editorial text-xl font-bold tracking-tight text-[#18181B]">
                  03. 举一反三变式练习
                </h2>
                <p className="mt-1 text-xs text-[#52525B] tabular-nums">
                  共 3 道梯度变式 · 点击答案区可折叠自测，黄色高亮为高频易错关键词
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAllAnswers((prev) => !prev)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4D4CE] bg-white px-3.5 text-xs font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F0] whitespace-nowrap shrink-0"
                >
                  {showAllAnswers ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" />
                      隐藏全部解析
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" />
                      展开全部解析
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => void handleGenerate(true)}
                  disabled={isGenerating}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4D4CE] bg-white px-3.5 text-xs font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F0] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  重新生成
                </button>
                <button
                  type="button"
                  onClick={onPrintCurrent}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4D4CE] bg-white px-3.5 text-xs font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F0] whitespace-nowrap shrink-0"
                >
                  <Printer className="h-3.5 w-3.5" />
                  打印本组
                </button>
                <button
                  type="button"
                  onClick={isSavedCurrent ? onGoToNotebook : onSaveCurrent}
                  className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-4 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isSavedCurrent
                      ? "border border-[#065F46] bg-[#ECFDF5] text-[#065F46] hover:bg-[#D1FAE5]"
                      : "bg-[#1E40AF] text-white hover:bg-[#1E3A8A]"
                  }`}
                >
                  {isSavedCurrent ? (
                    <>
                      <BookOpen className="h-3.5 w-3.5" />
                      已保存 · 去错题本查看
                    </>
                  ) : (
                    <>
                      <Save className="h-3.5 w-3.5" />
                      保存错题库
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {variants.map((variant, index) => {
                const isExpanded = Boolean(expandedMap[variant.id]);
                return (
                  <article
                    key={variant.id}
                    className="rounded-xl border border-[#E4E4DF] bg-white p-5 sm:p-6"
                  >
                    {/* Quiet editorial header line (No pill badge sandwich) */}
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#52525B]">
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="font-mono font-medium text-[#18181B]">
                          变式 {index + 1}
                        </span>
                        <span aria-hidden="true" className="text-[#C7C6BE]">
                          ·
                        </span>
                        <span>{variant.variantLabel}</span>
                        <span aria-hidden="true" className="text-[#C7C6BE]">
                          ·
                        </span>
                        <span>难度：{variant.difficulty}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedMap((prev) => ({
                            ...prev,
                            [variant.id]: !prev[variant.id],
                          }))
                        }
                        className="inline-flex min-h-[32px] items-center gap-1 text-xs font-medium text-[#1E40AF] hover:underline whitespace-nowrap shrink-0"
                      >
                        {isExpanded ? (
                          <>
                            收起答案与解析
                            <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            查看答案与解析
                            <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>

                    {/* Variant Stem */}
                    <div className="text-[15px] leading-relaxed text-[#18181B]">
                      <MathText text={variant.question} />
                    </div>

                    {/* Variant Options */}
                    {variant.options.length > 0 && (
                      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {variant.options.map((opt, oIdx) => (
                          <div
                            key={oIdx}
                            className="rounded-lg border border-[#EFEFE9] bg-[#FAFAF8] px-3.5 py-2.5 text-sm text-[#18181B]"
                          >
                            <MathText text={opt} />
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Answer & Pitfall Analysis */}
                    {isExpanded && (
                      <div className="mt-5 space-y-4 border-t border-[#EFEFE9] pt-4 text-sm">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span className="shrink-0 text-xs font-semibold text-[#065F46]">
                            正确答案
                          </span>
                          <span className="font-semibold text-[#18181B]">
                            <MathText text={variant.answer} />
                          </span>
                        </div>

                        <div>
                          <p className="mb-1 text-xs font-semibold text-[#52525B]">解题步骤</p>
                          <div className="leading-relaxed text-[#3F3F46]">
                            <MathText text={variant.solutionSteps} />
                          </div>
                        </div>

                        <div className="rounded-lg border border-[#F3E5B1] bg-[#FFFCF2] px-4 py-3">
                          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#92400E]">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>易错点解析</span>
                          </div>
                          <div className="leading-relaxed text-[#451A03]">
                            <MathText
                              text={variant.pitfallAnalysis}
                              highlightKeywords={variant.pitfallKeywords}
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Image zoom modal */}
      {showZoomImage && imageDataUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setShowZoomImage(false)}
        >
          <div className="relative max-h-[90vh] max-w-4xl overflow-auto rounded-lg bg-white p-2">
            <button
              type="button"
              onClick={() => setShowZoomImage(false)}
              aria-label="关闭大图"
              className="fixed right-5 top-5 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#18181B] shadow-md hover:bg-[#F4F4F0]"
            >
              <X className="h-5 w-5" />
            </button>
            <img
              src={imageDataUrl}
              alt="错题原图放大"
              referrerPolicy="no-referrer"
              className="max-h-[85vh] w-auto object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </div>
  );
};
