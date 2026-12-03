import java.net.ConnectException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.Properties;

class JdbcLoopback {
    enum Result { VERIFIED, REFUSED, WRONG_IDENTITY, UNAVAILABLE }

    public static void main(String[] args) throws Exception {
        for (var address : InetAddress.getAllByName("localhost")) {
            if (!address.isLoopbackAddress()) throw new IllegalStateException("Unexpected localhost resolution");
            System.out.println(address instanceof Inet4Address ? "resolver=IPv4" : "resolver=IPv6");
        }
        var named = query("localhost");
        var ipv4 = query("127.0.0.1");
        query("[::1]");
        System.exit(named == Result.VERIFIED ? 0 : named == Result.REFUSED && ipv4 == Result.VERIFIED ? 4 : 8);
    }

    private static Result query(String host) {
        var result = Result.UNAVAILABLE;
        var properties = new Properties();
        properties.setProperty("user", "thi360");
        properties.setProperty("password", "thi360-dev-only");
        String url = "jdbc:postgresql://" + host + ":54360/thi360?connectTimeout=3&socketTimeout=3";
        try (var db = DriverManager.getConnection(url, properties);
             var stmt = db.createStatement(); var row = stmt.executeQuery("SELECT current_database(), current_user")) {
            result = row.next() && "thi360".equals(row.getString(1)) && "thi360".equals(row.getString(2))
                ? Result.VERIFIED : Result.WRONG_IDENTITY;
        } catch (SQLException error) {
            for (Throwable cause = error; cause != null; cause = cause.getCause()) {
                if (cause instanceof ConnectException && String.valueOf(cause.getMessage()).startsWith("Connection refused")) {
                    result = Result.REFUSED;
                    break;
                }
            }
        }
        System.out.println(host + "=" + result);
        return result;
    }
}
