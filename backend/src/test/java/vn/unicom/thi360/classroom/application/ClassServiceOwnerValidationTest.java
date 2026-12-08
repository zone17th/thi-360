package vn.unicom.thi360.classroom.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import vn.unicom.thi360.audit.spi.AuditRecorder;
import vn.unicom.thi360.classroom.api.ClassDetailResponse;
import vn.unicom.thi360.classroom.api.CreateClassRequest;
import vn.unicom.thi360.classroom.api.UpdateClassRequest;
import vn.unicom.thi360.classroom.domain.ClassRoom;
import vn.unicom.thi360.classroom.domain.ClassStatus;
import vn.unicom.thi360.classroom.infrastructure.ClassMemberHistoryRepository;
import vn.unicom.thi360.classroom.infrastructure.ClassMemberRepository;
import vn.unicom.thi360.classroom.infrastructure.ClassRoomRepository;
import vn.unicom.thi360.identity.spi.UserDirectory;
import vn.unicom.thi360.shared.api.NotFoundException;
import vn.unicom.thi360.shared.api.ValidationException;
import vn.unicom.thi360.shared.security.Access;
import vn.unicom.thi360.shared.security.CurrentUser;
import vn.unicom.thi360.shared.security.CurrentUserProvider;
import vn.unicom.thi360.shared.security.PermissionSet;
import vn.unicom.thi360.shared.security.Realm;

class ClassServiceOwnerValidationTest {

    private static final Instant NOW = Instant.parse("2026-12-08T04:00:00Z");

    private ClassRoomRepository classRoomRepository;
    private UserDirectory userDirectory;
    private ClassService classService;

    @BeforeEach
    void setUp() {
        classRoomRepository = mock(ClassRoomRepository.class);
        ClassMemberRepository memberRepository = mock(ClassMemberRepository.class);
        ClassMemberHistoryRepository historyRepository = mock(ClassMemberHistoryRepository.class);
        userDirectory = mock(UserDirectory.class);
        ClassMemberLock memberLock = mock(ClassMemberLock.class);
        CurrentUserProvider currentUserProvider = mock(CurrentUserProvider.class);
        AuditRecorder auditRecorder = mock(AuditRecorder.class);
        JdbcTemplate jdbcTemplate = mock(JdbcTemplate.class);

        when(currentUserProvider.requireCurrentUser())
                .thenReturn(new CurrentUser(
                        UUID.randomUUID(), "sys.admin", Realm.APP, Access.MANAGE, PermissionSet.all()));
        when(classRoomRepository.existsByCodeNormalizedAndDeletedAtIsNull(any())).thenReturn(false);
        when(classRoomRepository.saveAndFlush(any(ClassRoom.class)))
                .thenAnswer(inv -> inv.getArgument(0));
        when(jdbcTemplate.queryForObject(any(String.class), org.mockito.ArgumentMatchers.eq(Long.class), any()))
                .thenReturn(0L);

        classService = new ClassService(
                classRoomRepository,
                memberRepository,
                historyRepository,
                userDirectory,
                memberLock,
                currentUserProvider,
                auditRecorder,
                jdbcTemplate,
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void createClass_rejectsStudentOwnerWithClassOwnerRequiresManage() {
        UUID studentId = UUID.randomUUID();
        when(userDirectory.findDetailById(studentId))
                .thenReturn(Optional.of(new UserDirectory.UserDetailSummary(
                        studentId, "U000010", "student01", "Học viên 01", null, null, "ACTIVE", false, false)));
        when(userDirectory.hasManageAccess(studentId)).thenReturn(false);

        CreateClassRequest req = new CreateClassRequest("LOP-STU", "Lớp thử", null, studentId, ClassStatus.ACTIVE);

        assertThatThrownBy(() -> classService.createClass(req))
                .isInstanceOf(ValidationException.class)
                .satisfies(ex -> {
                    ValidationException ve = (ValidationException) ex;
                    assertThat(ve.getCode()).isEqualTo("CLASS_OWNER_REQUIRES_MANAGE");
                    assertThat(ve.getFieldErrors()).hasSize(1);
                    assertThat(ve.getFieldErrors().getFirst().field()).isEqualTo("ownerUserId");
                    assertThat(ve.getFieldErrors().getFirst().code()).isEqualTo("CLASS_OWNER_REQUIRES_MANAGE");
                });
    }

    @Test
    void updateClass_rejectsStudentOwnerWithClassOwnerRequiresManage() {
        UUID classId = UUID.randomUUID();
        UUID studentId = UUID.randomUUID();
        ClassRoom existing = new ClassRoom(
                classId, "LOP-A", "Lớp A", null, null, ClassStatus.ACTIVE, NOW, UUID.randomUUID());
        when(classRoomRepository.findByIdAndDeletedAtIsNullForUpdate(classId)).thenReturn(Optional.of(existing));
        when(userDirectory.findDetailById(studentId))
                .thenReturn(Optional.of(new UserDirectory.UserDetailSummary(
                        studentId, "U000011", "student02", "Học viên 02", null, null, "ACTIVE", false, false)));
        when(userDirectory.hasManageAccess(studentId)).thenReturn(false);

        UpdateClassRequest req = new UpdateClassRequest(null, null, null, studentId, null, existing.getVersion());

        assertThatThrownBy(() -> classService.updateClass(classId, req))
                .isInstanceOf(ValidationException.class)
                .satisfies(ex -> {
                    ValidationException ve = (ValidationException) ex;
                    assertThat(ve.getCode()).isEqualTo("CLASS_OWNER_REQUIRES_MANAGE");
                    assertThat(ve.getFieldErrors().getFirst().field()).isEqualTo("ownerUserId");
                });
    }

    @Test
    void createClass_acceptsActiveManageUserAsOwner() {
        UUID staffId = UUID.randomUUID();
        when(userDirectory.findDetailById(staffId))
                .thenReturn(Optional.of(new UserDirectory.UserDetailSummary(
                        staffId, "U000001", "ops.admin", "Vận hành CSKH", null, null, "ACTIVE", false, false)));
        when(userDirectory.hasManageAccess(staffId)).thenReturn(true);
        when(userDirectory.findById(staffId))
                .thenReturn(Optional.of(new UserDirectory.UserSummary(staffId, "ops.admin", "Vận hành CSKH", false)));

        ClassDetailResponse created = classService.createClass(
                new CreateClassRequest("LOP-STAFF", "Lớp vận hành", null, staffId, ClassStatus.ACTIVE));

        assertThat(created.ownerUserId()).isEqualTo(staffId);
        assertThat(created.ownerUsername()).isEqualTo("ops.admin");
    }

    @Test
    void createClass_rejectsInactiveOwnerWithNotFound() {
        UUID inactiveId = UUID.randomUUID();
        when(userDirectory.findDetailById(inactiveId))
                .thenReturn(Optional.of(new UserDirectory.UserDetailSummary(
                        inactiveId, "U000002", "old.ops", "Old Ops", null, null, "INACTIVE", false, false)));

        CreateClassRequest req = new CreateClassRequest("LOP-INA", "Lớp cũ", null, inactiveId, ClassStatus.ACTIVE);

        assertThatThrownBy(() -> classService.createClass(req))
                .isInstanceOf(NotFoundException.class);
    }
}
