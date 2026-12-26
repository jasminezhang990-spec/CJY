import React, { useState } from "react";
import { Printer, X } from "lucide-react";
import type { MistakeRecord, PrintLayoutMode, PrintOptions } from "../types";
import { formatRecordDate } from "../utils/storage";
import { MathText } from "./MathText";

interface PrintPreviewModalProps {
  records: MistakeRecord[];
  onClose: () => void;
}

export const PrintPreviewModal: React.FC<PrintPreviewModalProps> = ({ records, onClose }) => {
  const today = new Date();
  const defaultDate = `${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日`;

  const [options, setOptions] = useState<PrintOptions>({
    title: "错题举一反三巩固练习",
    subtitle: `打印日期：${defaultDate}`,
    includeOriginal: true,
    includeOriginalImage: false,
    includeVariants: true,
    includeAnswers: true,
    layoutMode: "inline",
  });

  const handlePrint = () => {
    window.print();
  };

  const setLayoutMode = (mode: PrintLayoutMode) => {
    setOptions((prev) => ({ ...prev, layoutMode: mode }));
  };

  return (
    <div className="print-only-root fixed inset-0 z-50 flex flex-col bg-[#ECECE7]">
      {/* Non-printing Toolbar */}
      <header className="no-print border-b border-[#D4D4CE] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="关闭打印预览"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E4E4DF] text-[#18181B] hover:bg-[#F4F4F0]"
            >
              <X className="h-5 w-5" />
            </button>
            <div>
              <h2 className="text-sm font-semibold text-[#18181B]">
                打印预览 · A4 纸张排版（共 {records.length} 组错题）
              </h2>
              <p className="text-xs text-[#71717A]">
                点击「打印 / 导出 PDF」后，在系统打印弹窗中选择「另存为 PDF」即可保存高清电子版
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#1E40AF] px-5 text-sm font-medium text-white transition-colors hover:bg-[#1E3A8A] whitespace-nowrap shrink-0"
          >
            <Printer className="h-4 w-4" />
            打印 / 导出 PDF
          </button>
        </div>

        {/* Options Strip */}
        <div className="border-t border-[#EFEFE9] bg-[#FAFAF8]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3 text-xs sm:px-6">
            <div className="flex items-center gap-2">
              <label htmlFor="print-title" className="font-medium text-[#52525B] shrink-0">
                试卷标题
              </label>
              <input
                id="print-title"
                type="text"
                value={options.title}
                onChange={(e) => setOptions((prev) => ({ ...prev, title: e.target.value }))}
                className="h-8 w-44 rounded-md border border-[#D4D4CE] bg-white px-2.5 text-xs text-[#18181B] focus:border-[#1E40AF] focus:outline-none sm:w-52"
              />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-[#18181B]">
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={options.includeOriginal}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, includeOriginal: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#1E40AF]"
                />
                含原错题
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={options.includeOriginalImage}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, includeOriginalImage: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#1E40AF]"
                />
                含原图
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={options.includeVariants}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, includeVariants: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#1E40AF]"
                />
                含变式题
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={options.includeAnswers}
                  onChange={(e) =>
                    setOptions((prev) => ({ ...prev, includeAnswers: e.target.checked }))
                  }
                  className="h-4 w-4 accent-[#1E40AF]"
                />
                含答案与易错点
              </label>
            </div>

            {options.includeAnswers && (
              <div className="flex items-center gap-1 rounded-md bg-[#ECECE7] p-0.5">
                <button
                  type="button"
                  onClick={() => setLayoutMode("inline")}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    options.layoutMode === "inline"
                      ? "bg-white text-[#18181B] shadow-xs"
                      : "text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  答案紧随每题后
                </button>
                <button
                  type="button"
                  onClick={() => setLayoutMode("separated")}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    options.layoutMode === "separated"
                      ? "bg-white text-[#18181B] shadow-xs"
                      : "text-[#52525B] hover:text-[#18181B]"
                  }`}
                >
                  末尾统一附答案
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Scrollable A4 Sheet Container */}
      <div className="flex-1 overflow-y-auto px-3 py-6 sm:px-6 sm:py-8">
        <article className="print-sheet mx-auto min-h-[297mm] w-full max-w-[210mm] border border-[#D4D4CE] bg-white px-8 py-10 shadow-sm sm:px-[16mm] sm:py-[14mm]">
          {/* Paper Masthead */}
          <div className="border-b-2 border-[#18181B] pb-4 text-center">
            <h1 className="font-editorial text-2xl font-bold tracking-wide text-[#18181B]">
              {options.title || "错题举一反三巩固练习"}
            </h1>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-xs text-[#3F3F46]">
              <span>姓名：______________</span>
              <span>班级：____________</span>
              <span>得分：________</span>
              <span className="tabular-nums">{options.subtitle}</span>
            </div>
          </div>

          {/* Groups */}
          <div className="mt-6 space-y-8">
            {records.map((record, rIdx) => (
              <section key={record.id} className="space-y-4">
                {/* Group Header */}
                <div className="print-avoid-break flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D4D4CE] pb-1.5">
                  <div className="text-sm font-bold text-[#18181B]">
                    第 {rIdx + 1} 组 · {record.original.subject || "综合"}
                    {record.original.knowledgePoints.length > 0 && (
                      <span className="ml-2 font-normal text-[#3F3F46]">
                        （知识点：{record.original.knowledgePoints.join("、")}）
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] text-[#71717A] tabular-nums">
                    {formatRecordDate(record.createdAt)}
                  </span>
                </div>

                {/* Original Question */}
                {options.includeOriginal && (
                  <div className="print-avoid-break space-y-2 rounded-md border border-[#E4E4DF] bg-[#FAFAF8] p-3.5 print-preserve-bg">
                    <div className="text-xs font-bold text-[#18181B]">【原错题】</div>
                    {options.includeOriginalImage && record.imageThumbnail && (
                      <img
                        src={record.imageThumbnail}
                        alt="原错题图片"
                        referrerPolicy="no-referrer"
                        className="max-h-44 w-auto rounded border border-[#D4D4CE] bg-white object-contain"
                      />
                    )}
                    <div className="text-[13.5px] leading-relaxed text-[#18181B]">
                      <MathText text={record.original.questionText} />
                    </div>
                    {record.original.options.length > 0 && (
                      <div className="grid grid-cols-2 gap-x-4 gap-y-1 pt-1 text-[13px] text-[#18181B]">
                        {record.original.options.map((opt, idx) => (
                          <div key={idx}>
                            <MathText text={opt} />
                          </div>
                        ))}
                      </div>
                    )}
                    {options.includeAnswers &&
                      options.layoutMode === "inline" &&
                      (record.original.userAnswer || record.original.standardAnswer) && (
                        <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-[#E4E4DF] pt-2 text-xs text-[#3F3F46]">
                          {record.original.userAnswer && (
                            <span>
                              原错答：<MathText text={record.original.userAnswer} />
                            </span>
                          )}
                          {record.original.standardAnswer && (
                            <span className="font-semibold text-[#18181B]">
                              标准答案：<MathText text={record.original.standardAnswer} />
                            </span>
                          )}
                        </div>
                      )}
                  </div>
                )}

                {/* Variants */}
                {options.includeVariants && (
                  <div className="space-y-4">
                    {record.variants.map((variant, vIdx) => (
                      <div
                        key={variant.id || vIdx}
                        className="print-avoid-break space-y-2 border-b border-dashed border-[#D4D4CE] pb-4 last:border-b-0"
                      >
                        <div className="text-[13.5px] leading-relaxed text-[#18181B]">
                          <span className="mr-1.5 font-bold">
                            {rIdx + 1}.{vIdx + 1} 【{variant.variantLabel} · {variant.difficulty}】
                          </span>
                          <MathText text={variant.question} />
                        </div>

                        {variant.options.length > 0 && (
                          <div className="grid grid-cols-2 gap-x-4 gap-y-1 pl-4 text-[13px] text-[#18181B]">
                            {variant.options.map((opt, oIdx) => (
                              <div key={oIdx}>
                                <MathText text={opt} />
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Writing blank space when answers are separated or hidden */}
                        {(!options.includeAnswers || options.layoutMode === "separated") && (
                          <div className="h-14 border-b border-dotted border-[#D4D4CE]" />
                        )}

                        {/* Inline answer & pitfall analysis immediately after each variant */}
                        {options.includeAnswers && options.layoutMode === "inline" && (
                          <div className="mt-2 space-y-1.5 rounded border border-[#E4E4DF] bg-[#FCFCFA] p-3 text-xs leading-relaxed print-preserve-bg">
                            <div>
                              <span className="font-bold text-[#065F46]">答案：</span>
                              <span className="font-semibold text-[#18181B]">
                                <MathText text={variant.answer} />
                              </span>
                            </div>
                            <div className="text-[#3F3F46]">
                              <span className="font-bold text-[#18181B]">解题步骤：</span>
                              <MathText text={variant.solutionSteps} />
                            </div>
                            <div className="text-[#451A03]">
                              <span className="font-bold text-[#92400E]">易错点解析：</span>
                              <MathText
                                text={variant.pitfallAnalysis}
                                highlightKeywords={variant.pitfallKeywords}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            ))}
          </div>

          {/* Separated Answer Key Section (starts on new printed page) */}
          {options.includeAnswers &&
            options.layoutMode === "separated" &&
            options.includeVariants && (
              <section className="print-page-break mt-10 border-t-2 border-[#18181B] pt-6">
                <h2 className="font-editorial mb-4 text-center text-lg font-bold text-[#18181B]">
                  参考答案与易错点解析
                </h2>
                <div className="space-y-5">
                  {records.map((record, rIdx) => (
                    <div key={`ans-${record.id}`} className="space-y-2.5">
                      <div className="text-xs font-bold text-[#18181B]">
                        第 {rIdx + 1} 组 · {record.original.subject}
                        {record.original.standardAnswer && (
                          <span className="ml-2 font-normal text-[#3F3F46]">
                            （原题标准答案：<MathText text={record.original.standardAnswer} />）
                          </span>
                        )}
                      </div>
                      {record.variants.map((variant, vIdx) => (
                        <div
                          key={`ans-v-${variant.id || vIdx}`}
                          className="print-avoid-break space-y-1 rounded border border-[#E4E4DF] p-2.5 text-xs leading-relaxed"
                        >
                          <div>
                            <span className="font-bold text-[#18181B]">
                              {rIdx + 1}.{vIdx + 1} 答案：
                            </span>
                            <span className="font-semibold text-[#065F46]">
                              <MathText text={variant.answer} />
                            </span>
                          </div>
                          <div className="text-[#3F3F46]">
                            <span className="font-semibold text-[#18181B]">解析：</span>
                            <MathText text={variant.solutionSteps} />
                          </div>
                          <div className="text-[#451A03]">
                            <span className="font-semibold text-[#92400E]">易错点：</span>
                            <MathText
                              text={variant.pitfallAnalysis}
                              highlightKeywords={variant.pitfallKeywords}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </section>
            )}
        </article>
      </div>
    </div>
  );
};
