# COH

COH is a workspace for building games with an AI assistant. Describe the experience you want, the scope of the change and how you want to judge the result. The assistant can work directly from the relevant code, assets and design notes.

[Getting started · 中文](START-HERE.md) · [Browser guide](START-HERE.html) · [Project conventions](CLAUDE.md)

## Branches

- `master` contains the reusable framework, document templates and standalone tools.
- `coh` contains *After That Day* (《那天之后》). Run `npm start` from that checkout to open the launcher.

## Optional tools

- [Game state](.agents/skills/game-state/SKILL.md) maps player-facing features to sources and evidence. Its Node.js scripts also run independently.
- [Game review](.agents/skills/game-review/SKILL.md) helps assess a game or a specific part of it.
- [Art pipeline](tools/art-pipeline/) provides standalone processing and validation for game assets.

The two project skills are available by explicit request. Earlier role-based workflows are documented in [the historical guides](guides/README.md).

## License

This framework is part of an active development project. License TBD.
