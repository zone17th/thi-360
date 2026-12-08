import { type OverviewRow, omittedRow, overviewDiff, sectionCompetency } from "./create-exam-overview";
import { isAllOmittedStructurePart } from "./matrix";
import { configuredCount } from "./row-counts";
import { syncDisplaySegments } from "./structure-rules";
import type { ExamPart, ExamSection } from "./types";

export function overviewRowsFromParts(parts: readonly ExamPart[]): OverviewRow[] {
  const text = (value: number | null | undefined) => (value == null ? "" : String(value));
  const rows: OverviewRow[] = [];
  parts.forEach((part, index) => {
    if (isAllOmittedStructurePart(part)) {
      const omittedCount = part.sections.reduce(
        (total, section) => total + section.blocks.reduce((sum, block) => sum + (block.omitted ? (configuredCount(block) ?? 0) : 0), 0),
        0,
      );
      rows.push(omittedRow(index, 0, part.sections[0]?.subjectCode ?? "", { name: part.name, questionCount: omittedCount }, 0));
      return;
    }
    const sections = part.mode === "FIXED" ? part.sections : [];
    const group = sections.length > 1;
    const base = {
      questionCount: part.questionCount,
      durationMinutes: part.durationMinutes ?? null,
      maxPoints: part.maxPoints !== null && part.maxPoints !== undefined && part.maxPoints > 0 ? part.maxPoints : null,
    };
    rows.push({
      key: `p:${index}`,
      kind: "part",
      label: part.name,
      subjectCode: "",
      partIndex: index,
      partId: part.id,
      questionCount: text(base.questionCount),
      durationMinutes: text(base.durationMinutes),
      maxPoints: text(base.maxPoints),
      base,
      choice: part.mode === "CHOICE",
      group,
    });
    if (!group) return;
    sections.forEach((section, sectionIndex) =>
      rows.push({
        key: `p:${index}/s:${sectionIndex}`,
        parentKey: `p:${index}`,
        kind: "section",
        label: section.subjectCode,
        subjectCode: section.subjectCode,
        competencyCode: sectionCompetency(section),
        partId: part.id,
        sectionId: section.id,
        questionCount: text(section.questionCount),
        durationMinutes: "",
        maxPoints: "",
        base: { questionCount: section.questionCount, durationMinutes: null, maxPoints: null },
        choice: false,
        group: false,
      }),
    );
  });
  return rows;
}

export function applyOverviewToParts(parts: readonly ExamPart[], rows: readonly OverviewRow[]): ExamPart[] {
  const changes = overviewDiff(rows);
  return parts.map((part) => {
    const own = changes.filter((change) => change.partId === part.id);
    if (own.length === 0) return part;
    const partChange = own.find((change) => change.sectionId === undefined);
    const sectionCount = (section: ExamSection) => own.find((change) => change.sectionId === section.id)?.questionCount;
    const single = part.sections[0];
    const propagate =
      partChange?.questionCount !== undefined &&
      part.sections.length === 1 &&
      part.options.length === 0 &&
      !part.subjectPool?.length &&
      single !== undefined &&
      sectionCount(single) === undefined;
    const sections = part.sections.map((section) => {
      const edited = sectionCount(section);
      if (edited !== undefined) return { ...section, questionCount: edited };
      return propagate ? { ...section, questionCount: partChange!.questionCount! } : section;
    });
    const fixed = !part.codeSource && part.participation?.mode !== "CHOICE" && part.mode !== "CHOICE";
    const sectionEdited = part.sections.some((section) => sectionCount(section) !== undefined);
    const rollUpGroup =
      partChange?.questionCount === undefined &&
      fixed &&
      part.options.length === 0 &&
      !part.subjectPool?.length &&
      sections.length > 1 &&
      sectionEdited &&
      sections.every((section) => section.questionCount !== null);
    const questionCount =
      partChange?.questionCount ?? (rollUpGroup ? sections.reduce((sum, section) => sum + (section.questionCount ?? 0), 0) : part.questionCount);
    const countChanged = partChange?.questionCount !== undefined || rollUpGroup;
    // Khớp ExamOverview.onPaper của backend: phần có codeSource (QDA/BCA) hoặc CHOICE lấy số câu trên đề theo đường lựa chọn;
    // phần FIXED không mã tăng số câu vượt questionCountOnPaper cũ thì kéo questionCountOnPaper lên theo.
    const questionCountOnPaper =
      countChanged && fixed && part.questionCountOnPaper < questionCount ? questionCount : part.questionCountOnPaper;
    // Giữ questionCountRequired khớp số câu vừa sửa ở Tổng quan (cùng quy tắc ExamOverview.required phía backend, UNI-1769)
    // để bước Kiểm tra / Xem trước không so nhầm với số câu cũ của mẫu.
    const questionCountRequired =
      countChanged && (fixed || questionCount <= questionCountOnPaper) ? questionCount : part.questionCountRequired;
    return syncDisplaySegments({
      ...part,
      questionCount,
      questionCountOnPaper,
      questionCountRequired,
      durationMinutes: partChange?.durationMinutes ?? part.durationMinutes,
      maxPoints: partChange?.maxPoints ?? part.maxPoints,
      sections,
    });
  });
}
