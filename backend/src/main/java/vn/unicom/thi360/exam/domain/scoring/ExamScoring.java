package vn.unicom.thi360.exam.domain.scoring;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import java.time.Instant;
import java.util.UUID;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Biểu điểm của bản nháp một bài thi (UNI-3061); {@code revision} là khóa lạc quan của bước "Thiết lập điểm". */
@Entity
@Table(name = "exam_scoring", schema = "exam")
public class ExamScoring {
    @Id
    @Column(name = "exam_id", nullable = false)
    private UUID examId;
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "sheet", nullable = false, columnDefinition = "jsonb")
    private JsonNode sheet;
    @Version
    @Column(name = "revision", nullable = false)
    private long revision;
    @Column(name = "updated_by")
    private UUID updatedBy;
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected ExamScoring() {
    }

    public ExamScoring(UUID examId, JsonNode sheet, UUID updatedBy, Instant updatedAt) {
        this.examId = examId;
        this.sheet = sheet;
        this.updatedBy = updatedBy;
        this.updatedAt = updatedAt;
    }

    public UUID getExamId() { return examId; }
    public JsonNode getSheet() { return sheet; }
    public long getRevision() { return revision; }
    public UUID getUpdatedBy() { return updatedBy; }
    public Instant getUpdatedAt() { return updatedAt; }

    public void replace(JsonNode newSheet, UUID actorId, Instant now) {
        this.sheet = newSheet;
        this.updatedBy = actorId;
        this.updatedAt = now;
    }
}
