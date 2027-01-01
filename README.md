<!-- zrzur-publication -->
<p align="center">
  <a href="https://app.zrzur.com"><img src="https://zrzur.com/brand/favicon.svg" alt="Zrzur" width="96"></a>
</p>

<h1 align="center">Zrzur Web</h1>

<p align="center">The Zrzur app in the browser, also installable as a PWA. Built with Solid.js.</p>

<p align="center">
  <a href="https://github.com/zrzur/web/releases/latest"><img src="https://img.shields.io/github/v/release/zrzur/web?label=release" alt="Latest release"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/github/license/zrzur/web" alt="License: AGPL-3.0"></a>
  <a href="https://github.com/zrzur/web/actions/workflows/ci.yml"><img src="https://github.com/zrzur/web/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="https://github.com/zrzur/web/actions/workflows/source-check.yml"><img src="https://github.com/zrzur/web/actions/workflows/source-check.yml/badge.svg?branch=main" alt="Source integrity"></a>
</p>

<p align="center">
  <a href="https://zrzur.com">Website</a> ·
  <a href="https://app.zrzur.com">Open the app</a> ·
  <a href="https://developers.zrzur.com">Developers</a> ·
  <a href="https://github.com/zrzur/web/releases">Every release</a> ·
  <a href="https://zrzur.cc/zrzur">Official server</a> ·
  <a href="https://github.com/zrzur">All projects</a>
</p>

<p align="center">
  <img src="./docs/pictures/chat.png" alt="Zrzur in the browser: a server with its channels, a poll in the chat and the member list" width="100%">
</p>

## What is this

