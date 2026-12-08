package vn.unicom.thi360.identity.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.transaction.PlatformTransactionManager;
import vn.unicom.thi360.audit.spi.AuditRecorder;
import vn.unicom.thi360.identity.api.ImportRowResponse;
import vn.unicom.thi360.identity.domain.ImportBatch;
import vn.unicom.thi360.identity.domain.ImportRow;
import vn.unicom.thi360.identity.domain.ImportRowRaw;
import vn.unicom.thi360.identity.infrastructure.ImportBatchRepository;
import vn.unicom.thi360.identity.infrastructure.ImportRowRepository;
import vn.unicom.thi360.shared.api.PageQuery;
import vn.unicom.thi360.shared.api.PageResponse;
import vn.unicom.thi360.shared.idempotency.IdempotencyService;
import vn.unicom.thi360.shared.security.CurrentUserProvider;
import vn.unicom.thi360.shared.storage.EncryptedObjectStorage;

class ImportBatchServicePasswordPreviewTest {

    private static final Instant NOW = Instant.parse("2026-12-08T04:00:00Z");

    private ImportBatchRepository batchRepository;
    private ImportRowRepository rowRepository;
    private EncryptedObjectStorage encryptedObjectStorage;
    private ImportBatchService service;

    @BeforeEach
    void setUp() {
        batchRepository = mock(ImportBatchRepository.class);
        rowRepository = mock(ImportRowRepository.class);
        encryptedObjectStorage = mock(EncryptedObjectStorage.class);
        service = new ImportBatchService(
                batchRepository,
                rowRepository,
                mock(ImportWorkbookCodec.class),
                mock(ImportRowValidationService.class),
                mock(ImportExcelSchemaHelper.class),
                encryptedObjectStorage,
                mock(IdempotencyService.class),
                mock(CurrentUserProvider.class),
                mock(AuditRecorder.class),
                mock(PlatformTransactionManager.class),
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void listBatchRows_decryptsProvidedPasswordDuringValidatedPreview_andLeavesGeneratedNull() {
        UUID batchId = UUID.randomUUID();
        ImportBatch batch = new ImportBatch(
                batchId, "src.xlsx", "students.xlsx", false, true, UUID.randomUUID(), "admin", NOW);
        batch.markValidated(2, 1, 1, NOW);

        ImportRow explicitRow = new ImportRow(
                UUID.randomUUID(),
                batchId,
                2,
                new ImportRowRaw("student05@thi360.vn", "enc:weak123", "Nguyễn Văn A", null, null, "LOP-A"),
                "student05@thi360.vn",
                null,
                "lop-a",
                null,
                false,
                List.of());
        ImportRow generatedRow = new ImportRow(
                UUID.randomUUID(),
                batchId,
                3,
                new ImportRowRaw("student06@thi360.vn", null, "Nguyễn Văn B", null, null, "LOP-A"),
                "student06@thi360.vn",
                null,
                "lop-a",
                null,
                true,
                List.of());

        when(batchRepository.findById(batchId)).thenReturn(Optional.of(batch));
        when(rowRepository.findByBatchId(eq(batchId), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(explicitRow, generatedRow)));
        when(encryptedObjectStorage.decryptText("enc:weak123")).thenReturn("weak123");

        PageResponse<ImportRowResponse> page = service.listBatchRows(
                batchId, null, PageQuery.of(0, 20, null, ImportBatchService.ALLOWED_ROW_SORT_FIELDS, null));

        assertThat(page.items()).hasSize(2);
        assertThat(page.items().get(0).password()).isEqualTo("weak123");
        assertThat(page.items().get(0).toString()).doesNotContain("weak123").contains("[REDACTED]");
        assertThat(page.items().get(1).password()).isNull();
    }

    @Test
    void listBatchRows_omitsPasswordOnceBatchIsConfirmed() {
        UUID batchId = UUID.randomUUID();
        ImportBatch batch = new ImportBatch(
                batchId, "src.xlsx", "students.xlsx", false, false, UUID.randomUUID(), "admin", NOW);
        batch.markValidated(1, 1, 0, NOW);
        batch.markConfirmed("idem-1", UUID.randomUUID(), "admin", NOW);

        ImportRow explicitRow = new ImportRow(
                UUID.randomUUID(),
                batchId,
                2,
                new ImportRowRaw("student05@thi360.vn", "enc:Secret@123", "Nguyễn Văn A", null, null, "LOP-A"),
                "student05@thi360.vn",
                null,
                "lop-a",
                null,
                false,
                List.of());

        when(batchRepository.findById(batchId)).thenReturn(Optional.of(batch));
        when(rowRepository.findByBatchId(eq(batchId), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(explicitRow)));

        PageResponse<ImportRowResponse> page = service.listBatchRows(
                batchId, null, PageQuery.of(0, 20, null, ImportBatchService.ALLOWED_ROW_SORT_FIELDS, null));

        assertThat(page.items()).hasSize(1);
        assertThat(page.items().get(0).password()).isNull();
    }
}
