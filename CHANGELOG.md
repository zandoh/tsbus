# Changelog

All notable changes to this project are documented in this file,
generated from [Conventional Commits](https://www.conventionalcommits.org) by [git-cliff](https://git-cliff.org).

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
