package vn.unicom.thi360.exam.domain.scoring;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.io.Serializable;
import java.util.Objects;
import vn.unicom.thi360.questionbank.spi.QuestionType;

/** Khóa chính (mã loại đề × dạng câu hỏi) cho bộ quy tắc mặc định. */
@Embeddable
public class ExamKindScoringDefaultId implements Serializable {

    @Column(name = "kind_code", nullable = false)
    private String kindCode;

    @Enumerated(EnumType.STRING)
    @Column(name = "question_type", nullable = false)
    private QuestionType questionType;

    protected ExamKindScoringDefaultId() {
    }

    public ExamKindScoringDefaultId(String kindCode, QuestionType questionType) {
        this.kindCode = kindCode;
        this.questionType = questionType;
    }

    public String getKindCode() { return kindCode; }
    public QuestionType getQuestionType() { return questionType; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof ExamKindScoringDefaultId that)) return false;
        return Objects.equals(kindCode, that.kindCode) && questionType == that.questionType;
    }

    @Override
    public int hashCode() {
        return Objects.hash(kindCode, questionType);
    }
}
