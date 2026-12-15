# Server deployment

Use Docker Compose on a Linux x86-64 host. Keep the existing applications on 5001–5010 running. The following are the default published TCP ports.

| Host port | Bind address | Purpose |
| --- | --- | --- |
| 5011 | 127.0.0.1 | Web app, /admin, /api/ and /mqtt through Nginx |
| 5012 | 127.0.0.1 | Local MQTT clients, forwarded to container port 1883 |
| 5013 | 127.0.0.1 | Local MQTT WebSocket clients, forwarded to container port 9001 |

MySQL, the platform and compiler API stay inside the Compose network. The browser uses the same origin for all requests. On a shared server, use a separate hostname and point the existing host reverse proxy to 127.0.0.1:5011. Preserve request paths and allow WebSocket upgrades on /mqtt. Use a read timeout of at least 300 seconds for native compilation and allow 9 MiB request bodies for library uploads. Restrict access to trusted users. The compiler controls the Docker socket and the lab broker is anonymous. Avoid public access to these endpoints.

From the project root on the server, check for listeners before starting. If any port is occupied, use a free value in .env for LAB_PORT, MQTT_PORT or MQTT_WS_PORT. An existing LAB_PORT=8088 overrides the new default. Change that value to 5011. LAB_BIND defaults to loopback.

```sh
ss -ltn | grep -E ':(5011|5012|5013) '
node docker/init.mjs
docker compose config --quiet
docker compose build worker behavior
docker compose build native-r4 native-esp qemu
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:5011/api/school/catalog
```

Allow time for the database and platform to initialize before the curl check. Use a unique Compose project name on a new server if necessary. Keep the same project name on later updates to retain its database volume. The initializer preserves existing secrets. Keep .env private. For a server migration, transfer the complete source tree including the platform, worker directories and migrations. Back up and restore the classroom database separately if you need existing accounts. Browser drafts and sessions are scoped to the original hostname and port. Export local projects before switching origins and import them on the new site.
