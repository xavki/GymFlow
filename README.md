# GymFlow

Free, **offline-first** and **self-hosted** strength training app (no subscription): everything stays on your phone and, if you want, on your own server.

## Download

[Download the latest APK](https://github.com/xavki/App-de-gym/releases/latest)

## Screenshots

| Home | Routines | Progress | Profile |
|---|---|---|---|
| <img src="docs/screenshots/inicio.png" width="200"> | <img src="docs/screenshots/rutinas.png" width="200"> | <img src="docs/screenshots/progreso.png" width="200"> | <img src="docs/screenshots/perfil.png" width="200"> |

<!-- TODO: web dashboard screenshot -->

## Features

### Android app
- **Routines**: workout templates with exercises and sets.
- **Active workout** with a configurable rest timer (sound + vibration, also in the background).
- **In-progress workout recovery**: if the app closes or the process dies halfway, the workout is recovered on reopening, without duplicating it.
- **History** of completed workouts.
- **Personal records (PR)** and **estimated 1RM** (Brzycki formula) per exercise.
- **Muscle map**: which muscle groups you have trained in the last few days, with original illustrations.
- **Body measurements** (weight and others) over time.
- **Scheduled routine calendar** with notifications/reminders.
- **Data export and import** (your own copy in JSON/CSV; import with preview that never overwrites existing data).
- **Share a workout** as a card/text.
- **Multi-device sync** with your own server (optional): several phones on the same account keep the same data.
- **Link the web dashboard** from the app with a one-time code.
- Sign-in with **Firebase Auth** (Google / email).
- App and exercise catalog in **English or Spanish**: it follows the phone language and can be changed in Settings.
- Nutrition **does not exist in the app**: it is managed only from the web dashboard.

### Web dashboard
- **Summary**, **Workouts**, **Routines** and **Statistics** (by exercise and by body measurements) of the user's data.
- **Nutrition** (meals, macros and goals): available only when the dashboard is linked to a server (read and write).
- It can show data from three sources: a file exported from the app, a local demo, or a live linked server.
- Linking with a one-time code generated in the app (read-only token, except for nutrition).
- Available in English and Spanish (follows the browser language, with a switch).

## Architecture

```mermaid
flowchart LR
    App["Android app (Room, local source)"] <--> Server["Ktor + PostgreSQL server (exchange)"]
    Server <--> Panel["Web dashboard (React)"]
```

The app works without a network: Room is the only data source on the phone. Your own server (Ktor + PostgreSQL) is an optional exchange point between devices of the same user, disabled by default. The sync logic, conflict resolution and migrations live in `syncCore`, a shared pure Kotlin/JVM module tested outside Android. The web dashboard reads (and, only for nutrition, writes) data through the server.

Full details (in Spanish): [`docs/ARQUITECTURA.md`](docs/ARQUITECTURA.md).

## Stack

**Android** — Kotlin, Jetpack Compose (BOM 2025.04.01) + Material 3, Room 2.6.1, Firebase Auth (BOM 33.1.0), Google Sign-In / Credentials Manager 1.5.0, WorkManager 2.10.0, kotlinx.serialization 1.7.3. `compileSdk`/`targetSdk` 35, `minSdk` 26.

**Server** (`server/`) — Kotlin 2.0.21, Ktor 3.0.3, PostgreSQL (JDBC 42.7.4) + HikariCP 5.1.0, Flyway 10.20.1 (migrations), Logback 1.5.12.

**Sync core** (`syncCore/`) — pure Kotlin/JVM 2.0.21, kotlinx.serialization and kotlinx.coroutines; no Android, so it can be tested on the JVM.

**Dashboard** (`panel/`) — React 19.2, TypeScript ~6.0, Vite ^8.3.

**Deployment** (`deploy/`) — Docker Compose (PostgreSQL 16, server, Caddy 2 with automatic HTTPS).

## Repository structure

```
app/        Android app (Kotlin + Jetpack Compose, Room)
syncCore/   Import and sync core (pure Kotlin/JVM, no Android)
server/     Ktor + PostgreSQL server (sync, pairing, nutrition)
panel/      Web dashboard in React + TypeScript (data reading and nutrition)
deploy/     Docker Compose + Caddy to deploy server and dashboard on a VM
contract/   Example cases shared between client and server (export/sync format)
docs/       Technical documentation (architecture, screenshots)
```

## How to run it

**Android app**: open the project root in Android Studio and build/run the `app` module (requires `compileSdk` 35). Optionally, add `gymflow.syncUrl=https://your-server` in `local.properties` to point to your own server (it can also be set later in the app, under Profile → Sync).

**Local server** (with embedded PostgreSQL, no Docker):
```bash
cd server && ./gradlew runDev
```

**Local dashboard**:
```bash
cd panel && npm install && npm run dev
```

**Deploy on a VM** (Docker Compose + Caddy, automatic HTTPS): see [`deploy/README.md`](deploy/README.md).

## Tests

| Module | Command |
|---|---|
| App — JVM (`test/`) | `./gradlew :app:testDebugUnitTest` |
| App — instrumented (`androidTest/`, require device/emulator) | `./gradlew :app:connectedDebugAndroidTest` |
| `syncCore` (pure JVM, built separately) | `cd syncCore && gradle test` |
| Server (Ktor, with embedded PostgreSQL in tests) | `cd server && ./gradlew test` |
| Dashboard | `cd panel && npm test` |


## Author

**Xavi Martínez** — [github.com/xavki](https://github.com/xavki)
