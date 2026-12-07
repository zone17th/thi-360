package db.migration;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.UUID;
import org.flywaydb.core.api.migration.BaseJavaMigration;
import org.flywaydb.core.api.migration.Context;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.domain.scoring.ExamScoringSheet;
import vn.unicom.thi360.exam.domain.scoring.ScoringDefaults;
import vn.unicom.thi360.exam.domain.scoring.ScoringSnapshot;

/**
 * UNI-3061: chuyển điểm đang dùng của từng bài và từng phiên bản đề sang biểu điểm riêng của nó, trước khi ngân hàng
 * câu hỏi thôi lưu điểm.
 *
 * <ul>
 *   <li>Bản nháp: nhóm có điểm mỗi câu cố định và tái tạo đủ quy tắc thì dùng quy tắc đó; nhóm còn lại giữ cách chấm
 *       theo điểm của phiên bản câu, mang nhãn "Cần xác nhận biểu điểm".</li>
 *   <li>Phiên bản đã công bố: mọi nhóm giữ đúng cách chấm cũ (điểm của phiên bản câu được giao, dự phòng điểm mỗi
 *       câu của nhóm), để đề cũ cho cùng điểm khi dùng cùng bộ đáp án.</li>
 * </ul>
 * Lượt đang làm và kết quả đã nộp không đổi: điểm tối đa của từng câu đã chép vào {@code attempt_item.points_max}.
 */
public class V202612071001__ExamScoringBackfill extends BaseJavaMigration {
    private static final ObjectMapper JSON = new ObjectMapper()
            .configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    @Override
    public void migrate(Context context) throws Exception {
        Connection connection = context.getConnection();
        migrateDrafts(connection);
        migrateVersions(connection);
    }

    private static void migrateDrafts(Connection connection) throws Exception {
        try (PreparedStatement read = connection.prepareStatement(
                "SELECT s.exam_id, s.parts::text, e.template_code, e.scope, e.part_code, e.structure_year, "
                        + "k.code AS kind_code, sub.code AS subject_code, p.tf_scoring::text AS tf, p.mc_rule "
                        + "FROM exam.exam_structure s JOIN exam.exam e ON e.id = s.exam_id "
                        + "LEFT JOIN catalog.catalog_item k ON k.id = e.kind_item_id "
                        + "LEFT JOIN catalog.catalog_item sub ON sub.id = e.subject_item_id "
                        + "LEFT JOIN exam.exam_kind_profile p ON p.exam_item_id = e.kind_item_id "
                        + "WHERE NOT EXISTS (SELECT 1 FROM exam.exam_scoring x WHERE x.exam_id = s.exam_id)");
                ResultSet rows = read.executeQuery();
                PreparedStatement insert = connection.prepareStatement(
                        "INSERT INTO exam.exam_scoring (exam_id, sheet, revision, updated_at) "
                                + "VALUES (?, CAST(? AS jsonb), 0, now())")) {
            while (rows.next()) {
                ExamStructureDocument doc = document(rows.getString(2));
                Integer year = (Integer) rows.getObject("structure_year");
                ExamScoringSheet.Source source = new ExamScoringSheet.Source(rows.getString("template_code"),
                        rows.getString("kind_code"), rows.getString("scope"), rows.getString("part_code"),
                        rows.getString("subject_code"), year, Boolean.TRUE);
                String tf = rows.getString("tf");
                ScoringDefaults.KindDefaults kind = ScoringDefaults.KindDefaults.of(
                        tf == null ? null : JSON.readTree(tf), rows.getString("mc_rule"));
                ExamScoringSheet sheet = ScoringDefaults.migratedDraft(source, doc, kind);
                insert.setObject(1, rows.getObject("exam_id", UUID.class));
                insert.setString(2, JSON.writeValueAsString(sheet));
                insert.addBatch();
            }
            insert.executeBatch();
        }
    }

    private static void migrateVersions(Connection connection) throws Exception {
        try (PreparedStatement read = connection.prepareStatement(
                "SELECT id, config::text, parts::text FROM exam.exam_version WHERE config IS NULL OR config->'scoring' IS NULL");
                ResultSet rows = read.executeQuery();
                PreparedStatement update = connection.prepareStatement(
                        "UPDATE exam.exam_version SET config = COALESCE(config, '{}'::jsonb) || jsonb_build_object('scoring', CAST(? AS jsonb)) "
                                + "WHERE id = ?")) {
            while (rows.next()) {
                String rawConfig = rows.getString(2);
                JsonNode config = rawConfig == null ? JSON.createObjectNode() : JSON.readTree(rawConfig);
                ExamStructureDocument doc = document(rows.getString(3));
                ExamScoringSheet.Source source = new ExamScoringSheet.Source(text(config, "templateCode"),
                        text(config, "kindCode"), text(config, "scope"), text(config, "partCode"), null,
                        config.hasNonNull("structureYear") ? config.get("structureYear").asInt() : null, Boolean.TRUE);
                ExamScoringSheet sheet = ScoringDefaults.migratedVersion(source, doc);
                ObjectNode snapshot = ScoringSnapshot.write(JSON, doc, sheet);
                update.setString(1, JSON.writeValueAsString(snapshot));
                update.setObject(2, rows.getObject("id", UUID.class));
                update.addBatch();
            }
            update.executeBatch();
        }
    }

    /** Cấu trúc lưu trước bản v2 là mảng các phần, chưa bọc trong {@code {"parts": [...]}}. */
    private static ExamStructureDocument document(String raw) throws Exception {
        JsonNode node = JSON.readTree(raw);
        if (node.isArray()) node = JSON.createObjectNode().set("parts", node);
        return JSON.treeToValue(node, ExamStructureDocument.class);
    }

    private static String text(JsonNode node, String field) {
        return node.hasNonNull(field) ? node.get(field).asText() : null;
    }
}
