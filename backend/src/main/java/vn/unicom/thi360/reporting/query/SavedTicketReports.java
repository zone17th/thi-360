package vn.unicom.thi360.reporting.query;
import java.time.LocalDate;
import java.util.*;
import vn.unicom.thi360.identity.spi.OperationsAccess.ExportGrant;

/** Server-issued only. No browser or CSV input may supply Binding, scope, owner or source positions. */
public interface SavedTicketReports {
    enum Cell { RECEIVED, RESOLVED }
    record Binding(UUID snapshotId,Cell cell,ExportGrant grant) {}
    @io.swagger.v3.oas.annotations.media.Schema(name="ReportTicketRow")
    record Row(Cell metric, LocalDate businessDate) {}
    @io.swagger.v3.oas.annotations.media.Schema(name="ReportTicketPage")
    record Page(UUID snapshotId,List<Row> items,int total,UUID nextCursor) { public Page {items=List.copyOf(items);} }
    ReportSnapshotReader.Summary apply(ReportFilter filter, Cell cell);
    Page read(UUID snapshotId,UUID cursor,int size);
    Binding prepare(UUID snapshotId);
    Page page(Binding original,UUID cursor,int size);
    ExportCut requireReady(Binding original);
    void requireDownload(Binding original);
}
