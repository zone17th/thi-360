package vn.unicom.thi360.exam.devdata;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.Map;
import org.junit.jupiter.api.Test;
import vn.unicom.thi360.exam.domain.ExamStructureCodec;
import vn.unicom.thi360.exam.domain.ExamStructureDocument;
import vn.unicom.thi360.exam.domain.ExamStructureValidator;

/**
 * Đảm bảo thu gọn mini cho đề IRT (V-ACT) không ghi {@code part.maxPoints = 0} khi các khối không có
 * {@code requiredPointsPerQuestion}.
 */
class MiniStructureIrtTest {

    private static final ObjectMapper MAPPER = new ObjectMapper().findAndRegisterModules();

    @Test
    void preservesPartMaxPointsForIrtBlocksWithoutPerQuestionPoints() {
        ExamStructureDocument vactDoc = new ExamStructureCodec(MAPPER).read("""
                {"parts":[
                  {"id":"p1","order":1,"name":"Phần 1 · Ngôn ngữ","durationMinutes":60,"questionCount":60,"maxPoints":600,
                    "participation":{"mode":"ALL","choose":null},
                    "sections":[
                      {"id":"s1","subjectCode":"VIETNAMESE","questionCount":30,"blocks":[
                        {"id":"b1","name":"TV","questionType":"SINGLE_CHOICE","questionCount":30}
                      ]},
                      {"id":"s2","subjectCode":"ANH","questionCount":30,"blocks":[
                        {"id":"b2","name":"TA","questionType":"SINGLE_CHOICE","questionCount":30}
                      ]}
                    ]},
                  {"id":"p2","order":2,"name":"Phần 2 · Toán","durationMinutes":60,"questionCount":30,"maxPoints":300,
                    "participation":{"mode":"ALL","choose":null},
                    "sections":[
                      {"id":"s3","subjectCode":"TOAN","questionCount":30,"blocks":[
                        {"id":"b3","name":"Toán","questionType":"SINGLE_CHOICE","questionCount":30}
                      ]}
                    ]}
                ]}
                """);

        MiniStructure.Result shrunk = MiniStructure.shrink(vactDoc, Map.of());

        assertThat(shrunk.document().parts().get(0).maxPoints()).isEqualByComparingTo("600");
        assertThat(shrunk.document().parts().get(1).maxPoints()).isEqualByComparingTo("300");
        assertThat(shrunk.maxPoints()).isEqualByComparingTo("900");
        assertThatCode(() -> ExamStructureValidator.validate(shrunk.document())).doesNotThrowAnyException();
    }
}
