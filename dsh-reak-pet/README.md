# dsh-fat-fish-pet

一条圆滚滚的小肥鱼，守着一个真正能干活的 super agent 工作台。派活生成工单，每个工单带一份授权（Mandate）和独立的执行 Session；只在需要你回答或确认时才开口，回复还会念出来（可静音）。

## 它怎么工作

面板/B站巡检把一个请求投递进来（`Trigger`）→ 主 Session 研判并接单 → 生成带 Mandate 的工单（`Ticket`）→ 每个工单起一个独立 worker Session 执行 → worker 用 `fatfish_report` / `fatfish_ask` 汇报 → 只有需要人决定或结果可用时才通知你。

- 领域状态只由 `Engine` 写入 SQLite，所有写入在一个事务里完成。
- 副作用（起 worker、投递、通知）走持久化队列，崩溃后重放，靠 kind+key 去重。
- 工单停止时 Mandate 不可变，只记录撤回时间。
- worker 只注册自己工单的 Fat Fish 工具；主 Session 只注册路由/研判工具。继承工具由 agent scope allowlist 收口。
- **生态能力**：插件通过 `ctx.skills.register()` 挂载内置 `fatfish-worker-playbook` skill；联网使用 allowlist 中的 `web_search` / `web_fetch`。

## 安全与执行边界（0.3.1）

- 每个主控/Worker Session 创建后都会固定使用 DSH 的 `workspace-write` 权限预设，不再授予 `danger-full-access`。写操作受工作区沙箱限制，并按 DSH 的 `ask` 审批策略处理。
- Worker 的工作目录独立于其他工单：`<stateDir>/work/<ticket>`。Worker 仅允许继承 `bash`、`read`、`write`、`edit`、`skill`、`web_search`、`web_fetch` 中宿主实际提供的工具；必须存在 `bash`，否则拒绝启动。主控只允许继承 `skill`，自己的 Fat Fish 路由工具仍可使用。
- 工具隔离通过 DSH agent-scope 的 `tools.restrict({ allow })` 实施；文件写入边界由 `workspace-write` 沙箱实施。两者职责不同，不能把工具可见性限制误认为文件沙箱。
- 停止工单会撤回 Mandate、清理待处理副作用，并调用 DSH 公共 `Agent.cancel()` 中断当前 Worker turn、清空排队输入。Worker 自身的 Fat Fish 工具也会在执行前检查工单是否仍开放。
- Worker 报告 `waiting`、`blocked`、`failed` 或提出人工问题时会释放并结束当前 Assignment；人工回复会创建新 Assignment。失败/受阻可重试；并发槽位在 SQLite 事务中先预留再启动，避免并发超限。宿主重启时会取消并等待旧 Worker，随后将结果不确定的 Assignment 标记为可重试失败。
- `observe` 只进入主控研判队列，不直接接单；`auto` 才会自动接收明确请求。HTTP 未传 `idempotencyKey` 时使用稳定请求指纹；若要再次提交完全相同的任务文本，请传入新的 `idempotencyKey`。巡检移交按 bot 来源记录。

**宿主要求：**需要 `dsh-agent-loop`（通过 `agentLoop` 服务显式依赖）、可用的 `ctx.permissionPresets`、agent-scoped `ctx.tools.schemas/restrict`、`workspace-write` sandbox 和 DSH Agent `cancel()` / `whenIdle()` API。关键安全能力缺失时插件会 fail closed，不会回退到全权限 Worker。Agent 创建失败会保留 DSH 原始错误，便于定位缺失工厂、Session 持久化或宿主配置问题。首次写入可能触发 DSH 审批，请在宿主界面完成确认。

## 安装

本插件已作为 `link:` 依赖装进 desktop profile。若要重装或换机器：

```bash
# 持久安装（写进 profile 的 dsh.profile.bundles）
dsh plugin --profile desktop add "C:/Users/KARES/Desktop/Github/deepseek/fat-fish-pet"

# 临时试用（不改 profile，重启即失效）
dsh --profile desktop --patch ./cordis.patch.yml
```

**插件改动不会热更新到已运行的宿主进程——必须重启 dsh 才生效**（除非该 profile 启用了 `dsh-hmr`）。

## 卸载

```bash
dsh plugin --profile desktop remove dsh-fat-fish-pet
```

卸载后工单数据保留在状态目录里（见下），不会随插件删除；要彻底清数据，手动删除该目录。

## 配置

插件 id `fat-fish-pet`，唯一配置项在 `cordis.patch.yml`：

```yaml
- insert:
    - id: fat-fish-pet
      name: "dsh-fat-fish-pet"
      config:
        stateDir: ""   # 空 = ~/.dsh/state/fat-fish-superagent（或 $DSH_HOME/state/...）
```

`stateDir` 是 SQLite 数据库、worker 工作目录和投递去重记录的位置。改它之前先停掉宿主，否则可能有两个进程写同一个库。

面板里的运行时策略（无需改配置文件，存在数据库里）：`acceptMode`（off/observe/auto）、`paused`、`maxWorkers`（1-16）、各来源开关。

## 管理 API

host 提供只监听 loopback 的管理接口 `/fat-fish/api/*`，要求同源 + `x-fatfish-request: 1` 头：

- `GET /state` 工作台总览 · `GET /health` 健康检查
- `POST /tickets` 派活（`{ text, source: panel|handoff, idempotencyKey }`）
- `GET /tickets/:id` · `POST /tickets/:id/{answer,stop,retry,status,handback}`
- `POST /pause` `{ paused: boolean }`

B站巡检等插件可通过 `window.__DSH_FISH__.ask(text, source)` 移交任务，兼容旧句柄。

## 验证

```bash
npm test                    # 领域逻辑 + host 运行时（12 项）
python scripts/verify_plugin.py .    # 结构校验（需 cordis-plugin-generator skill）
python scripts/audit_plugin.py .     # 授权面与行为审计
```

## 注意

- 需要 Node >= 22.5（用内置 `node:sqlite`，无第三方运行时依赖）。
- 宿主必须把 web server 绑在 `127.0.0.1`；否则面板会离线（管理 API 只在 loopback 上注册）。
- `locale/*.json` 只放插件市场用的 meta 描述；面板的 59 条文案内联在 `client.js`，两处不冲突。
