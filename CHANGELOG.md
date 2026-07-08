# Changelog

All notable changes to this project are documented in this file,
generated from [Conventional Commits](https://www.conventionalcommits.org) by [git-cliff](https://git-cliff.org).

## [0.2.0](https://github.com/zandoh/tsbus/releases/tag/v0.2.0) - 2026-07-08

### Features

- **site:** Add GitHub Pages website with live playground ([de24ae0](https://github.com/zandoh/tsbus/commit/de24ae0be95e991f27691c82b6ff54629381ef45))
- **devtools:** Add devtools instrumentation plugin ([462c389](https://github.com/zandoh/tsbus/commit/462c389b1332bea954b56f3f694b61b766e91ddd))
- **extension:** Add tsbus DevTools browser extension with CI/CD ([b3fa459](https://github.com/zandoh/tsbus/commit/b3fa45998b4a97a84b86173fb0be3973078ccb51))
- **eventbus:** Add onPluginError config for routing plugin hook failures ([cd6462e](https://github.com/zandoh/tsbus/commit/cd6462e0dd13c29558d75eb7327ed961fa064646))

### Bug fixes

- **ci:** Grant contents:read so tonk can fetch discord.yml ([ec8621c](https://github.com/zandoh/tsbus/commit/ec8621ca77ff633f029c00dcb09f7472b7dd2d63))
- **eventbus:** Don't drop deliveries when handlers mutate listeners mid-emit ([cc6dcec](https://github.com/zandoh/tsbus/commit/cc6dcecdd426fc366a975625238c152b9c3c9c85))
- **devtools:** Correlate emit timing by payload identity ([0ba0d86](https://github.com/zandoh/tsbus/commit/0ba0d86fed889a2dcc4351d478e6fbff9959489f))

### Performance

- **eventbus:** Use performance.now() for handler duration stats ([169972e](https://github.com/zandoh/tsbus/commit/169972e156e932e4ba1a34ca44b7a5091489045a))

### Documentation

- **changelog:** Fold git-cliff setup commit into v0.1.0 notes ([80b449e](https://github.com/zandoh/tsbus/commit/80b449e2f37cf9e987254e73aa36b611a6129059))
- **readme:** Rewrite for accuracy and professional presentation ([c049e5d](https://github.com/zandoh/tsbus/commit/c049e5d8923badb19ee1e7dac7370392c61e8724))

### Refactoring

- Migrate Discord notifications to shared tonk layer ([faad3ec](https://github.com/zandoh/tsbus/commit/faad3ece6c0b586b57f3fab555ac27f9ecb9b5c6))

### Miscellaneous

- Send repo activity notifications to discord ([3459c9a](https://github.com/zandoh/tsbus/commit/3459c9ad92b876daf3d6f739b99d0fe11ec20a0b))
- Namespace Discord webhook secrets with TONK\_ prefix ([552e49e](https://github.com/zandoh/tsbus/commit/552e49e773498b989d73f403ca84bdfa70ed56cf))
- **ci:** Add temporary encrypted secret export for tonk re-keying ([0619b02](https://github.com/zandoh/tsbus/commit/0619b023d3feaa1eff43029ee31b052e0934e560))
- **ci:** Remove temporary secret export workflow ([212f600](https://github.com/zandoh/tsbus/commit/212f6002a2db139ee3a31e840c6c43e976a353e2))
- Migrate to tonk v2 ([04cc4ce](https://github.com/zandoh/tsbus/commit/04cc4ce6a4b7d5d3eb94bee2b9e0cdf19db685b9))
- Gate pages, release, and extension publishing on checks ([ec3f192](https://github.com/zandoh/tsbus/commit/ec3f1920f106b0586e567a1b8224da5b6cb28380))
- Adopt the tonk brand defaults for discord posts ([14ee01e](https://github.com/zandoh/tsbus/commit/14ee01eae52f2d93996d7cfa28a89231a2fa597e))

## [0.1.0](https://github.com/zandoh/tsbus/releases/tag/v0.1.0) - 2026-07-06

### Features

- **arch:** Improve codebase architecture ([80679aa](https://github.com/zandoh/tsbus/commit/80679aaad198c30b2bb67ebcd694efe0c4e1a902))

### Miscellaneous

- Migrate workflows from pnpm to bun ([6f22c18](https://github.com/zandoh/tsbus/commit/6f22c183e37a26b72617e76647ce55f6490161ec))
- Generate release notes with git-cliff ([687c059](https://github.com/zandoh/tsbus/commit/687c05965656b72cc88a852a4c0f3a02511eb70f))

## [0.0.1](https://github.com/zandoh/tsbus/releases/tag/v0.0.1) - 2026-06-23

### Features

- Remove eslint in favor of biome. adds editorconfig ([512dd53](https://github.com/zandoh/tsbus/commit/512dd531538e3db775675d357f36bfd348b22b73))
- Migrate to tsup from unbuild ([ccc66ca](https://github.com/zandoh/tsbus/commit/ccc66caf7fed94f777c41df05709b56edcd68e47))
- Update biome config, remove scaffold test ([20c75ba](https://github.com/zandoh/tsbus/commit/20c75ba219f36f900a746f4abaa7c0afd144ca41))
- Update tsconfig ([25f2e88](https://github.com/zandoh/tsbus/commit/25f2e880f75e2ac9e499bb76ee9a82de49b42099))
- **pattern-matcher:** Add wildcard pattern matching utility ([326d12e](https://github.com/zandoh/tsbus/commit/326d12e0e3498bd795431d2e6550981186508926))
- **logger:** Add internal logger interface ([61f6383](https://github.com/zandoh/tsbus/commit/61f638325682efe3264e5b60e3895b0cbcfcc646))
- **listener-store:** Add listener management with priority and patterns ([50678ea](https://github.com/zandoh/tsbus/commit/50678ea301d96bf53cb3ff7e561e552ec6180e28))
- **eventbus:** Add type-safe event bus with wildcard support ([1a094d3](https://github.com/zandoh/tsbus/commit/1a094d34e474b0c80474944d353ef3ebd59562a3))
- **plugin-manager:** Add plugin system for future extensibility ([452c6d3](https://github.com/zandoh/tsbus/commit/452c6d349b9aaef9f54544eb1dede0f250d74346))
- Export public API from EventBus modules ([bfd678c](https://github.com/zandoh/tsbus/commit/bfd678c1fc012701c14146d7920eb8c9d919fa08))
- Wire up plugins to event bus ([9bf5681](https://github.com/zandoh/tsbus/commit/9bf568106cfe9c5dbd0a7a46c27fae17735c67bb))
- Migrate dev tooling ([f25d609](https://github.com/zandoh/tsbus/commit/f25d609b8e97f4e0a9fe5e621f9e0e42b0d23c34))
- Benchmark testing and performance improvements ([ef356f2](https://github.com/zandoh/tsbus/commit/ef356f2da2356161af6a527c0f8f95cb91c3ca19))
- Wire up tp npm registry ([e4ad4af](https://github.com/zandoh/tsbus/commit/e4ad4afd917701c8fd2251a60535914b2fc2bf8a))
- Wire up tp npm registry ([fea2dae](https://github.com/zandoh/tsbus/commit/fea2daec9be06e1d5ddea3dd8099cd6ec449ee99))

### Bug fixes

- Lint ([4505686](https://github.com/zandoh/tsbus/commit/4505686c772e56fdab94cfcb6345486e7010802b))
- Rename package for npm registry ([38ad243](https://github.com/zandoh/tsbus/commit/38ad243a3c33afdf49d6b97b201a873f00a5e0a2))

### Performance

- **handler-executor:** Optimize sync handler execution ([a5ac5e0](https://github.com/zandoh/tsbus/commit/a5ac5e0e8a9fd5f35be47b45eb7f3474352a3ab4))

### Miscellaneous

- Initial scaffolding ([51929c8](https://github.com/zandoh/tsbus/commit/51929c8ad60b57cdec915b04d8db1e4e86559547))
- Formatting ([1d1e2b4](https://github.com/zandoh/tsbus/commit/1d1e2b4d41330bb6c9ea7c852e6127ff5131bdc6))
- Update readme ([398c8a1](https://github.com/zandoh/tsbus/commit/398c8a19651dac4cccd1b0092f0761190949eaa9))
- Lint ([e5b7c44](https://github.com/zandoh/tsbus/commit/e5b7c44c0bfe171491ac65258b04a94aff7503e5))
