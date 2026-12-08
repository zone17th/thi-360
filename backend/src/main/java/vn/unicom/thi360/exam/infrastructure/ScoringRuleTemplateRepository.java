package vn.unicom.thi360.exam.infrastructure;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import vn.unicom.thi360.exam.domain.scoring.ScoringRuleTemplate;

public interface ScoringRuleTemplateRepository extends JpaRepository<ScoringRuleTemplate, String> {
    List<ScoringRuleTemplate> findAllByOrderByCodeAsc();
}
