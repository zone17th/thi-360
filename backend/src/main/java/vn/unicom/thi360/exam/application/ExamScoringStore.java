package vn.unicom.thi360.exam.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;
import vn.unicom.thi360.catalog.spi.CatalogItemView;
import vn.unicom.thi360.catalog.spi.CatalogLookup;
import vn.unicom.thi360.exam.domain.Exam;
import vn.unicom.thi360.exam.domain.ExamKindProfile;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.domain.ExamTemplate;
import vn.unicom.thi360.exam.domain.QuestionBlock;
import vn.unicom.thi360.exam.domain.scoring.ExamScoring;
import vn.unicom.thi360.exam.domain.scoring.ExamScoringSheet;
import vn.unicom.thi360.exam.domain.scoring.ScoringBasis;
import vn.unicom.thi360.exam.domain.scoring.ScoringDefaults;
import vn.unicom.thi360.exam.domain.scoring.ScoringPositions;
import vn.unicom.thi360.exam.domain.scoring.ScoringSync;
import vn.unicom.thi360.exam.infrastructure.ExamKindProfileRepository;
import vn.unicom.thi360.exam.infrastructure.ExamScoringRepository;
import vn.unicom.thi360.exam.spi.ScoringRule;
import vn.unicom.thi360.exam.spi.ScoringSettings;

/**
 * Đọc/ghi biểu điểm bản nháp và giữ nó khớp cấu trúc mỗi lần cấu trúc được ghi (UNI-3061). Không phụ thuộc
 * {@link ExamService} để {@code ExamService} gọi được khi ghi cấu trúc.
 */
@Component
public class ExamScoringStore {

    /** Cấu trúc được ghi vì lý do nào: nạp mẫu (dựng lại biểu điểm mặc định) hay sửa (đối chiếu dòng cũ). */
    public enum Change { TEMPLATE, EDIT }

    private final ExamScoringRepository repository;
    private final ExamKindProfileRepository profiles;
    private final ExamTemplateService templates;
    private final CatalogLookup catalog;
    private final ObjectMapper mapper;

    public ExamScoringStore(ExamScoringRepository repository, ExamKindProfileRepository profiles,
            ExamTemplateService templates, CatalogLookup catalog, ObjectMapper mapper) {
        this.repository = repository;
        this.profiles = profiles;
        this.templates = templates;
        this.catalog = catalog;
        this.mapper = mapper;
    }

    /** Biểu điểm đã lưu; bài chưa có (dữ liệu tạo trước UNI-3061) nhận biểu điểm chuyển đổi từ cấu trúc đang lưu. */
    public ExamScoringSheet load(Exam exam, ExamStructureDocument storedDoc) {
        return repository.findById(exam.getId()).map(this::read)
                .orElseGet(() -> ScoringDefaults.migratedDraft(source(exam, true), storedDoc, kindDefaults(exam)));
    }

    public long revision(UUID examId) {
        return repository.findById(examId).map(ExamScoring::getRevision).orElse(0L);
    }

    /**
     * Cập nhật biểu điểm theo cấu trúc sắp ghi và trả cấu trúc đã mang điểm tính từ biểu điểm. {@code storedDoc} là
     * cấu trúc trước khi ghi (null với bài mới); {@code doc} là cấu trúc sắp ghi, còn giữ điểm mỗi câu của mẫu khi
     * {@code change} là {@link Change#TEMPLATE}.
     */
    public ExamStructureDocument sync(Exam exam, ExamStructureDocument storedDoc, ExamStructureDocument doc,
            Change change, UUID actor, Instant now) {
        ExamScoringSheet sheet;
        if (change == Change.TEMPLATE) {
            sheet = defaultsFor(exam, doc, true);
        } else {
            ExamScoringSheet current = storedDoc == null && repository.findById(exam.getId()).isEmpty()
                    ? ExamScoringSheet.empty() : load(exam, storedDoc == null ? doc : storedDoc);
            sheet = withAddedRows(exam, storedDoc, doc, ScoringSync.reconcile(current, doc));
        }
        save(exam.getId(), sheet, actor, now);
        return ScoringSync.mirror(doc, sheet);
    }

    /**
     * Nhóm mới thêm (chưa có trong cấu trúc đang lưu, chưa có dòng biểu điểm) gửi kèm điểm mỗi câu: điểm đó là quy tắc
     * ban đầu của nhóm, dựng như mặc định của mẫu (FTM R-17: dòng Ngữ văn thêm vào mang điểm của chính nó). Nhóm đã có
     * chỉ đổi điểm ở bước Thiết lập điểm.
     */
    private ExamScoringSheet withAddedRows(Exam exam, ExamStructureDocument storedDoc, ExamStructureDocument doc,
            ExamScoringSheet sheet) {
        Set<String> known = new HashSet<>();
        if (storedDoc != null) ScoringPositions.of(storedDoc).forEach(position -> known.add(position.blockId()));
        sheet.rows().forEach(row -> known.add(row.blockId()));
        List<ExamScoringSheet.Row> rows = new ArrayList<>(sheet.rows());
        ExamScoringSheet.Source source = null;
        ScoringDefaults.KindDefaults kind = null;
        for (ScoringPositions.Position position : ScoringPositions.of(doc)) {
            if (position.block().requiredPointsPerQuestion() == null || !known.add(position.blockId())) continue;
            if (source == null) {
                source = source(exam, false);
                kind = kindDefaults(exam);
            }
            ExamScoringSheet.Row row = ScoringDefaults.defaultRow(position, source.kindCode(), source.templateCode(),
                    kind);
            if (row != null) rows.add(row);
        }
        return rows.size() == sheet.rows().size() ? sheet
                : new ExamScoringSheet(sheet.source(), sheet.examRule(), sheet.scopeRules(), rows, sheet.settings());
    }

