import { useEffect, useState } from "react";
import { BookOpen, Camera, CheckCircle2, AlertCircle, X } from "lucide-react";
import type { ActiveTab, MistakeRecord, OriginalQuestion, VariantQuestion } from "./types";
import { loadMistakeRecords, saveMistakeRecords } from "./utils/storage";
import { createCompactThumbnail } from "./utils/image";
import { RecognizeView } from "./components/RecognizeView";
import { NotebookView } from "./components/NotebookView";
import { PrintPreviewModal } from "./components/PrintPreviewModal";

interface ToastState {
  message: string;
  tone: "info" | "success" | "error";
}

const EMPTY_ORIGINAL: OriginalQuestion = {
  subject: "数学",
  questionText: "",
  options: [],
  userAnswer: "",
  standardAnswer: "",
  knowledgePoints: [],
  errorHint: "",
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("recognize");
  const [records, setRecords] = useState<MistakeRecord[]>(() => loadMistakeRecords());
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Active workspace state on Recognize page
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string>("image/jpeg");
  const [original, setOriginal] = useState<OriginalQuestion>(EMPTY_ORIGINAL);
  const [variants, setVariants] = useState<VariantQuestion[]>([]);
  const [isSavedCurrent, setIsSavedCurrent] = useState(false);

  // Print modal state
  const [printRecords, setPrintRecords] = useState<MistakeRecord[] | null>(null);

  // Quiet inline toast notification
  const [toast, setToast] = useState<ToastState | null>(null);

  const notify = (message: string, tone: "info" | "success" | "error" = "info") => {
    setToast({ message, tone });
  };

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleImageChange = (
    data: { dataUrl: string; base64: string; mimeType: string } | null
  ) => {
    if (!data) {
      setImageDataUrl(null);
      setImageBase64(null);
      setImageMimeType("image/jpeg");
    } else {
      setImageDataUrl(data.dataUrl);
      setImageBase64(data.base64);
      setImageMimeType(data.mimeType);
    }
    setIsSavedCurrent(false);
  };

  const handleOriginalChange = (next: OriginalQuestion) => {
    setOriginal(next);
    setIsSavedCurrent(false);
  };

  const handleVariantsChange = (next: VariantQuestion[]) => {
    setVariants(next);
    setIsSavedCurrent(false);
  };

  const handleSaveCurrent = async () => {
    if (!original.questionText.trim() || variants.length === 0) {
      notify("请先完成错题识别并生成举一反三题目后再保存。", "error");
      return;
    }

    let thumbnail: string | undefined;
    if (imageDataUrl) {
      try {
        thumbnail = await createCompactThumbnail(imageDataUrl, 520);
      } catch {
        thumbnail = undefined;
      }
    }

    const newRecord: MistakeRecord = {
      id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      original: {
        ...original,
        options: [...original.options],
        knowledgePoints: [...original.knowledgePoints],
      },
      variants: variants.map((v) => ({ ...v })),
      imageThumbnail: thumbnail,
    };

    const nextRecords = [newRecord, ...records];
    const result = saveMistakeRecords(nextRecords);
    if (!result.ok) {
      notify(result.warning || "保存失败，请清理旧记录后再试。", "error");
      return;
    }

    setRecords(nextRecords);
    setSelectedIds((prev) => [newRecord.id, ...prev]);
    setIsSavedCurrent(true);
    notify(
      result.warning || "已保存到错题本，可切换至「错题本」查看或批量打印。",
      result.warning ? "info" : "success"
    );
  };

  const handlePrintCurrent = () => {
    if (!original.questionText.trim()) {
      notify("当前没有可打印的错题内容。", "error");
      return;
    }
    const tempRecord: MistakeRecord = {
      id: "temp_current",
      createdAt: new Date().toISOString(),
      original,
      variants,
      imageThumbnail: imageDataUrl ?? undefined,
    };
    setPrintRecords([tempRecord]);
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDeleteRecord = (id: string) => {
    const nextRecords = records.filter((r) => r.id !== id);
    setRecords(nextRecords);
    setSelectedIds((prev) => prev.filter((item) => item !== id));
    saveMistakeRecords(nextRecords);
    notify("已删除该条错题记录。", "info");
  };

  const handleLoadToRecognize = (record: MistakeRecord) => {
    setImageDataUrl(record.imageThumbnail ?? null);
    setImageBase64(null);
    setOriginal({
      ...record.original,
      options: [...record.original.options],
      knowledgePoints: [...record.original.knowledgePoints],
    });
    setVariants(record.variants.map((v) => ({ ...v })));
    setIsSavedCurrent(false);
    setActiveTab("recognize");
    notify("已载入该错题，可点击「重新生成」获取一组新变式。", "info");
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] text-[#18181B]">
      {/* Hide main app shell when printing so only the A4 sheet renders */}
      <div className={printRecords ? "no-print" : ""}>
        {/* Single-row top bar */}
        <header className="sticky top-0 z-30 border-b border-[#E4E4DF] bg-white/95 backdrop-blur-sm">
          <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
            <a
              href="#top"
              onClick={(e) => {
                e.preventDefault();
                setActiveTab("recognize");
              }}
              className="font-editorial text-lg font-bold tracking-tight text-[#18181B] whitespace-nowrap shrink-0"
            >
              错题举一反三打印机
            </a>

            <nav className="hidden items-center gap-6 text-sm font-medium sm:flex">
              <button
                type="button"
                onClick={() => setActiveTab("recognize")}
                className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "recognize"
                    ? "border-[#1E40AF] text-[#18181B]"
                    : "border-transparent text-[#71717A] hover:text-[#18181B]"
                }`}
              >
                错题识别
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("notebook")}
                className={`border-b-2 py-4 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === "notebook"
                    ? "border-[#1E40AF] text-[#18181B]"
                    : "border-transparent text-[#71717A] hover:text-[#18181B]"
                }`}
              >
                错题本{records.length > 0 ? ` (${records.length})` : ""}
              </button>
            </nav>

            <div className="flex items-center shrink-0">
              {activeTab === "recognize" ? (
                <button
                  type="button"
                  onClick={() => setActiveTab("notebook")}
                  className="rounded-lg border border-[#D4D4CE] bg-white px-3.5 py-2 text-xs font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F0] whitespace-nowrap shrink-0"
                >
                  查看错题本{records.length > 0 ? ` (${records.length})` : ""}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveTab("recognize")}
                  className="rounded-lg bg-[#1E40AF] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1E3A8A] whitespace-nowrap shrink-0"
                >
                  录入新错题
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Main workspace */}
        <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6 sm:pb-24 sm:pt-8">
          <div className="mb-6">
            <h1 className="font-editorial text-2xl font-bold tracking-tight text-[#18181B] sm:text-3xl">
              {activeTab === "recognize" ? "错题识别与变式生成" : "我的历史错题本"}
            </h1>
            <p className="mt-1.5 text-sm text-[#52525B]">
              {activeTab === "recognize"
                ? "拍照或上传错题图片，精准提取公式与核心知识点，自动命制 3 道含易错点解析的相似练习题。"
                : "集中回看已保存的错题与变式题，支持多选并生成排版清晰的 A4 打印试卷。"}
            </p>
          </div>

          {activeTab === "recognize" ? (
            <RecognizeView
              imageDataUrl={imageDataUrl}
              imageBase64={imageBase64}
              imageMimeType={imageMimeType}
              original={original}
              variants={variants}
              isSavedCurrent={isSavedCurrent}
              onImageChange={handleImageChange}
              onOriginalChange={handleOriginalChange}
              onVariantsChange={handleVariantsChange}
              onSaveCurrent={() => void handleSaveCurrent()}
              onPrintCurrent={handlePrintCurrent}
              onGoToNotebook={() => setActiveTab("notebook")}
              onNotify={notify}
            />
          ) : (
            <NotebookView
              records={records}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelect}
              onSelectAll={setSelectedIds}
              onDeleteRecord={handleDeleteRecord}
              onPrintRecords={(list) => setPrintRecords(list)}
              onLoadToRecognize={handleLoadToRecognize}
              onGoToRecognize={() => setActiveTab("recognize")}
            />
          )}
        </main>

        {/* Fixed Bottom Navigation Bar (Two-page switcher: 错题识别 / 错题本) */}
        <nav
          aria-label="主页面导航"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-[#E4E4DF] bg-white/95 backdrop-blur-md pb-safe"
        >
          <div className="mx-auto grid h-14 max-w-md grid-cols-2 items-center px-2">
            <button
              type="button"
              onClick={() => setActiveTab("recognize")}
              aria-current={activeTab === "recognize" ? "page" : undefined}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
                activeTab === "recognize"
                  ? "text-[#1E40AF]"
                  : "text-[#71717A] hover:text-[#18181B]"
              }`}
            >
              <Camera className="h-[19px] w-[19px]" />
              <span className="text-[11px] font-medium whitespace-nowrap">错题识别</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("notebook")}
              aria-current={activeTab === "notebook" ? "page" : undefined}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg transition-colors ${
                activeTab === "notebook"
                  ? "text-[#1E40AF]"
                  : "text-[#71717A] hover:text-[#18181B]"
              }`}
            >
              <BookOpen className="h-[19px] w-[19px]" />
              <span className="text-[11px] font-medium whitespace-nowrap tabular-nums">
                错题本{records.length > 0 ? ` · ${records.length}` : ""}
              </span>
            </button>
          </div>
        </nav>

        {/* Toast Notification */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className={`fixed bottom-18 left-1/2 z-50 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-lg border px-4 py-2.5 text-sm shadow-md ${
              toast.tone === "error"
                ? "border-red-200 bg-red-50 text-red-900"
                : toast.tone === "success"
                ? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
                : "border-[#E4E4DF] bg-white text-[#18181B]"
            }`}
          >
            {toast.tone === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            <span className="truncate">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="关闭通知"
              className="ml-1 shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Print Preview Modal (rendered outside .no-print wrapper so @media print displays only this) */}
      {printRecords && (
        <PrintPreviewModal records={printRecords} onClose={() => setPrintRecords(null)} />
      )}
    </div>
  );
}
