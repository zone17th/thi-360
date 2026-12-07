package vn.unicom.thi360.reporting.query;

import java.util.List;
import java.util.UUID;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.unicom.thi360.identity.spi.Permissions;
import vn.unicom.thi360.shared.api.ApiError;
import vn.unicom.thi360.shared.security.RequirePermission;
import vn.unicom.thi360.shared.web.TraceIdFilter;

@RestController
@RequestMapping("/api/v1/admin/reports")
public class ReportController {
    private final AppliedReports reports;
    ReportController(AppliedReports reports) { this.reports = reports; }

    @io.swagger.v3.oas.annotations.media.Schema(name="ApplyReportSnapshot")
    public record Apply(Integer filterVersion, ReportFilter filter, Boolean orderDetails) {
        @com.fasterxml.jackson.annotation.JsonAnySetter
        public void unknown(String key, Object value) { throw ReportFilter.invalid(); }
    }

    @GetMapping("/dictionary")
    @RequirePermission(Permissions.REPORT_VIEW)
    @io.swagger.v3.oas.annotations.Operation(operationId="getReportMetricDictionary")
    public List<ReportDictionary.Definition> dictionary() { return reports.dictionary(); }

    @PostMapping("/snapshots")
    @RequirePermission(Permissions.REPORT_VIEW)
    @io.swagger.v3.oas.annotations.Operation(operationId="applyReportSnapshot")
    public ReportSnapshotReader.Summary apply(@RequestBody Apply request) {
        if (!Integer.valueOf(1).equals(request.filterVersion())) throw ReportFilter.invalid();
        return reports.apply(request.filter(),Boolean.TRUE.equals(request.orderDetails()));
    }

    @GetMapping("/snapshots/{id}")
    @RequirePermission(Permissions.REPORT_VIEW)
    @io.swagger.v3.oas.annotations.Operation(operationId="getReportSnapshot")
    public ReportSnapshotReader.Summary summary(@PathVariable UUID id) { return reports.summary(id); }

    @GetMapping("/snapshots/{id}/details")
    @RequirePermission(Permissions.REPORT_VIEW)
    @io.swagger.v3.oas.annotations.Operation(operationId="getReportSnapshotDetails")
    public ReportSnapshotReader.Page details(@PathVariable UUID id, @RequestParam String metric,
            @RequestParam(required=false) UUID cursor, @io.swagger.v3.oas.annotations.Parameter(schema = @io.swagger.v3.oas.annotations.media.Schema(implementation = Integer.class, type = "integer", format = "int32", defaultValue = "50", minimum = "1", maximum = "200")) @RequestParam(defaultValue="50") int size) {
        return reports.details(id,metric,cursor,size);
    }

    @ExceptionHandler(ReportSnapshotExpiredException.class)
    public ResponseEntity<ApiError> expired(HttpServletRequest request) {
        return ResponseEntity.status(410).body(ApiError.of("REPORT_SNAPSHOT_EXPIRED",
                "Mốc dữ liệu đã hết hiệu lực. Vui lòng lập lại báo cáo.",
                (String) request.getAttribute(TraceIdFilter.TRACE_ID_ATTRIBUTE)));
    }
}
