package vn.unicom.thi360.reporting.query;

import java.util.UUID;
import jakarta.servlet.http.HttpServletRequest;
import io.swagger.v3.oas.annotations.Operation;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import vn.unicom.thi360.identity.spi.Permissions;
import vn.unicom.thi360.shared.api.ApiError;
import vn.unicom.thi360.shared.security.RequirePermission;
import vn.unicom.thi360.shared.web.TraceIdFilter;

@RestController
@RequestMapping("/api/v1/admin/reports/snapshots")
class CashSourceReportController {
    private final SavedCashSourceFields fields;
    CashSourceReportController(SavedCashSourceFields fields){this.fields=fields;}
    @io.swagger.v3.oas.annotations.media.Schema(name="ApplyCashSourceReport")
    record Apply(Integer filterVersion,ReportFilter filter){
        @com.fasterxml.jackson.annotation.JsonAnySetter public void unknown(String key,Object value){throw ReportFilter.invalid();}
    }
    @PostMapping("/cash-source-fields") @RequirePermission(Permissions.REPORT_VIEW)
    @Operation(operationId="applyCommerceSourceFieldReport")
    public SavedCashSourceFields.Page apply(@RequestBody Apply request,@io.swagger.v3.oas.annotations.Parameter(schema = @io.swagger.v3.oas.annotations.media.Schema(implementation = Integer.class, type = "integer", format = "int32", defaultValue = "50", minimum = "1", maximum = "200")) @RequestParam(defaultValue="50") int size){
        if(!Integer.valueOf(1).equals(request.filterVersion()))throw ReportFilter.invalid();return fields.apply(request.filter(),size);
    }
    @GetMapping("/{id}/cash-source-fields") @RequirePermission(Permissions.REPORT_VIEW)
    @Operation(operationId="readSavedCommerceSourceFields")
    public SavedCashSourceFields.Page read(@PathVariable UUID id,@RequestParam(required=false) UUID cursor,@io.swagger.v3.oas.annotations.Parameter(schema = @io.swagger.v3.oas.annotations.media.Schema(implementation = Integer.class, type = "integer", format = "int32", defaultValue = "50", minimum = "1", maximum = "200")) @RequestParam(defaultValue="50") int size){
        return fields.read(id,cursor,size);
    }
    @ExceptionHandler(ReportSnapshotExpiredException.class)
    ResponseEntity<ApiError> expired(HttpServletRequest request){return ResponseEntity.status(410).body(ApiError.of("REPORT_SNAPSHOT_EXPIRED",
            "Original source fields unavailable.",(String)request.getAttribute(TraceIdFilter.TRACE_ID_ATTRIBUTE)));}
}
