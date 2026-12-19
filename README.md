# OrdoKind CLI · 智序技能体积检查

A local, dependency-free disk usage audit for Agent Skills. Find large CSV assets, oversized skills and same-named folders before installing or syncing a skills repository.

用于技能安装或更新前的只读检查。无需 API Key，不上传文件，不执行被检查的脚本。Node.js 20+，默认检查 ~/.agents/skills。

## 安装 / Installation

从 npm 安装 CLI。Install the CLI from npm:

```bash
npm install --global @ordokind/cli
ordokind --version
```

## Agent Skill / 智能体技能

Install the current skill from [OrdoKind Skills](https://github.com/ordokind/skills). It runs the pinned npm CLI on Node.js 20+.

最新技能请从 [OrdoKind Skills](https://www.skills.sh/ordokind/skills/skill-size-audit) 安装。安装技能后可直接发起技能体积检查，无需克隆本工程或全局安装 CLI。

```bash
npx skills add ordokind/skills --skill skill-size-audit
```

The original installation command remains available for the archived MIT-0 release. 以下命令仍可安装原 MIT-0 版本。

```bash
npx skills add ordokind/cli --skill skill-size-audit
```

See [skill-size-audit](skills/skill-size-audit/SKILL.md) for invocation and report handling. The skill is distributed under [MIT-0](skills/skill-size-audit/LICENSE).

## 本地使用 / Usage

安装后直接运行 `ordokind`。也可以在源码目录中通过 Node.js 运行。Run the installed command or invoke the entry point directly from the source checkout.

```bash
node bin/ordokind.mjs skills audit examples
node bin/ordokind.mjs skills audit ~/.agents/skills --max-mib 50 --top 10
node bin/ordokind.mjs skills audit /path/to/skills --json
```

安装后将 node bin/ordokind.mjs 替换成 ordokind。建议先扫描下载或克隆的技能源目录，再决定是否更新。例如可将 --max-mib 20 用于团队 CI。50 MiB 是默认提醒值，可自行调整。

## 输出与边界 / Output and behavior

- 每个包含普通文件 SKILL.md 的目录为一个技能，按总字节降序列出文件数、CSV 数量与体积，最后列出全局最大的文件。--top 可指定 1 到 100。
- 同名检测依据目录名，忽略大小写，不解析 YAML 的 name。嵌套技能文件只归最近一级技能。没有归属技能的文件不计入统计。
- 跳过 .git、.private 和符号链接。若以软链接安装，直接传入真实源目录。逻辑字节数包含硬链接的每个路径，不代表物理磁盘占用或历史累计写入量。
- --json 提供 skills、largest、skippedLinks、errors 和 findings 等字段，路径相对于扫描根目录。分享结果前请检查文件名是否敏感。
- 退出码 0 表示未发现超限或重名，1 表示发现问题，2 表示参数错误、未发现技能或扫描不完整。工具不判断脚本安全性，不自动清理文件。

For each directory containing a regular `SKILL.md`, the audit reports its logical size, CSV counts and sizes, and the largest files. Use `--top` to choose 1–100 files and `--max-mib` to set the per-skill threshold. Duplicate names are matched case-insensitively by folder name. Each file belongs to its nearest enclosing skill.

The scan skips `.git`, `.private` and symlinks. To audit symlinked skills, pass their source directory. Logical size counts each hard-link path and can differ from disk space used. JSON output uses paths relative to the scanned directory. Review file names before sharing a report.

Exit codes are `0` for a clean scan, `1` for findings, and `2` for invalid arguments, an empty skill set or an incomplete scan. The audit reads file metadata with no network access and makes no changes to the scanned files.

## 开发 / Development

Run `npm test` in the source project. All dependencies are Node built-ins.
在源码目录运行 `npm test`。工具仅使用 Node.js 内置模块。

Verify an installed copy of the skill with `ORDOKIND_SKILL_DIR=/path/to/installed/skill-size-audit node --test checks/verify-skill-size-audit.mjs`.

CLI 软件包许可 / CLI package license · `UNLICENSED`
