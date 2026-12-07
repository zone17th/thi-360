package vn.unicom.thi360.commerce.refund.application;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import vn.unicom.thi360.commerce.ledgerfeed.JdbcCommerceLedgerFeed;
import vn.unicom.thi360.commerce.ledgerfeed.spi.CommerceLedgerFeed.MoneyCursor;
import vn.unicom.thi360.reporting.ledger.CashLedgerImporter;
import vn.unicom.thi360.reporting.ledger.LedgerSourceReader;
import java.util.List;

/** Test driver for the candidate's production importer on an isolated, migrated database. */
public final class ReplayProbe {
    public static void main(String[] args) {
        if (args.length != 1 || !(args[0].equals("interrupt") || args[0].equals("replay")))
            throw new IllegalArgumentException("Expected interrupt or replay");
        var ds = new DriverManagerDataSource("jdbc:postgresql://pg:5432/source", "roll_replay",
                System.getenv("ROLL_REPLAY_PASSWORD"));
        var db = new JdbcTemplate(ds);
        var reader = new LedgerSourceReader(new JdbcCommerceLedgerFeed(db)) {
            @Override public List<MoneyInput> moneyAfter(MoneyCursor cursor, int size) {
                if (args[0].equals("interrupt")) {
                    // In the same transaction the first history row has been written; the cursor has not.
                    var n = db.queryForObject("select count(*) from reporting.cash_order_history where history_id="
                            + "'10800000-0000-4000-8000-000000000008'", Long.class);
                    if (n == null || n != 1) throw new IllegalStateException("No uncommitted fixture history");
                    Runtime.getRuntime().halt(75);
                }
                return super.moneyAfter(cursor,size);
            }
        };
        new CashLedgerImporter(db,new DataSourceTransactionManager(ds),reader,
                new CashMovementDisplayReader(JdbcClient.create(db))).reconcile();
    }
}
