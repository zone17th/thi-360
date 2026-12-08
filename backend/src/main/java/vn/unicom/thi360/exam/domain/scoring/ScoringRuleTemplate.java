package vn.unicom.thi360.exam.domain.scoring;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import vn.unicom.thi360.exam.spi.ScoringRule;
import vn.unicom.thi360.questionbank.spi.QuestionType;

/**
 * Mẫu quy tắc chấm tái sử dụng (UNI-1744 v2 mục 8), ví dụ "Đúng/Sai bậc thang BGD 2025" dùng chung cho SPT và
 * THPTQG: sửa một chỗ thì cập nhật mọi nơi đang dùng.
 */
@Entity
@Table(name = "scoring_rule_template", schema = "exam")
public class ScoringRuleTemplate {

    @Id
    @Column(name = "code", nullable = false)
    private String code;

    @Column(name = "name", nullable = false)
    private String name;

    @Column(name = "name_en")
    private String nameEn;

    @Enumerated(EnumType.STRING)
    @Column(name = "question_type", nullable = false)
    private QuestionType questionType;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "rule", nullable = false, columnDefinition = "jsonb")
    private ScoringRule rule;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private ScoringStatus status;

    @Column(name = "source")
    private String source;

    @Column(name = "updated_by")
    private UUID updatedBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Version
    @Column(name = "revision", nullable = false)
    private long revision;

    protected ScoringRuleTemplate() {
    }

    public ScoringRuleTemplate(String code, String name, String nameEn, QuestionType questionType, ScoringRule rule,
            ScoringStatus status, String source, UUID updatedBy, Instant updatedAt) {
        this.code = code;
        this.name = name;
        this.nameEn = nameEn;
        this.questionType = questionType;
        this.rule = rule;
        this.status = status;
        this.source = source;
        this.updatedBy = updatedBy;
        this.updatedAt = updatedAt;
    }

    public String getCode() { return code; }
    public String getName() { return name; }
    public String getNameEn() { return nameEn; }
    public QuestionType getQuestionType() { return questionType; }
    public ScoringRule getRule() { return rule; }
    public ScoringStatus getStatus() { return status; }
    public String getSource() { return source; }
    public UUID getUpdatedBy() { return updatedBy; }
    public Instant getUpdatedAt() { return updatedAt; }
    public long getRevision() { return revision; }

    public void update(String name, String nameEn, ScoringRule rule, ScoringStatus status, String source, UUID actorId,
            Instant now) {
        if (name != null && !name.isBlank()) this.name = name;
        if (nameEn != null) this.nameEn = nameEn;
        this.rule = rule;
        this.status = status;
        this.source = source;
        this.updatedBy = actorId;
        this.updatedAt = now;
    }
}
