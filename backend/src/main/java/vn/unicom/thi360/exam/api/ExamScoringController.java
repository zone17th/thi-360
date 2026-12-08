package vn.unicom.thi360.exam.api;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.unicom.thi360.exam.application.ExamScoringService;
import vn.unicom.thi360.identity.spi.Permissions;
import vn.unicom.thi360.shared.security.RequirePermission;

/** Bước "Thiết lập điểm" của trình soạn bài thi (UNI-3061). */
@Tag(name = "Exam scoring", description = "Biểu điểm của bản nháp bài thi: quy tắc, mặc định theo mẫu, chấm thử")
@RestController
@RequestMapping("/api/v1/admin/exams/{examId}/scoring")
public class ExamScoringController {

    private final ExamScoringService scoring;

    public ExamScoringController(ExamScoringService scoring) {
        this.scoring = scoring;
    }

    @GetMapping
    @RequirePermission(Permissions.EXAM_VIEW)
    @Operation(operationId = "getExamScoring",
            summary = "Biểu điểm của bản nháp: dòng theo nhóm câu, quy tắc hiệu lực, tổng điểm, vấn đề chặn công bố")
    public ExamScoringApi.Response get(@PathVariable UUID examId) {
        return scoring.get(examId);
    }

    @PutMapping
    @RequirePermission(Permissions.EXAM_MODIFY)
    @Operation(operationId = "updateExamScoring",
            summary = "Lưu biểu điểm (thay toàn bộ quy tắc của bài, phần/môn và nhóm)",
            description = "Lỗi định dạng trả 422 EXAM_SCORING_INVALID kèm trường. Dòng thiếu quy tắc vẫn lưu được nhưng"
                    + " chặn công bố. Sai revision trả 409.")
    public ExamScoringApi.Response update(@PathVariable UUID examId,
            @Valid @RequestBody ExamScoringApi.UpdateRequest request) {
        return scoring.update(examId, request);
    }

    @PostMapping("/restore")
    @RequirePermission(Permissions.EXAM_MODIFY)
    @Operation(operationId = "restoreExamScoringDefaults",
            summary = "Khôi phục mặc định của mẫu cho cả bài, một phần, một môn hoặc một nhóm",
            description = "apply=false chỉ trả các dòng sẽ đổi để xác nhận; apply=true ghi.")
    public ExamScoringApi.RestoreResponse restore(@PathVariable UUID examId,
            @Valid @RequestBody ExamScoringApi.RestoreRequest request) {
        return scoring.restore(examId, request);
    }

    @PostMapping("/trial")
    @RequirePermission(Permissions.EXAM_VIEW)
    @Operation(operationId = "trialExamScoring",
            summary = "Chấm thử theo biểu điểm đang soạn hoặc đã lưu; dùng cùng bộ chấm với bài làm thật")
    public ExamScoringApi.TrialResponse trial(@PathVariable UUID examId,
            @Valid @RequestBody ExamScoringApi.TrialRequest request) {
        return scoring.trial(examId, request);
    }
}
