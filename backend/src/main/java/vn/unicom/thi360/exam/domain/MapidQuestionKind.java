package vn.unicom.thi360.exam.domain;

/**
 * The kind of question a MAPID rule may target instead of one block (uniworkos UNI-1770): {@code SINGLE} every
 * single-question block of the section, {@code SET} every set block ({@link BlockCounts#isSet}). Omitted blocks draw
 * nothing and are never part of a kind.
 */
public enum MapidQuestionKind {
    SINGLE,
    SET;

    /** Whether {@code block} is a drawing block of this kind. */
    public boolean covers(QuestionBlock block) {
        return !Boolean.TRUE.equals(block.omitted()) && BlockCounts.isSet(block) == (this == SET);
    }
}
