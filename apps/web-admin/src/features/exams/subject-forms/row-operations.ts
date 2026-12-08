import { draftId } from "../components/exam-structure-draft";
import { allowedAnswerTypes, maxPartRows } from "../structure-rules";
import type { ExamKindStructureRules, ExamPart, ExamSection, QuestionBlock } from "../types";

function partSections(part: ExamPart): ExamSection[] {
  return [...part.sections, ...(part.subjectPool ?? []), ...part.options.flatMap((option) => option.sections)];
}

export function partRowCount(part: ExamPart): number {
  return partSections(part).reduce((total, section) => total + section.blocks.length, 0);
}

export function partRowLimitReached(part: ExamPart, rules: ExamKindStructureRules | null): boolean {
  return partRowCount(part) >= maxPartRows(rules);
}

/** Tạo dòng trống 1 câu theo dạng đầu tiên và điểm mặc định của kỳ (`plain`: không gắn sẵn điểm mỗi câu). */
export function newFullRow(section: ExamSection, name: string, rules: ExamKindStructureRules | null, plain = false): QuestionBlock {
  const allowed = allowedAnswerTypes(rules);
  const questionType = allowed[0] ?? "SINGLE_CHOICE";
  const lastPoints = plain ? null : (section.blocks.at(-1)?.requiredPointsPerQuestion ?? null);
  return {
    id: draftId("blk"),
    name,
    questionType,
    questionCount: 1,
    setCount: null,
    setSize: null,
    requiredPointsPerQuestion: plain ? null : (rules?.pointsPerQuestion ?? lastPoints),
    knowledgeScope: null,
    tagCodes: [],
    matrix: null,
    childAnswerType: null,
    templateGroupCode: null,
    answerTypeLocked: false,
  };
}

export function addFullRow(section: ExamSection, row: QuestionBlock): ExamSection {
  return { ...section, blocks: [...section.blocks, row] };
}

/**
 * Nhân bản dòng đứng ngay sau bản gốc; giữ `templateGroupCode` vì `ExamStructureValidator` không cấm trùng
 * và `ExamStructureOps.restoreBlock` tự bỏ mã mẫu khi id dòng chưa có trong bản lưu.
 * `plain` (mặc định `true`, uniworkos 1759): bản sao giữ dạng, số câu, điểm, hình dạng câu; không tự mang điều kiện lọc
 * (nhãn, phạm vi MAPID, ma trận, điều kiện từng chùm, chỉ tiêu chủ đề, quy tắc MAPID của dòng gốc).
 */
export function duplicateFullRow(
  section: ExamSection,
  blockId: string,
  copyName: (sourceName: string) => string,
  plain = true,
): { section: ExamSection; copy: QuestionBlock } | null {
  const index = section.blocks.findIndex((block) => block.id === blockId);
  if (index < 0) return null;
  const source = section.blocks[index]!;
  const copy = structuredClone(source);
  copy.id = draftId("blk");
  copy.name = copyName(source.name);
  delete copy.positionRange;
  if (plain) {
    copy.tagCodes = [];
    copy.knowledgeScope = null;
    copy.matrix = null;
    delete copy.slots;
    delete copy.topicQuotas;
    if (copy.childConditions) {
      const typed = copy.childConditions
        .filter((condition) => condition.answerType !== undefined)
        .map((condition) => {
          const clean = { ...condition, nodeIds: [] };
          delete clean.difficultyCode;
          return clean;
        });
      if (typed.length > 0) copy.childConditions = typed;
      else delete copy.childConditions;
    }
  } else if (copy.topicQuotas) {
    copy.topicQuotas = copy.topicQuotas.map((quota) => ({ ...quota, id: draftId("tq") }));
  }

  const blocks = [...section.blocks];
  blocks.splice(index + 1, 0, copy);

  if (plain) {
    return {
      copy,
      section: {
        ...section,
        blocks,
      },
    };
  }

  const copiedRules = (section.mapidRules ?? [])
    .filter((rule) => rule.groupId === blockId && rule.type !== "ONLY_IN_GROUP")
    .map((rule) => {
      const cloned = structuredClone(rule);
      cloned.id = draftId("mapid");
      cloned.groupId = copy.id;
      return cloned;
    });
  const mapidRules = section.mapidRules ? [...section.mapidRules, ...copiedRules] : undefined;

  const topicQuotas = section.topicQuotas?.map((quota) =>
    quota.groupIds?.includes(blockId)
      ? { ...quota, groupIds: [...quota.groupIds, copy.id] }
      : quota,
  );

  return {
    copy,
    section: {
      ...section,
      blocks,
      ...(mapidRules !== undefined ? { mapidRules } : {}),
      ...(topicQuotas !== undefined ? { topicQuotas } : {}),
    },
  };
}

export function canRemoveFullRow(section: ExamSection, blockId: string): boolean {
  return section.blocks.length > 1 && section.blocks.some((block) => block.id === blockId);
}

export function removeFullRow(section: ExamSection, blockId: string): ExamSection {
  if (!canRemoveFullRow(section, blockId)) return section;
  const blocks = section.blocks.filter((block) => block.id !== blockId);
  const mapidRules = section.mapidRules?.filter((rule) => rule.groupId !== blockId);
  const topicQuotas = section.topicQuotas?.flatMap((quota) => {
    if (!quota.groupIds?.includes(blockId)) return [quota];
    const groupIds = quota.groupIds.filter((id) => id !== blockId);
    // `groupIds` rỗng nghĩa là áp cho cả môn, nên chỉ tiêu vốn chỉ gắn dòng vừa xóa phải bỏ hẳn.
    return groupIds.length > 0 ? [{ ...quota, groupIds }] : [];
  });
  return {
    ...section,
    blocks,
    ...(mapidRules !== undefined ? { mapidRules } : {}),
    ...(topicQuotas !== undefined ? { topicQuotas } : {}),
  };
}

export function moveFullRow(section: ExamSection, blockId: string, offset: -1 | 1): ExamSection {
  const index = section.blocks.findIndex((block) => block.id === blockId);
  const target = index + offset;
  if (index < 0 || target < 0 || target >= section.blocks.length) return section;
  const blocks = [...section.blocks];
  const [moved] = blocks.splice(index, 1);
  blocks.splice(target, 0, moved!);
  return { ...section, blocks };
}
