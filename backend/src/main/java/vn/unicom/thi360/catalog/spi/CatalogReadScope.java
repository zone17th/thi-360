package vn.unicom.thi360.catalog.spi;

import java.util.function.Supplier;

/**
 * Một lượt việc đọc lại danh mục nhiều lần (một pha của lượt kiểm bài): trong {@link #call}, trên luồng đang chạy, mỗi lời
 * {@link CatalogLookup#listGroupItems}, {@link CatalogLookup#listActiveGroupItems},
 * {@link CatalogLookup#listCurrentCombinations}, {@link CatalogLookup#findItem}, {@link CatalogLookup#findActiveItem}
 * chỉ chạm cơ sở dữ liệu ở lần đầu với mỗi bộ đối số, các lần sau dùng lại kết quả đó. Các lời đọc khác, kể cả
 * {@link CatalogLookup#revision()}, luôn đọc mới. Lượt lồng trong lượt khác dùng chung kết quả của lượt ngoài. Kết quả
 * không theo kịp thay đổi danh mục được commit trong lượt, nên một lượt không bao một giao dịch cần thấy thay đổi đó.
 */
public interface CatalogReadScope {

    <T> T call(Supplier<T> work);
}
