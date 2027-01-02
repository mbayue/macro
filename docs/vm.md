# Production VMs

Macro runs on two AWS Lightsail instances in Singapore (`ap-southeast-1`). Only the Macro host is behind Cloudflare. The demo target is reached directly, so Cloudflare does not throttle load tests.

| VM | Instance name | Hostname | Purpose |
| --- | --- | --- | --- |
| Macro host | `macro` | `macro.my.id` | Bun API and UI, Caddy, Docker socket proxy, egress proxy, gVisor k6 sandboxes |
| Demo target | `yue-demo` | `yue.macro.my.id`, `api.yue.macro.my.id` | YUE demo shop that load tests hit |

The Macro host IP is not stored in the repo. It lives in `MACRO_VM_IP` in the local `.env` and is used by `scripts/deploy.ps1`.

## Macro host (`macro`)

OS: Ubuntu 24.04. Code lives in `/opt/macro`. Run data lives in `/var/lib/macro`.

### Services

Defined in [`deploy/macro/docker-compose.yml`](../deploy/macro/docker-compose.yml). Compose project name: `macro`.

| Container | Role | Exposure |
| --- | --- | --- |
| `macro-caddy` | TLS termination, reverse proxy to the API, SSE-safe (no buffering) | Host ports 80 and 443 |
| `macro-api` | Bun API, planner, policy gate, run controller, static UI | Internal port 3000 only |
| `macro-socket-proxy` | Only container that mounts `docker.sock`; allows container, network, image and info calls, answers 403 for the rest | Internal `socket_net` only |
| `macro-proxy-build` | Build-only: produces the `macro-proxy:latest` image that the API starts per run, then exits | None |

Each run also starts short-lived containers: a k6 sandbox under gVisor (`runsc`) on a per-run internal network, and an egress proxy that allows only `CONNECT host:443` to the allowlisted target.

`macro-api` has a healthcheck on `/healthz`, drops all capabilities except `CHOWN`, and uses public DNS (1.1.1.1, 8.8.8.8) so origin TXT verification does not hit stale negative caches.

### TLS and edge

- Cloudflare SSL mode is Full (strict). Caddy uses a Cloudflare Origin CA certificate at `/etc/macro/tls/origin.pem` and `origin.key`. ACME is off.
- [`Caddyfile`](../deploy/macro/Caddyfile): `macro.my.id` is proxied to `macro-api:3000`. Any other Host or direct-IP HTTPS gets `421`. Plain HTTP redirects `macro.my.id` to HTTPS and refuses the rest.
- Firewall: [`lightsail-firewall.sh`](../deploy/macro/lightsail-firewall.sh) opens 80 and 443 to Cloudflare IP ranges only, so `CF-Connecting-IP` cannot be spoofed. Port 22 is open to `SSH_ALLOW_CIDR` (default `0.0.0.0/0`, key-only SSH). Lightsail filters inbound traffic only. Sandbox outbound control is the egress proxy ([`proxy/proxy.ts`](../proxy/proxy.ts)).

The script needs `curl` and `jq`. Applying the rules also needs AWS CLI v2 with credentials for the Lightsail account; `--dry-run` only prints them.

```bash
bash deploy/macro/lightsail-firewall.sh --dry-run
bash deploy/macro/lightsail-firewall.sh
```

`vultr-firewall.sh` is the older script from the earlier Vultr host.

### First-time setup

Install [Docker Engine with the Compose plugin](https://docs.docker.com/engine/install/ubuntu/) first: `install-gvisor.sh` stops if Docker is missing.

```bash
git clone https://github.com/mbayue/macro.git /opt/macro && cd /opt/macro
sudo bash deploy/macro/install-gvisor.sh
cp .env.example .env && chmod 600 .env   # fill secrets
# Cloudflare Origin CA cert/key to /etc/macro/tls/origin.pem and origin.key
# Apply the firewall now, before the next command opens ports 80 and 443 (see TLS and edge)
docker compose -f deploy/macro/docker-compose.yml up -d --build
curl https://macro.my.id/healthz         # {"ok":true}
```

The firewall commands are in [TLS and edge](#tls-and-edge). They can run from any machine with AWS access, such as the owner's PC.

See the README configuration table and [`.env.example`](../.env.example) for settings. `K6_IMAGE` must be pinned with `@sha256:`.

> [!IMPORTANT]
> If Docker, gVisor or the proxy image is missing, the API still starts but refuses runs. Check `GET /api/config`.

### Deploying

Production deploys are done from the owner's PC with [`scripts/deploy.ps1`](../scripts/deploy.ps1), and only after the owner says "ship". It stops on the first failure:

1. Check the checkout is a clean `main`.
2. `git push origin main` and confirm GitHub has the local HEAD.
3. Over SSH (`root@$MACRO_VM_IP`, key `~/.ssh/id_ed25519`): `git pull --ff-only` in `/opt/macro` and confirm the same commit.
4. Rebuild `macro-api` and wait for healthy. A failed build leaves the old container running.
5. Purge the Cloudflare cache.
6. Fetch a path and check it contains a string only the new code has.

```powershell
./scripts/deploy.ps1 -Expect 'some new text'
./scripts/deploy.ps1 -Expect 'Privacy policy' -VerifyPath '/privacy'
```

### Operations

```bash
cd /opt/macro
docker compose -f deploy/macro/docker-compose.yml ps
docker compose -f deploy/macro/docker-compose.yml logs -f macro-api
docker compose -f deploy/macro/docker-compose.yml up -d --build macro-api
curl https://macro.my.id/healthz
```

Orphaned sandbox containers and networks are swept when the API starts.

## Demo target (`yue-demo`)

Files in [`deploy/yue-demo/`](../deploy/yue-demo/). Code lives in `/opt/yue`. Both hostnames are DNS-only records that point straight at this VM, and Caddy gets its certificates from Let's Encrypt. `lightsail-firewall.sh` refuses to run against it, because Cloudflare-only rules would block the load tests.

| File | Purpose |
| --- | --- |
| `docker-compose.override.yml` | Merged over YUE's base compose. Clears every `ports:` entry except Caddy (Docker-published ports bypass ufw). Needs Compose 2.24 or later for `!reset` |
| `Caddyfile` | Serves the shop and API hostnames |
| `yue.env.template` | Environment variable template for `/opt/yue/.env` |
| `rate-limit-allowlist.patch` | Lets the Macro host IP bypass YUE rate limiting so load tests measure the shop and not the limiter |
| `seed-products.sql`, `cleanup-orders.sql` | Seed the catalog and clean up test orders |

Smoke checks: [`deploy/check.sh`](../deploy/check.sh), run with `bash`. Set `YUE_IP` to the demo VM IP; the Macro IP comes from `MACRO_VM_IP` in `.env`. Use `--from-macro` to run the 200-request burst on the Macro host and require zero `429`. Use `--no-ssh` to skip SSH-based checks. For the YUE `.env` it prints variable names and counts, never values. The rest of the output includes the server IPs, so do not paste it in public.

## Secrets

Never commit `.env`, TLS keys or SSH keys. On the host, `.env` is mode `600` and is injected only into `macro-api`.