    /**
     * Biểu điểm mặc định cho cấu trúc {@code doc} của bài: theo mẫu (điểm từng nhóm của mẫu, khớp theo mã nhóm), bài
     * ôn tập theo quy tắc chung 1 điểm/câu; bài tự tạo không có mặc định. {@code docIsTemplate}: {@code doc} vừa nạp
     * từ mẫu và còn mang điểm của mẫu; ngược lại điểm lấy từ mẫu đang gắn của bài.
     */
    public ExamScoringSheet defaultsFor(Exam exam, ExamStructureDocument doc, boolean docIsTemplate) {
        ExamScoringSheet.Source source = source(exam, false);
        ScoringDefaults.KindDefaults kind = kindDefaults(exam);
        Map<String, QuestionBlock> templateBlocks = docIsTemplate ? Map.of() : templateBlocks(exam);
        List<ExamScoringSheet.Row> rows = new ArrayList<>();
        for (ScoringPositions.Position position : ScoringPositions.of(doc)) {
            QuestionBlock origin = docIsTemplate ? position.block() : templateBlocks.get(position.blockId());
            if (origin == null) continue;
            ScoringPositions.Position basis = new ScoringPositions.Position(position.part(), position.section(),
                    position.option(), position.pool(), origin, position.scoredCount(), position.unitsPerQuestion(),
                    position.structureCount());
            ExamScoringSheet.Row row = ScoringDefaults.defaultRow(basis, source.kindCode(), source.templateCode(),
                    kind);
            if (row != null) rows.add(row.withFingerprint(position.fingerprint()));
        }
        ScoringRule examRule = "REVIEW".equals(exam.getBuildMode()) ? ScoringRule.whole(BigDecimal.ONE) : null;
        ScoringSettings settings = ScoringDefaults.settingsFor(source.kindCode());
        return new ExamScoringSheet(source, examRule, List.of(), rows, settings);
    }

    /** Các nhóm của mẫu đang gắn, theo mã nhóm (bài nạp từ mẫu giữ mã nhóm của mẫu). */
    private Map<String, QuestionBlock> templateBlocks(Exam exam) {
        Map<String, QuestionBlock> blocks = new HashMap<>();
        if (exam.getTemplateCode() == null) return blocks;
        ExamTemplate template = templates.findProvenance(exam.getTemplateCode());
        if (template == null) return blocks;
        ExamStructureDocument doc = templates.templateDocument(template);
        for (ScoringPositions.Position position : ScoringPositions.of(doc)) {
            blocks.putIfAbsent(position.blockId(), position.block());
        }
        return blocks;
    }

    public void save(UUID examId, ExamScoringSheet sheet, UUID actor, Instant now) {
        ExamScoring stored = repository.findById(examId).orElse(null);
        if (stored == null) {
            repository.save(new ExamScoring(examId, mapper.valueToTree(sheet), actor, now));
        } else {
            stored.replace(mapper.valueToTree(sheet), actor, now);
            repository.save(stored);
        }
    }

    /** Bản sao của bài nhận biểu điểm của bài gốc với mã nhóm/phần/môn mới. */
    public void copy(Exam source, ExamStructureDocument sourceDoc, UUID copyId, ExamStructureDocument copyDoc,
            UUID actor, Instant now) {
        ExamScoringSheet sheet = load(source, sourceDoc);
        save(copyId, ScoringSync.remap(sheet, sourceDoc, copyDoc), actor, now);
    }

    public ExamScoringSheet read(ExamScoring stored) {
        return mapper.convertValue(stored.getSheet(), ExamScoringSheet.class);
    }

    public ExamScoringSheet.Source source(Exam exam, boolean migrated) {
        String kindCode = exam.getKindItemId() == null ? null
                : catalog.findItem(exam.getKindItemId()).map(CatalogItemView::code).orElse(null);
        String subjectCode = exam.getSubjectItemId() == null ? null
                : catalog.findItem(exam.getSubjectItemId()).map(CatalogItemView::code).orElse(null);
        return new ExamScoringSheet.Source(exam.getTemplateCode(), kindCode, exam.getScope(), exam.getPartCode(),
                subjectCode, exam.getStructureYear(), migrated ? Boolean.TRUE : null);
    }

    public ScoringDefaults.KindDefaults kindDefaults(Exam exam) {
        if (exam.getKindItemId() == null) return ScoringDefaults.KindDefaults.none();
        ExamKindProfile profile = profiles.findById(exam.getKindItemId()).orElse(null);
        return profile == null ? ScoringDefaults.KindDefaults.none()
                : ScoringDefaults.KindDefaults.of(profile.getTfScoring(), profile.getMultipleChoiceRule());
    }

    /** Dòng có khác mặc định của mẫu (nhãn "Tùy chỉnh"). */
    public static boolean differs(ExamScoringSheet.Row row, ExamScoringSheet.Row defaults) {
        if (defaults == null) return row.rule() != null;
        return !Objects.equals(row.rule(), defaults.rule()) || row.groupTotal() != null;
    }

    /** Nhãn mặc định của dòng sửa tay: quy ước luyện tập (người soạn tự khai báo). */
    public static ScoringBasis customBasis() {
        return ScoringBasis.PRACTICE;
    }
}
