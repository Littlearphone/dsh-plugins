# DSH 插件工作区

一组运行在 [DSH（DeepSeek Harness）](https://github.com/deepseek-ai/deepseek-harness) 上的插件。
一个子目录一个插件，每个目录都是独立、可直接安装的 npm 包（DSH 里叫 bundle）；仓库根不是包，
所以从 git 安装时必须带 `#path:` 指明子目录。

## 插件

| 目录 | 包名 | 说明 |
|---|---|---|
| [`guide-style`](guide-style/README.md) | `@local/guide-style` | 右侧栏指南页（开始页面）的外观：居中方块网格、玻璃高光与悬停效果；外加一个定时检查并自动安装插件更新的 Host 调度器 |
| [`task-board`](task-board/README.md) | `@local/task-board` | 按状态分轨道的任务列表（交互原型），入口在会话头部右侧工具区 |
| [`services`](services/README.md) | `@local/services` | 工作区启动脚本与 Go 程序：右侧栏「服务管理」面板 + 会话头部下拉，Host 侧自管进程、可看输出、可停止 |

`sidebar-notes/` 曾在早期作为 Host 存储与同源路由的参考实现，插件与目录都已移除；
指南页的方块网格样式搬到了 `task-board`。

仓库根有一个 `package.json`，只提供 `npm run check`（逐个 `node --check` 三个插件的
Host/Client 半并校验 locale JSON），不参与插件安装。

## 安装

安装动作由 DSH 的 `plugin_manager` 执行，`install_bundle` 的 **target 就是这个字符串**；
GUI 的插件安装入口填的也是同一个值。

### 本地开发：绝对路径（改代码即时生效）

| 插件 | target |
|---|---|
| 指南页样式 | `D:\DataCenter\Documents\IdeaProjects\dsh-plugins\guide-style` |
| 任务列表 | `D:\DataCenter\Documents\IdeaProjects\dsh-plugins\task-board` |
| 服务管理 | `D:\DataCenter\Documents\IdeaProjects\dsh-plugins\services` |

依赖会以 `link:` 记录，profile 的 `node_modules` 里是一个指向该目录的 junction，源码改动直接
作用到运行中的插件。JS 改动（客户端或 Host）由 HMR 现场重挂载，`remove` + `install` 一次也等价；
只有 **`package.json` 里新增 `exports` / `locale`、图标等资源路径** 要重启 dsh 进程才会生效
（remove+install、插件页「刷新」都清不掉 Node 的 `package.json` 缓存）。详见 [`AGENTS.md`](AGENTS.md)。

### 分发给别人：从 GitHub 安装

一个仓库多个插件，所以必须带 `#path:/<子目录>`：

| 插件 | target |
|---|---|
| 指南页样式 | `github:Littlearphone/dsh-plugins#path:/guide-style` |
| 任务列表 | `github:Littlearphone/dsh-plugins#path:/task-board` |
| 服务管理 | `github:Littlearphone/dsh-plugins#path:/services` |

带版本（推荐，可复现）——`<ref>` 可以是分支、tag 或 commit：

```
github:Littlearphone/dsh-plugins#main&path:/task-board
github:Littlearphone/dsh-plugins#main&path:/services
```

仓库目前**没有打 tag**；要按版本安装就先 `git tag v0.1.0 && git push --tags`，
之后 `#v0.1.0&path:/services` 才解析得到。也可以直接钉 commit：

```
github:Littlearphone/dsh-plugins#0047359&path:/services
```

等价的完整 URL 写法（带 `.git` 更稳）：

```
https://github.com/Littlearphone/dsh-plugins.git#main&path:/services
```

规则：`#` 后面用 `&` 把「版本」和「子目录」连起来，`path:` 的值从仓库根开始、以 `/` 开头。

上面几种填法（不带 ref 的 `#path:`、`#main&path:`、固定 commit 的写法）都会被 `guide-style` 的
调度器接管：不带 commit 的装法会在第一次升级时被自动换成固定 commit 的写法，之后走 DSH 原生更新。
前提只有一个——发版时升了 `version`，见 [发版](#发版让已装机器自动更新)。

### 这三种填法会被拒

| 填法 | 原因 |
|---|---|
| `Littlearphone/dsh-plugins#path:/services` | 裸简写 pnpm 认，但 plugin-manager 的解析器把它当非法包名 |
| `https://github.com/…/tree/main/services` | 这是网页地址不是 git 地址，报 `a URL must point at a git repository or a tarball` |
| `./services` | 相对路径会解析到 profile 目录里去，必须绝对路径 |

## 装完之后怎么确认

1. 安装结果是 `application: applied`；`warnings` 里的内容要读完再判断，`failed` 需要排查。
2. 插件管理器里能看到这个 bundle 和它插入的行（row）。
3. **任务列表**（`@local/task-board`）：会话头部右侧工具区出现一个看板图标（悬停提示「任务列表」），
   点开是右侧栏的任务列表标签页；指南页出现「任务列表」卡片。
4. **服务管理**（`@local/services`）：会话头部出现「服务管理」按钮（下拉列出脚本）；
   右侧栏指南页出现「服务管理」卡片；Host 半边带 HTTP 路由，可以探活：
   `GET http://127.0.0.1:<端口>/services/list/probe` → 404 且 body 为 `{"error":"unknown-session"}`。

## 更新与卸载

- **自动更新**：装了 `guide-style` 的机器，由它每 30 分钟检查一次已装插件。Git 装法**按 commit 跟仓库**
  （默认 `gitStrategy: 'commit'`）：远端 HEAD 变了、并且这个插件的目录确实有改动，就 `remove` + 重新
  `install` 并 pin 到新 commit——**不需要升 `version`**。没固定 commit 的装法在第一次检查时换成固定
  commit。registry 装法仍按 semver 比较。细节见 [发版](#发版让已装机器自动更新)。
- **手动更新**：`remove_bundle` 再 `install_bundle`。对同名包直接重复安装会返回
  `already-installed`；而且 profile 的 `pnpm-lock.yaml` 会把 git 依赖钉在某个 commit 上，
  不重装不会跟进新提交。
- **脚本改动**（`index.js` / `client.js`）属于「替换已安装包」，git 安装方式下 Host 半边需要重载
  （`remove_bundle` + `install_bundle`，返回 `applied` 即生效；`restart-required` 才要重启）；
  重装会 dispose 插件，**它管着的进程会被停掉**（services 的 dev server 需要重新启动）。
- **卸载**：`remove_bundle @local/services`（任务列表则是 `@local/task-board`）。插件自己的数据（如 `$DSH_HOME/services/`）
  不会被删除。

## 发版：让已装机器自动更新

Git 安装的插件**按 commit 更新**，不再看版本号：调度器解析远端 HEAD，和已固定的 commit 比较；
不同的话先比较**这个插件的目录**（`services/`、`task-board/`……）有没有变化——只改了别的插件
目录的 commit 不会触发重装——然后 `remove` + `install` 同一个地址、pin 到新 commit。所以：

> 改完代码，push 就够了。升 `version` 仍然建议（回滚、tag、以后发 npm 都用得上），但**不再是
> 自动更新的前提**。

| 插件 | 版本写在哪 |
|---|---|
| 指南页样式 / 更新器 | `guide-style/package.json` |
| 任务列表 | `task-board/package.json` |
| 服务管理 | `services/package.json` |

- 三个插件版本**各自独立**，仍然只 bump 你改的那个；
- registry 安装（发布到 npm 的副本）仍然要求 `updateBundle` 拿到严格更大的 semver；
- 重装会 dispose 插件，所以 services 正在跑的进程会被停掉——这正是"只在该插件目录变化时才更新"
  的原因；
- 安装失败会自动把**原来的固定 commit** 装回去（回滚），不会让插件凭空消失；
- 建议顺手打 tag，回滚和按版本安装都用得上。

## 编写约定

- **纯 JS、零依赖、无构建**：`package.json` 的 `exports` 直接指向仓库里的文件。这样 `link:`、
  git、tarball 三种安装方式都能原样工作，也不需要 `prepare` 构建脚本（git 安装时 pnpm 默认
  拦截构建脚本，需要额外审批）。
- **换行统一 LF**（`.gitattributes`），避免 Windows 的 `core.autocrlf` 造成整文件 diff。
- **每个插件的 README** 说明它自己的设计、扩展点与已知边界。