This repository is the web app of [Zrzur](https://zrzur.com), an open-source chat platform for friends and communities. It runs at [app.zrzur.com](https://app.zrzur.com) and talks to the [backend](https://github.com/zrzur/backend) over HTTP and WebSocket through [`@zrzur/sdk`](https://github.com/zrzur/sdk-js). The [desktop app](https://github.com/zrzur/native) for Windows, macOS and Linux is an app of its own; the phone app lives in [mobile](https://github.com/zrzur/mobile).

## Read this before you star

- Zrzur is a fork of [Stoat](https://github.com/stoatchat) (earlier Revolt), independent since autumn 2026. See [NOTICE](./NOTICE).
- It is a volunteer project and still small. Some things are rough; tell us in an [issue](https://github.com/zrzur/web/issues).
- End-to-end encrypted calls are tested in Chrome only.
- New features come to the [desktop app](https://github.com/zrzur/native) first, then here.

## Features

- Servers with text and voice channels, roles, permissions, threads and forums
- Voice, video and screen sharing through LiveKit, with calls in direct messages and groups
- Files, link previews, reactions, replies, polls and message search
- Discover, Designs, scheduled events, tickets and temporary voice rooms
- Bots and apps: slash commands, buttons and forms, and a developer portal
- Arabic from right to left, with English, German and more languages through Lingui
- Installable as a PWA, with phone and tablet layouts
- A staff admin panel at `/admin` for the people the panel gate lets in

## Getting started

Needs Git and Node.js 24 (CI uses 24; [mise](https://mise.jdx.dev/) pins its own version).

```bash
git clone --recurse-submodules https://github.com/zrzur/web.git
cd web
corepack enable
pnpm install --frozen-lockfile
pnpm --filter @zrzur/sdk build
pnpm --filter solid-livekit-components build
pnpm --filter client exec node scripts/copyAssets.mjs
cd packages/client
pnpm exec lingui compile --typescript
pnpm exec tsc --noEmit
pnpm run test:unit
VITE_HOST=localhost VITE_API_URL=http://127.0.0.1:14702 VITE_INVITE_ORIGIN=https://zrzur.cc pnpm exec vite build
```

The build stops if the `VITE_*` values are missing. Output: `packages/client/dist`.

`packages/stoat.js` is a Git submodule of [zrzur/sdk-js](https://github.com/zrzur/sdk-js). After a pull that moves it: `git submodule update --init`.

### Development

The repository's tasks run with [mise](https://mise.jdx.dev/), which also installs the pinned tools.

```bash
mise install:frozen
mise build:deps
cp packages/client/.env.example packages/client/.env
mise dev
```

Open http://127.0.0.1:5173, or the port Vite prints. In development the app uses the API at `http://127.0.0.1:14702` unless `.env` says otherwise.

| Task | What it does |
| --- | --- |
| `mise dev` | Development server |
| `mise check` | Everything CI runs: install, build, lint, format, tests |
| `mise build` | Development build |
| `mise build:prod` | Production build |

Code style: [GUIDELINES.md](./docs/GUIDELINES.md).

## Configuration

Copy [`packages/client/.env.example`](packages/client/.env.example) to `packages/client/.env`.

| Variable | Notes |
| --- | --- |
| `VITE_HOST` | Host of the app. Required for production builds. |
| `VITE_API_URL` | Address of the API. Required for production builds. |
| `VITE_DEV_WS_URL` | WebSocket address, development only |
| `VITE_DEV_MEDIA_URL` | Media address, development only |
| `VITE_DEV_PROXY_URL` | Proxy address, development only |
| `VITE_DEV_GIFBOX_URL` | Gifbox address, development only |
| `VITE_EMOJI_CDN` | Emoji CDN, optional |
| `VITE_SENTRY_DSN` | Sentry, optional |

## What is where

| Folder or file | What it is |
| --- | --- |
| [`packages/`](./packages) | The app and its parts; the table below lists them |
| [`docker/`](./docker) | The small server inside the container image |
| [`docs/`](./docs) | Developer notes, the code style, and the documents about licences, changes and releases |
| [`scripts/`](./scripts) | The check of published files, and the script that makes the emoji list |
| [`patches/`](./patches) | Small fixes to two packages, applied when installing |
| [`.github/`](./.github) | Checks that run on GitHub, how to contribute, and how to report a security problem |
| [`.mise/`](./.mise) | Short commands for development |
| [`Dockerfile`](./Dockerfile) | Builds the container image |
| [`package.json`](./package.json), [`pnpm-workspace.yaml`](./pnpm-workspace.yaml), [`pnpm-lock.yaml`](./pnpm-lock.yaml) | The packages and their exact versions |
| [`eslint.config.mjs`](./eslint.config.mjs), [`.prettierrc`](./.prettierrc) | Rules for code style |
| [`RELEASE.json`](./RELEASE.json) | The version of this source |
| [`PUBLIC_SOURCE_MANIFEST.json`](./PUBLIC_SOURCE_MANIFEST.json) | The list of reviewed files; `scripts/publication_guard.py` checks it |
| [`CHANGELOG.md`](./CHANGELOG.md) | What changed in every version |
| [`LICENSE`](./LICENSE), [`NOTICE`](./NOTICE) | The licence, and where the code comes from |

### The packages

| Path | Role |
| --- | --- |
| [`packages/client`](packages/client) | The Solid.js app. Routes are in `src/index.tsx`. |
| [`packages/stoat.js`](https://github.com/zrzur/sdk-js) | API client (`@zrzur/sdk`), a submodule |
| [`packages/solid-livekit-components`](packages/solid-livekit-components) | Voice and video helpers |
| [`packages/plugin-sdk`](packages/plugin-sdk) | Types, manifest validator, CLI and examples for Zrzur plugins (not published to npm) |
| [`packages/public-pages`](packages/public-pages) | Server for discover.zrzur.com and designs.zrzur.com: page heads, sitemaps and preview images |

Translations use Lingui; the catalogs are in `packages/client/components/i18n/catalogs`.

Package names such as `stoat.js` and `@revolt/*` are kept so the existing protocol and tools keep working.

## Releases and changelog

- What changed: [CHANGELOG.md](./CHANGELOG.md). Release notes: [GitHub Releases](https://github.com/zrzur/web/releases).
- Zrzur products share one version in the form **YY.M.N**: the year (`26` is 2026), the release line within that year, and the release in that line. For example `26.4.0`. Pre-releases add `-beta.N`. Tags are `v` plus the version, such as `v26.4.0`.
- The current version is in [`RELEASE.json`](./RELEASE.json). [ZRZUR_RELEASE.md](./docs/ZRZUR_RELEASE.md) lists the components of the release and its known limits.
- `main` is the released version; `beta` is what comes next. The container image is published to `ghcr.io/zrzur/web` from `main`.

## Contributing

Read [CONTRIBUTING.md](./.github/CONTRIBUTING.md) first. Open pull requests into `beta`, keep changes focused and keep the attribution. This project follows the [Code of Conduct](https://github.com/zrzur/.github/blob/main/CODE_OF_CONDUCT.md).

## Security

Do not open a public issue for a security problem. Follow [SECURITY.md](./.github/SECURITY.md).

## License

Zrzur is an independent chat platform based on the open-source Stoat software (formerly Revolt), licensed under the AGPL, version 3 only (the upstream code grants no later versions). Zrzur is not affiliated with Stoat, stoat.chat or Revolt Platforms Ltd. Please do not report Zrzur issues to the Stoat team.

- Licence: AGPL-3.0-only, see [LICENSE](./LICENSE).
- Upstream: [stoatchat/for-web](https://github.com/stoatchat/for-web), basis tag `stoat-for-web-v0.16.3`.
- Notices and changes: [NOTICE](./NOTICE), [MODIFICATIONS.md](./docs/MODIFICATIONS.md), [THIRD-PARTY-LICENSES.md](./docs/THIRD-PARTY-LICENSES.md).

## Links

- Website: https://zrzur.com
- Web app: https://app.zrzur.com
- Developers: https://developers.zrzur.com
- Official server: https://zrzur.cc/zrzur
- Other repositories: [backend](https://github.com/zrzur/backend) · [native](https://github.com/zrzur/native) · [mobile](https://github.com/zrzur/mobile) · [voice](https://github.com/zrzur/voice) · [sdk-js](https://github.com/zrzur/sdk-js) · [self-hosted](https://github.com/zrzur/self-hosted) · [website](https://github.com/zrzur/website)
