package vn.unicom.thi360.exam.infrastructure;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.unicom.thi360.exam.domain.scoring.ExamKindScoringDefault;
import vn.unicom.thi360.exam.domain.scoring.ExamKindScoringDefaultId;

public interface ExamKindScoringDefaultRepository
        extends JpaRepository<ExamKindScoringDefault, ExamKindScoringDefaultId> {
    List<ExamKindScoringDefault> findByIdKindCodeOrderByIdQuestionTypeAsc(String kindCode);
}
