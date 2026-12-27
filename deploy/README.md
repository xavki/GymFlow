# Deploying GymFlow on your VM

Architecture: the app stores everything on the phone (Room) and syncs with **your** server.

```
Phone (Room) ──HTTPS──▶ Caddy ──▶ Ktor server ──▶ PostgreSQL
Browser (dashboard) ──▶   │       (also serves the web dashboard)
```

- **Login:** still uses Firebase Auth (free). The server checks Google's signature on the token;
  it needs no Firebase key.
- **Data:** only in your PostgreSQL. Firestore no longer receives data from the app.
- **Web dashboard:** `https://YOUR_DOMAIN`, linked with a code given by the app (read-only).

## Requirements

- A VM with Ubuntu and **at least 2 GB of RAM to build the image** (with 1 GB, add swap; see below).
  Oracle's free Ampere A1 (ARM) works: all images have an arm64 version.
- A domain pointing to the VM's public IP. Free option: create a subdomain at [duckdns.org](https://www.duckdns.org).
- Ports 80 and 443 free on the VM. If you already have another proxy (for n8n, for example), see the section at the end.

## Steps

1. **Open ports 80 and 443.**
   - Oracle Cloud: *Networking → Virtual Cloud Networks → your VCN → Security Lists → Add Ingress Rules*,
     source `0.0.0.0/0`, TCP, ports `80` and `443`.
   - Inside the VM, Oracle's Ubuntu images ship their own firewall:
     ```bash
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
     sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
     sudo netfilter-persistent save
     ```
2. **Install Docker:**
   ```bash
   curl -fsSL https://get.docker.com | sudo sh
   sudo usermod -aG docker $USER   # close and reopen the SSH session
   ```
3. **Download the code and configure:**
   ```bash
   git clone https://github.com/xavki/App-de-gym.git && cd App-de-gym/deploy
   cp .env.example .env && nano .env      # DOMAIN, DB_PASSWORD, FIREBASE_PROJECT_ID
   ```
4. **Start** (the first build takes a few minutes):
   ```bash
   docker compose up -d --build
   curl https://YOUR_DOMAIN/health           # → {"status":"ok","app":"gymflow"}
   ```
5. **In the app:** *Profile → Sync → Server* → `https://YOUR_DOMAIN` → *Sync*.
   For the dashboard: *Link web panel*, open `https://YOUR_DOMAIN` on your computer and type the code.
6. **Backups:** `crontab -e` and add `0 4 * * * /home/ubuntu/App-de-gym/deploy/backup.sh`.
   Each backup is `backups/gymflow-DATE-TIME.sql.gz`; if `pg_dump` or `gzip` fail or the dump is
   incomplete, the script exits with an error, leaves no file and does not delete earlier ones
   (tests without Docker: `bash deploy/test/backup_test.sh`).
   Restore: `gunzip -c backups/gymflow-DATE-TIME.sql.gz | docker compose exec -T db psql -U gymflow gymflow`.

## Sync protocol v2 (important when updating)

The version with import and multi-device sync adds the migration `V4__sync_revisions.sql` (a `rev` column in `records`;
existing rows become revision 1) and changes the write rules: **the phone's date no longer wins**; each change declares the
server revision it is based on (`baseRev`) and, if it does not match and the content differs, the server returns a *conflict*
without overwriting anything. Resending the same change is idempotent.

Before updating the server: make a backup (`deploy/backup.sh`) and check that you can restore it. After updating, each phone
must go through *Profile → Sync → Review onboarding* (read-only preview, recoverable copy and confirmation). An older app
without `baseRev` can only create new rows; its edits to existing rows are treated as conflicts, never as overwrites.

## Updating

```bash
cd App-de-gym && git pull && cd deploy && docker compose up -d --build
```

Database migrations are applied automatically when the server starts.

## Releasing the nutrition module (migrations V2 and V3)

They only add tables (`nutrition_*`); they do not touch `users`, `records`, `pairing_codes` or `panel_tokens`,
and the Android app does not change. They are applied automatically when the new server starts (each in its own transaction).

1. **Save the current image** so you can go back without rebuilding: `docker tag deploy-server:latest deploy-server:pre-nutricion`
2. **Verified backup** (with `pipefail`: if `pg_dump` fails, the command fails):
   ```bash
   bash -c 'set -euo pipefail; F=backups/pre-nutricion-$(date +%F-%H%M).sql.gz
     docker compose exec -T db pg_dump -U gymflow gymflow | gzip > "$F"
     gzip -t "$F" && zcat "$F" | tail -n 5 | grep -q "dump complete" && ls -lh "$F"'
   ```
3. **Build without stopping anything:** `git pull && docker compose build server`
4. **Start the new one:** `docker compose up -d server` and `docker compose logs -f server` (it should
   apply 2 and 3 and end up listening).
5. **Check:** `/health`, sync from the app and open the Nutrition tab.

**Rolling back (from least to most drastic):**
- *Server only (preferred, does not touch data):*
  `docker tag deploy-server:pre-nutricion deploy-server:latest && docker compose up -d --no-build --force-recreate server`.
  It starts even though the database has V2/V3 (Flyway ignores "future" migrations); the nutrition tables stay unused.
- *Also remove nutrition from the database* (loses only the nutrition entries):
  ```sql
  DROP TABLE nutrition_goal_history, nutrition_logs, nutrition_goals, nutrition_meals;
  DELETE FROM flyway_schema_history WHERE version IN ('2', '3');
  ```
- *Restore the full backup* (last resort: loses what was synced after the backup; first make
  another backup of the current state).

## VM with 1 GB of RAM

Building the image (Gradle + npm) needs more memory. Add 2 GB of swap:

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## If ports 80/443 are already taken

If another service (n8n, nginx…) already uses those ports, remove the `caddy` service from `docker-compose.yml`,
publish the server on localhost only (`ports: ["127.0.0.1:8081:8080"]`) and add a site in your current
proxy pointing to `http://127.0.0.1:8081`.

## Testing locally (without a VM)

```bash
cd server && ./gradlew test       # server tests with embedded PostgreSQL
cd server && ./gradlew runDev     # development server at http://localhost:8080
```

`runDev` uses embedded PostgreSQL and test keys, not Firebase's. It only accepts tokens from
`/dev/token` and is used by the end-to-end tests (`app/src/androidTest/.../EndToEndTest.kt`).
The emulator sees it at `http://10.0.2.2:8080`; that address without HTTPS is only allowed in debug builds.
