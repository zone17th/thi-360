# Isolated services for the hosted Duo

Only on a disposable runner. From the repository root:

1. Set up Python 3.12, JDK 21 and Maven, and build the application with `(cd backend && ./mvnw -B -ntp -DskipTests package)`. Set `DUO_SERVICE_TOOLS=$RUNNER_TEMP/duo-service-tools` and export it. Run `python3 services/install.py "$DUO_SERVICE_TOOLS"` (substitute the checkout location of this directory). This installs native PostgreSQL 16, Redis, MinIO, Keycloak and Mailpit; Docker and nested virtualization are not needed.
2. Generate the simulator's private holder inside the device. Give the fixture only its **public DER certificate**. Never copy its private key.
3. Run `python3 services/run.py --repo "$GITHUB_WORKSPACE" --jar "$JAR" --holder "$HOLDER_DER" --run "$RUN_UUID" --locale vi --output "$RUNNER_TEMP/evidence/$RUN_UUID" -- python3 editor-capture.py`. The callback inherits `HT_A_USER`, `HT_A_PASSWORD`, `POSE_RUN`, `POSE_LOCALE`, `POSE_THEME`, `DUO_TLS_CA_DER`, `DUO_TLS_LEAF_DER`, `DUO_OWNER_ID`, `DUO_DB_IDENTITY_SHA256`, `DUO_BUCKET_IDENTITY_SHA256`, `DUO_API_ORIGIN=http://127.0.0.1:24106`, and `DUO_ISSUER=https://127.0.0.1:24842/presentation`. Install the public CA on the disposable simulator **before** logging in. The callback is responsible for confirming the signed app, owner and display. Repeat with a new UUID and `--locale en`; the service sets vi/light and en/dark.

The ordinary registration, OTP verification, mobile login and authenticated `me` lookup run against a real backend. An ordinary login must report closed intake. Only the signed app can use the enrolled TLS identity and the per-request presentation route. The fixture never exports an app private key or uploads service logs, credentials or tokens. It returns a nonzero status on any failure and writes a sanitized `service-result.json` in the output directory.

`--infra compose` is an alternate validation path on a machine with working Docker; the database and bucket are still entirely new and loopback-only. For publishing this module use only README.md, run.py, install.py, index.mjs and BucketCheck.java.
