import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckSquare,
  Printer,
  RefreshCw,
  Search,
  Square,
  Trash2,
  X,
} from "lucide-react";
import type { MistakeRecord } from "../types";
import { formatRecordDate, summarizeQuestion } from "../utils/storage";
import { MathText } from "./MathText";

interface NotebookViewProps {
  records: MistakeRecord[];
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
  onSelectAll: (ids: string[]) => void;
  onDeleteRecord: (id: string) => void;
  onPrintRecords: (recordsToPrint: MistakeRecord[]) => void;
  onLoadToRecognize: (record: MistakeRecord) => void;
  onGoToRecognize: () => void;
}

export const NotebookView: React.FC<NotebookViewProps> = ({
  records,
  selectedIds,
  onToggleSelect,
  onSelectAll,
  onDeleteRecord,
  onPrintRecords,
  onLoadToRecognize,
  onGoToRecognize,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("全部");
  const [activeRecord, setActiveRecord] = useState<MistakeRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const subjects = useMemo(() => {
    const set = new Set<string>();
    for (const r of records) {
      set.add(r.original.subject || "综合");
    }
    return ["全部", ...Array.from(set)];
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((r) => {
      const subj = r.original.subject || "综合";
      if (subjectFilter !== "全部" && subj !== subjectFilter) return false;
      if (!q) return true;
      const haystack = [
        r.original.questionText,
        r.original.subject,
        ...r.original.knowledgePoints,
        ...r.variants.map((v) => v.question),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [records, searchQuery, subjectFilter]);

  const visibleIds = useMemo(() => filteredRecords.map((r) => r.id), [filteredRecords]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.includes(id));

  const selectedRecords = useMemo(
    () => records.filter((r) => selectedIds.includes(r.id)),
    [records, selectedIds]
  );

  const handleToggleSelectAll = () => {
    if (allVisibleSelected) {
      const remaining = selectedIds.filter((id) => !visibleIds.includes(id));
      onSelectAll(remaining);
    } else {
      const merged = Array.from(new Set([...selectedIds, ...visibleIds]));
      onSelectAll(merged);
    }
  };

  const handleDeleteClick = (id: string) => {
    if (confirmDeleteId !== id) {
      setConfirmDeleteId(id);
      return;
    }
    onDeleteRecord(id);
    setConfirmDeleteId(null);
    if (activeRecord?.id === id) {
      setActiveRecord(null);
    }
  };

  if (records.length === 0) {
    return (
      <div className="rounded-xl border border-[#E4E4DF] bg-white px-6 py-20 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-lg border border-[#E4E4DF] bg-[#FAFAF8] text-[#52525B]">
          <BookOpen className="h-5 w-5" />
        </div>
        <h2 className="font-editorial text-xl font-bold text-[#18181B]">错题本还是空的</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-[#71717A]">
          去「错题识别」页上传错题照片、生成举一反三变式题并点击「保存错题库」，这里会自动归档并支持批量 A4 打印。
        </p>
        <button
          type="button"
          onClick={onGoToRecognize}
          className="mt-6 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#1E3A8A] whitespace-nowrap shrink-0"
        >
          去识别第一道错题
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-4 rounded-xl border border-[#E4E4DF] bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleToggleSelectAll}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#D4D4CE] bg-white px-3.5 text-xs font-medium text-[#18181B] transition-colors hover:bg-[#F4F4F0] whitespace-nowrap shrink-0"
            >
              {allVisibleSelected ? (
                <CheckSquare className="h-4 w-4 text-[#1E40AF]" />
              ) : (
                <Square className="h-4 w-4 text-[#71717A]" />
              )}
              {allVisibleSelected ? "取消全选" : "全选"}
            </button>

            <span className="text-xs text-[#52525B] tabular-nums">
              已选 <strong className="font-semibold text-[#18181B]">{selectedRecords.length}</strong> / 共{" "}
              {records.length} 条
            </span>
          </div>

          <button
            type="button"
            disabled={selectedRecords.length === 0}
            onClick={() => onPrintRecords(selectedRecords)}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-5 text-sm font-medium text-white transition-colors hover:bg-[#1E3A8A] disabled:cursor-not-allowed disabled:bg-[#C7C6BE] whitespace-nowrap shrink-0"
          >
            <Printer className="h-4 w-4" />
            打印预览{selectedRecords.length > 0 ? ` (${selectedRecords.length})` : ""}
          </button>
        </div>

        {/* Search & Subject filter bar */}
        <div className="flex flex-col gap-3 border-t border-[#EFEFE9] pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索题干关键词或知识点…"
              className="h-10 w-full rounded-lg border border-[#E4E4DF] bg-[#FAFAF8] pl-9 pr-3 text-sm text-[#18181B] focus:border-[#1E40AF] focus:bg-white focus:outline-none"
            />
          </div>

          {subjects.length > 2 && (
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#F4F4F0] p-1">
              {subjects.map((subj) => {
                const active = subjectFilter === subj;
                return (
                  <button
                    key={subj}
                    type="button"
                    onClick={() => setSubjectFilter(subj)}
                    className={`min-h-[32px] rounded-md px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? "bg-white text-[#18181B] shadow-xs"
                        : "text-[#52525B] hover:text-[#18181B]"
                    }`}
                  >
                    {subj}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Filtered Empty State */}
      {filteredRecords.length === 0 ? (
        <div className="rounded-xl border border-[#E4E4DF] bg-white px-6 py-12 text-center">
          <p className="text-sm text-[#52525B]">没有找到符合条件的错题记录</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setSubjectFilter("全部");
            }}
            className="mt-3 text-xs font-medium text-[#1E40AF] hover:underline"
          >
            重置筛选条件
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((record) => {
            const isSelected = selectedIds.includes(record.id);
            const summary = summarizeQuestion(record.original.questionText, 92);
            return (
              <div
                key={record.id}
                className={`group flex items-stretch rounded-xl border bg-white transition-colors ${
                  isSelected
                    ? "border-[#1E40AF] bg-[#F8FAFF]"
                    : "border-[#E4E4DF] hover:border-[#C7C6BE]"
                }`}
              >
                {/* Checkbox Hitbox >= 48px */}
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isSelected}
                  aria-label={`选择错题：${summary}`}
                  onClick={() => onToggleSelect(record.id)}
                  className="flex w-13 shrink-0 items-center justify-center border-r border-[#EFEFE9] transition-colors hover:bg-[#F4F4F0]/60 sm:w-14"
                >
                  {isSelected ? (
                    <CheckSquare className="h-5 w-5 text-[#1E40AF]" />
                  ) : (
                    <Square className="h-5 w-5 text-[#A1A1AA] group-hover:text-[#52525B]" />
                  )}
                </button>

                {/* Card Body (opens detail) */}
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setActiveRecord(record);
                    setConfirmDeleteId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setActiveRecord(record);
                      setConfirmDeleteId(null);
                    }
                  }}
                  className="flex min-w-0 flex-1 cursor-pointer flex-col gap-2 p-4 sm:p-5 text-left"
                >
                  {/* Quiet unboxed metadata line */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#52525B]">
                    <span className="font-semibold text-[#18181B]">
                      {record.original.subject || "综合"}
                    </span>
                    {record.original.knowledgePoints.length > 0 && (
                      <>
                        <span aria-hidden="true" className="text-[#C7C6BE]">
                          ·
                        </span>
                        <span className="font-medium text-[#1E40AF]">
                          {record.original.knowledgePoints.join(" / ")}
                        </span>
                      </>
                    )}
                    <span aria-hidden="true" className="text-[#C7C6BE]">
                      ·
                    </span>
                    <span className="tabular-nums text-[#71717A]">
                      {formatRecordDate(record.createdAt)}
                    </span>
                    <span aria-hidden="true" className="text-[#C7C6BE]">
                      ·
                    </span>
                    <span className="tabular-nums text-[#71717A]">
                      含 {record.variants.length} 道变式
                    </span>
                  </div>

                  {/* Summary text with KaTeX rendering */}
                  <div className="line-clamp-2 text-[15px] leading-relaxed text-[#18181B]">
                    <MathText text={summary} />
                  </div>
                </div>

                {/* Right Thumbnail / Quick Print */}
                <div className="hidden items-center gap-3 pr-4 sm:flex">
                  {record.imageThumbnail && (
                    <img
                      src={record.imageThumbnail}
                      alt="错题缩略图"
                      referrerPolicy="no-referrer"
                      onClick={() => {
                        setActiveRecord(record);
                        setConfirmDeleteId(null);
                      }}
                      className="h-14 w-14 shrink-0 cursor-pointer rounded-md border border-[#E4E4DF] object-cover"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onPrintRecords([record])}
                    aria-label="打印此条错题"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#52525B] transition-colors hover:bg-[#F4F4F0] hover:text-[#18181B]"
                  >
                    <Printer className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail Modal */}
      {activeRecord && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-[1px] sm:items-center sm:p-6"
          onClick={() => {
            setActiveRecord(null);
            setConfirmDeleteId(null);
          }}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-xl sm:rounded-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-4 border-b border-[#E4E4DF] px-5 py-4 sm:px-6">
              <div className="min-w-0">
                <h3 className="font-editorial truncate text-lg font-bold text-[#18181B]">
                  错题详情
                </h3>
                <p className="mt-0.5 truncate text-xs text-[#71717A] tabular-nums">
                  {activeRecord.original.subject} · {formatRecordDate(activeRecord.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveRecord(null);
                  setConfirmDeleteId(null);
                }}
                aria-label="关闭详情"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[#52525B] hover:bg-[#F4F4F0] hover:text-[#18181B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
              {/* Original Question */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#52525B]">
                  <span className="font-semibold text-[#18181B]">原错题</span>
                  {activeRecord.original.knowledgePoints.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[#1E40AF]">
                        {activeRecord.original.knowledgePoints.join(" / ")}
                      </span>
                    </>
                  )}
                </div>

                {activeRecord.imageThumbnail && (
                  <img
                    src={activeRecord.imageThumbnail}
                    alt="原错题图片"
                    referrerPolicy="no-referrer"
                    className="max-h-56 w-auto rounded-lg border border-[#E4E4DF] bg-[#FAFAF8] object-contain"
                  />
                )}

                <div className="text-[15px] leading-relaxed text-[#18181B]">
                  <MathText text={activeRecord.original.questionText} />
                </div>

                {activeRecord.original.options.length > 0 && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activeRecord.original.options.map((opt, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-[#EFEFE9] bg-[#FAFAF8] px-3 py-2 text-sm text-[#18181B]"
                      >
                        <MathText text={opt} />
                      </div>
                    ))}
                  </div>
                )}

                {(activeRecord.original.userAnswer || activeRecord.original.standardAnswer) && (
                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    {activeRecord.original.userAnswer && (
                      <div>
                        <span className="text-xs text-[#71717A]">我的原答案：</span>
                        <span className="font-medium text-[#92400E]">
                          <MathText text={activeRecord.original.userAnswer} />
                        </span>
                      </div>
                    )}
                    {activeRecord.original.standardAnswer && (
                      <div>
                        <span className="text-xs text-[#71717A]">标准答案：</span>
                        <span className="font-semibold text-[#065F46]">
                          <MathText text={activeRecord.original.standardAnswer} />
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </section>

              {/* Variants */}
              <section className="space-y-4 border-t border-[#E4E4DF] pt-5">
                <h4 className="font-editorial text-base font-bold text-[#18181B]">
                  举一反三变式题（{activeRecord.variants.length} 道）
                </h4>

                {activeRecord.variants.map((v, idx) => (
                  <div
                    key={v.id || idx}
                    className="space-y-3 rounded-xl border border-[#E4E4DF] bg-[#FAFAF8]/60 p-4"
                  >
                    <div className="text-xs text-[#52525B] tabular-nums">
                      <span className="font-mono font-semibold text-[#18181B]">
                        变式 {idx + 1}
                      </span>
                      <span className="mx-1.5 text-[#C7C6BE]">·</span>
                      <span>{v.variantLabel}</span>
                      <span className="mx-1.5 text-[#C7C6BE]">·</span>
                      <span>难度：{v.difficulty}</span>
                    </div>

                    <div className="text-[15px] leading-relaxed text-[#18181B]">
                      <MathText text={v.question} />
                    </div>

                    {v.options.length > 0 && (
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        {v.options.map((opt, oIdx) => (
                          <div key={oIdx} className="text-sm text-[#3F3F46]">
                            <MathText text={opt} />
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2.5 border-t border-[#E4E4DF] pt-3 text-sm">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-xs font-semibold text-[#065F46]">答案</span>
                        <span className="font-semibold text-[#18181B]">
                          <MathText text={v.answer} />
                        </span>
                      </div>
                      <div>
                        <span className="text-xs font-semibold text-[#52525B]">解题步骤：</span>
                        <div className="mt-0.5 leading-relaxed text-[#3F3F46]">
                          <MathText text={v.solutionSteps} />
                        </div>
                      </div>
                      <div className="rounded-lg border border-[#F3E5B1] bg-[#FFFCF2] px-3.5 py-2.5">
                        <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#92400E]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>易错点解析</span>
                        </div>
                        <div className="leading-relaxed text-[#451A03]">
                          <MathText
                            text={v.pitfallAnalysis}
                            highlightKeywords={v.pitfallKeywords}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </section>
            </div>

            {/* Footer Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E4DF] bg-[#FAFAF8] px-5 py-3.5 sm:px-6 pb-safe">
              <button
                type="button"
                onClick={() => handleDeleteClick(activeRecord.id)}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  confirmDeleteId === activeRecord.id
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "text-red-700 hover:bg-red-50"
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmDeleteId === activeRecord.id ? "确认删除" : "删除记录"}
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onLoadToRecognize(activeRecord);
                    setActiveRecord(null);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#D4D4CE] bg-white px-3.5 text-xs font-medium text-[#18181B] hover:bg-[#F4F4F0] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  载入并重新生成
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const rec = activeRecord;
                    setActiveRecord(null);
                    onPrintRecords([rec]);
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1E40AF] px-4 text-xs font-medium text-white hover:bg-[#1E3A8A] whitespace-nowrap shrink-0"
                >
                  <Printer className="h-3.5 w-3.5" />
                  打印此题
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
