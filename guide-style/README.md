# 指南页样式 · `@local/guide-style`

右侧栏**指南页**（"开始页面"）的外观：把产品默认的列表重排成**居中的方块网格**，
含玻璃高光、悬停描边、图标在上/文字在下的居中排列。

另外它承担一件和样式无关的事：**定时检查已安装插件的更新并自动安装**（见下文）。
两半互不依赖——样式是纯客户端的一个 `<style>`，更新器只在 Host 侧跑。

- 选择器是 `[data-sidebar-right-guide]`，属于产品 DOM 契约，升级后若类名/结构变化需要跟着改；
- 与 `task-board` / `services` 的指南卡片无关：它只改**容器与卡片的样式**，不负责注册卡片。

## 装

**一键（本机 / 另一台机器都一样）：**

```powershell
# 本机（link，改代码即时生效）
dsh --profile web plugin install D:\DataCenter\Documents\IdeaProjects\dsh-plugins\guide-style

# 从 GitHub（必须带 path）
dsh --profile web plugin install "github:Littlearphone/dsh-plugins#path:/guide-style"
```

从 GitHub 装出来的依赖**不带固定 commit**，所以 DSH 自己不会更新它。但 guide-style 的调度器
第一次检查时会把这种装法**自己换成固定 commit 的写法**（`removeBundle` + `installBundle`：
同一个地址，pin 到当前远端 HEAD），之后就走 DSH 原生的 `updateBundle`。

**所以更新时你不需要知道任何 commit hash**——每次都是调度器自己 `git ls-remote` 取远端 HEAD。

> `link:` 装法不会被更新：DSH 加载的就是那个目录，没有"包"可替换，也没有地址可以 pin。

**发布纪律只有一条：要别的机器更新，就把 `guide-style/package.json` 的 version 升上去。**
只改代码不升版本，会停在 `newer commit, same version — updateBundle needs a version bump`。

> 手动写固定 commit 的 spec（`github:…#<40位>&path:/guide-style`）时**不要用 `dsh plugin install`**：
> Windows 上 CLI 用 `shell: true` 起 pnpm，`&` 被 cmd 当命令分隔符，spec 截断成 `#<commit>`，
> 静默装成仓库根包 `dsh-plugins 0.0.0`（退出码还是 0）。插件页 / `plugin_manager` 不走 shell，
> 用它们装没问题。上面那条一行命令不带 `&`，CLI 装没问题。

卸载它，指南页会立即回到产品默认样式——其他插件不受影响。

## 更新页（插件设置里）

插件设置页多一个"更新"标签：显示上次/下次检查时间、每个插件的已装版本、状态（已更新/已是最新/
已跳过/不可用/失败）和一行 detail，外加一个"立即检查"按钮（`POST /guide-style/updates`）。平时
不用点——Host 侧每 30 分钟自己跑；这里是"现在就跑"和看结果的地方。文案按 `navigator.language` 选中英。

## 更新器

DSH 自带**更新这个操作**（`pluginManager.listVersions` / `updateBundle`），但**没有任何调度**：
不开插件页就不会去问 registry，也不会去看 Git 远端。这一半补的就是调度。

每 `intervalMinutes` 分钟（启动 `initialDelaySeconds` 秒后先跑一次）：

1. `listBundles()` 取本 profile 的插件清单；
2. 只挑 DSH 自己能替换的：
   - **registry**：`listVersions(name)` → 取最新一个**非预发布、声明了 bundle、且与当前 DSH 兼容的**版本 → `updateBundle(name, version)`；
   - **git（已固定 commit，默认 `gitStrategy: 'commit'`）**：`git ls-remote <url> HEAD` 拿远端 commit；不同就先比较**这个插件的目录**在两个 commit 之间有没有变化——没变（只是同仓库别的插件或文档的提交）就记 `up-to-date`；变了就 `removeBundle` + `installBundle` 同一地址、pin 到新 commit。**不看版本号，也不读 `package.json`**；
   - **git（没固定 commit）**：`removeBundle` + `installBundle` 换成 pin 到远端 HEAD 的同一地址，一次之后它就走上面那条；
   - **`gitStrategy: 'version'`**：旧规则——读远端 commit 的 `package.json`，只有版本号严格更大才 `updateBundle(name, version, { spec })`；
3. 其余的一律跳过并记原因：`link:` 装法（DSH 加载的就是那个目录，没有包可换）、Official 包、带插件管理的包。

**为什么按 commit 而不是版本号**：DSH 的 `updateBundle` 只接受"严格更大的 semver"，于是忘记
bump `version` 就会被当成"没有更新"。这些插件就在这个仓库里，commit 才是唯一可信的版本；
`remove` + `install` 没有这个门槛，失败时还会把**原来的固定 commit** 装回去。

**目录比较**：仓库里有三个包，`services/` 的一次提交不该重装 `task-board/`——重装会 dispose 插件、
连带停掉它管着的进程。调度器浅 fetch 两个 commit，用 `git diff --quiet <old> <new> -- <path>` 判断，
只在这个包的目录真的变了才动手。比较失败（拿不到旧 commit）时按"变了"处理。

**读远端 `package.json` 仍走 Git**（只有 `gitStrategy: 'version'` 需要）：`git ls-remote` 已经能到达
仓库，所以浅 fetch 那个 commit 再 `git show <commit>:<path>/package.json`；`raw.githubusercontent.com`
只是兜底——在 `github.com` 可达而 raw 被墙的网络里，只读 raw 会让每个 Git 安装永远停在
`unavailable` / `could not read the remote manifest`，看起来就是"检测不到更新"。

> 更新器**不更新自己**（`@local/guide-style` 在清单里被标记为 self）。所以改的是更新器本身时，
> 已经装着的机器必须手动重装一次 guide-style 才会生效；之后的插件更新才由新版调度器接管。

**必须知道的约束**：

- `updateBundle` 要求目标版本**严格大于**已装版本（semver）——这只影响 registry 安装和
  `gitStrategy: 'version'`；默认的 commit 策略绕开它，push 就够了。
- 没固定 commit 的那种，第一次是靠 remove + install 换掉的：旧地址解析到的是远端 HEAD，装失败时
  只能按同一地址重装，回不到旧代码。

### 配置

写进 profile 的 `cordis.patch.yml`：

```yaml
- id: guide-style
  name: '@local/guide-style'
  config:
    intervalMinutes: 30      # 检查间隔，最小 1
    apply: auto              # auto = 发现就装；notify = 只记状态，不装
    prerelease: false        # 是否接受预发布版本
    enabled: true            # false 则完全不调度
    initialDelaySeconds: 15  # 启动后第一次检查的延迟
    gitStrategy: commit      # commit = 跟 commit（默认）；version = 要求 semver 严格更大
```

### 状态

Host 侧把最近一次检查的结果挂在 `GET /guide-style/updates`（同源相对路径），
`POST` 同一个地址会立刻跑一次并返回结果。每行给出 `installed` / `latest` / `status`
（`up-to-date`、`updated`、`available`、`skipped`、`unavailable`、`failed`）和一行 `detail`。
