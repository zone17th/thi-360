package vn.unicom.thi360.reporting.query;

import io.swagger.v3.oas.annotations.Operation;
import jakarta.servlet.http.HttpServletRequest;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.unicom.thi360.identity.spi.Permissions;
import vn.unicom.thi360.shared.api.ApiError;
import vn.unicom.thi360.shared.security.RequirePermission;
import vn.unicom.thi360.shared.web.TraceIdFilter;

@RestController
@RequestMapping("/api/v1/admin/reports/snapshots")
class TicketReportController {
    private final SavedTicketReports tickets;
    TicketReportController(SavedTicketReports tickets){this.tickets=tickets;}
    @io.swagger.v3.oas.annotations.media.Schema(name="ApplyTicketReport")
    record Apply(Integer filterVersion,ReportFilter filter,SavedTicketReports.Cell cell){
        @com.fasterxml.jackson.annotation.JsonAnySetter public void unknown(String key,Object value){throw ReportFilter.invalid();}
    }
    @PostMapping("/tickets") @RequirePermission(Permissions.REPORT_VIEW)
    @Operation(operationId="applySupportTicketReport")
    public ReportSnapshotReader.Summary apply(@RequestBody Apply request){
        if(!Integer.valueOf(1).equals(request.filterVersion()))throw ReportFilter.invalid();
        return tickets.apply(request.filter(),request.cell());
    }
    @GetMapping("/{id}/tickets") @RequirePermission(Permissions.REPORT_VIEW)
    @Operation(operationId="readSavedSupportTicketPage")
    public SavedTicketReports.Page read(@PathVariable UUID id,@RequestParam(required=false) UUID cursor,
                                         @io.swagger.v3.oas.annotations.Parameter(schema = @io.swagger.v3.oas.annotations.media.Schema(implementation = Integer.class, type = "integer", format = "int32", defaultValue = "50", minimum = "1", maximum = "200")) @RequestParam(defaultValue="50") int size){return tickets.read(id,cursor,size);}
    @ExceptionHandler(ReportSnapshotExpiredException.class)
    ResponseEntity<ApiError> expired(HttpServletRequest request){
        return ResponseEntity.status(410).body(ApiError.of("REPORT_SNAPSHOT_EXPIRED","Original report evidence unavailable.",
                (String)request.getAttribute(TraceIdFilter.TRACE_ID_ATTRIBUTE)));
    }
}
