package vn.unicom.thi360.catalog.spi;

import java.util.function.Supplier;

/**
 * Một lượt việc đọc lại danh mục nhiều lần (một lượt kiểm bài): trong {@link #call}, mỗi lời đọc {@link CatalogLookup}
 * trên luồng đang chạy chỉ chạm cơ sở dữ liệu ở lần đầu với mỗi bộ đối số, các lần sau dùng lại kết quả đó.
 * {@link CatalogLookup#revision()} luôn đọc mới. Lượt lồng trong lượt khác dùng chung kết quả của lượt ngoài.
 */
public interface CatalogReadScope {

    <T> T call(Supplier<T> work);
}
