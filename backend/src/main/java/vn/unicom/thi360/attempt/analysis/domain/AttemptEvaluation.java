package vn.unicom.thi360.attempt.analysis.domain;

import java.util.List;
import java.util.UUID;

public record AttemptEvaluation(
        LevelView level,
        double rate,
        int correct,
        int partial,
        int wrong,
        int blank,
        int pendingReview,
        List<QuestionTypeRow> questionTypeStats,
        List<DifficultyRow> difficultyStats) {

    public AttemptEvaluation {
        questionTypeStats = questionTypeStats == null ? List.of() : List.copyOf(questionTypeStats);
        difficultyStats = difficultyStats == null ? List.of() : List.copyOf(difficultyStats);
    }

    public record QuestionTypeRow(
            String questionType,
            int total,
            int correct,
            int partial,
            int wrong,
            int blank,
            double rate,
            LevelView level) {}

    public record DifficultyRow(
            String levelCode,
            UUID levelItemId,
            String nameVi,
            String nameEn,
            int total,
            int correct,
            int partial,
            int wrong,
            int blank,
            double rate,
            LevelView level) {}

    public record EvaluationItem(
            String questionType,
            String outcome,
            String levelCode,
            UUID levelItemId,
            String levelNameVi,
            String levelNameEn) {}

    public static AttemptEvaluation compute(List<EvaluationItem> items) {
        throw new UnsupportedOperationException("AttemptEvaluation.compute is implemented by CR1-T2");
    }
}
