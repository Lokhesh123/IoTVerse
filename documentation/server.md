# Server deployment

Use Linux x86-64, Docker Compose, Node.js 22+ and your existing MySQL 8.4 server. Compose starts no database container and publishes no database port.

| Host port | Bind address | Purpose |
| --- | --- | --- |
| 5011 | 0.0.0.0 | Dashboard, /admin, /api/ and /mqtt via Nginx |
| 5012 | 127.0.0.1 | Local MQTT clients |
| 5013 | 127.0.0.1 | Local MQTT WebSocket clients |

Before startup, limit port 5011 to trusted clients. The web proxy includes access to the anonymous lab broker and the compiler API uses the Docker socket. For a public hostname, set LAB_BIND=127.0.0.1 and use a protected HTTPS reverse proxy with WebSocket upgrades on /mqtt, a 300-second read timeout and a 9 MiB body limit.

## Prepare a fresh database

On the deployment host, choose an unused database name. Run this once using a MySQL administration account. If the name is taken, choose another and update DB_URL accordingly.

```sql
CREATE DATABASE iotverse CHARACTER SET utf8mb4;
```

Create a dedicated MySQL account with privileges on iotverse.* for Flyway schema changes and application reads and writes. Allow connections from the application's Docker bridge subnet. MySQL must listen on a host address reachable from that bridge. A loopback-only listener or an account limited to localhost will prevent the container from connecting. Keep port 3306 closed to the public.

Use a clean directory on the new server. Leave the previous installation, .env and classroom volume intact. No accounts or projects are copied. Flyway creates the tables and starter content at first launch.

## Configure and start

```sh
ss -ltn | grep -E ':(5011|5012|5013) '
node docker/init.mjs
nano .env
```

The initializer copies .env.example on first use and generates JWT_SECRET and ADMIN_CODE. Keep .env private. Set DB_USER and DB_PASSWORD to your MySQL account details. Single-quote passwords containing dollar signs to avoid Compose interpolation. Check these defaults before starting.

```dotenv
DB_URL=jdbc:mysql://host.docker.internal:3306/iotverse?sslMode=REQUIRED
LAB_BIND=0.0.0.0
LAB_PORT=5011
```

Compose maps host.docker.internal to the deployment host. The default connection requires MySQL TLS. Adjust the port or schema in DB_URL if needed. Existing .env files are preserved, so check all three DB settings and LAB_BIND when upgrading.

```sh
docker compose config --quiet
docker compose build worker behavior
docker compose build native-r4 native-esp qemu
docker compose up -d --build
docker compose ps
curl --retry 15 --retry-delay 4 --retry-connrefused -fsS http://127.0.0.1:5011/api/school/catalog
```

If startup fails, check `docker compose logs --tail=100 platform`. Open `http://SERVER_IP:5011` from a trusted device using the server's actual address. Register the first administrator under Account with ADMIN_CODE, then sign in at /admin. Back up .env and the external database separately.
