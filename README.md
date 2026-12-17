# Beautify

**Make Obsidian's file explorer work like Notion.** Folders are pages, items can be reordered by hand and carry colorful icons, every note remembers its own view mode, and a complete inline task system — dashboard, kanban, priority matrix — lives inside your notes as plain Markdown.

Everything is stored in one config note inside the vault, so it syncs along with your files to every device, desktop and mobile. Free and open source under the MIT license. Formerly *Branch & Order*; older data migrates automatically.

[English](#english) · [中文](#中文)

---

## English

### At a glance

- **Folders as pages** — click a folder to open its page note; hover a name and press ＋ to add a sub-page; a page lists its children.
- **Manual ordering** — drag to reorder, or use the order dialog and move commands; each folder may also sort by name or date.
- **Icons & hide rules** — an emoji or line icon on any item; hide items by name or path and reveal them with one click.
- **Inline tasks** — ordinary Markdown tasks with emoji date and priority fields, plus a dashboard, kanban and Eisenhower matrix.
- **Per-note view mode & floating outline** — each note remembers reading or editing; a thin outline on the right edge tracks the section in view and jumps on click.
- **Sync-friendly, mobile-ready** — settings auto-refresh when a sync tool brings a newer config note; runs on iOS and Android.

### Install

1. Download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/jiangyugang/obsidian-beautify/releases/latest) into `<vault>/.obsidian/plugins/beautify/`.
2. Restart Obsidian and enable **Beautify** under Settings → Community plugins.

Or install [BRAT](https://github.com/TfTHacker/obsidian42-brat) and add `jiangyugang/obsidian-beautify` as a beta plugin.

### Quick start

| To… | Do this |
|---|---|
| Open a folder's page | Click the folder in the explorer |
| Add a sub-page | Hover a name → **＋**, or right-click → **New child note** |
| Reorder items | Drag them · right-click → **Set order** · the move commands |
| Set an icon or hide an item | Right-click the item |
| Create a task | Type `[]` then a space |
| See every task | Run **Beautify: Open tasks view** |
| Toggle the outline for one note | Editor ⋯ menu → **Floating outline** |

### Features

#### Pages

- **Folder = page.** Clicking a folder opens its page note (`Folder/Folder.md`). A folder without one shows a *Start writing* guide; pressing Backspace/Delete in an empty page note removes it (to the trash, undoable).
- **Sub-pages.** Hover a name and click **＋** (or right-click → **New child note**) to create a child note. A plain note becomes a page by getting its own folder.
- **Double-click** a page to expand/collapse its children (on by default); a single click only opens the note, and the caret keeps its native behaviour.
- **Breadcrumb children.** Hover any folder segment in a note's breadcrumb to list that folder's child notes — in your saved order, honouring hide rules — and jump to one. Clicking the breadcrumb itself stays native.
- Renaming a folder renames its page; renames and deletions follow through; the last page action can be undone, and unsaved drafts can be recovered.

#### Ordering

- Drag items, use the **Set order** dialog, the **Move up / down / to top / to bottom** commands, or Alt+↑/↓ in the dialog.
- Each folder picks its own mode: **manual**, **name**, **recently modified** or **created**.
- Unsaved items follow the saved ones, in the folder's own mode — nothing is ever lost.

#### Explorer appearance

- **Icons** — right-click any file or folder → **Set icon**: about 500 emoji and 360 line icons, searchable in Chinese or English, with random pick and remove. New notes get a random emoji automatically (can be turned off). Icons also show in sub-page lists.
- **Hide rules** — one per line in Settings: a rule without `/` hides every folder of that name, a rule with `/` hides that path and everything under it. The eye button in the left ribbon (or the **Toggle hidden files** command) reveals them temporarily; right-click → **Unhide this** removes the matching rule.
- **Favorites & recent** — two independent sections at the top of the explorer.
- **Counts** — a badge with the number of children on each folder.
- **Sub-page list block** — put a ` ```bn-children ` code block in a page to render its children as a list with a **＋ New sub-page** button; it refreshes as files change.
- **Templates** — a template for new child pages and one for new home pages, with `{{title}}`, `{{date}}` and `{{time}}` placeholders.
- The settings tab follows Obsidian's language (Chinese and English).

#### Notes

- **View mode per note.** The property `auto-view-mode` (name configurable) opens a note in `reading`, `edit` (live preview) or `source` mode. Toggling with the editor's top-right button or Ctrl/Cmd+E remembers the choice for that note; switching back to the vault default clears it.
- **Floating outline.** Notes with enough headings show a thin bar on the right edge — one dash per heading, indented by level. Hover it to expand a clickable outline that highlights the section in view and jumps on click. It never changes the layout and folds away when the mouse leaves; works in reading view, live preview and source mode. Global switch and the minimum heading count live in Settings → View; per note, use the editor's ⋯ menu → **Floating outline** (✓ = shown), the command **Toggle floating outline for this note**, or the eye button inside the panel. The choice is stored as the `bn-outline` property.

#### Tasks

- **Tasks are plain Markdown.** Metadata is written as emoji fields at the end of the line, in any order, and travels with the vault:

  | Field | Emoji | Field | Emoji |
  |---|---|---|---|
  | Created | ➕ | Start | 🛫 |
  | Done | ✅ | Scheduled | ⏳ |
  | Cancelled | ❌ | Due | 📅 |
  | Priority | 🔺 ⏫ 🔼 🔽 ⏬ (high → low) | Icon | first emoji of the text |

- Type `[]` and a space to create a task — it is stamped with today's ➕ date. Ticking a checkbox adds or removes the ✅ date, in reading view too.
- **Bookkeeping dates are hidden by default.** Notes show the text, the 📅 due date and the priority; the five timestamps (➕ ✅ ❌ 🛫 ⏳) stay in the line but are hidden in reading view, live preview and source mode. The line under the cursor always shows its full text. Settings → Tasks → **Show task date fields** displays everything; the ➕/✅/❌ chips on dashboard cards follow the same switch.
- **Edit dialog** — description, status, priority, icon and the four dates; saving rewrites only that line. Open it with the command **Edit task under cursor**, from the hover bar, or by clicking a card.
- **Hover bar** on a task line: set icon · edit · turn into sub-page. Promoting keeps every inline field and understands both `[[wikilink]]` and `[name](path.md)` links.
- **Task view.** Run **Beautify: Open tasks view**; the note `任务视图.md` is created on first use and renders three views that refresh as tasks change, in reading view and live preview alike:
  - **Dashboard** — totals (todo, due today, overdue, important, done today, done this week), today's focus, priority breakdown, recently completed.
  - **Kanban** — todo / done / cancelled; drag cards between columns to stamp ✅ or ❌; click a card to edit.
  - **Matrix** — important × urgent quadrants; dragging a card sets or clears the matching fields.

#### Sync & mobile

- All settings live in `Beautify.md` at the vault root. When a sync tool brings a newer copy — even if Obsidian never reports the write — Beautify checks the file's timestamp every 10 seconds and whenever the window regains focus, and adopts it at once: order, icons and hide rules refresh without a restart. Should the tree ever lag behind what the sync delivered, run **Beautify: Reload Beautify.md from disk** — it applies the on-disk note immediately. A local change is never written over a copy that has not been adopted yet. On a device where `Beautify.md` is still missing or only half delivered, Beautify runs on defaults and leaves the file alone until the real note arrives — a note created from defaults would be the newest copy and win the sync.
- **Sync button for Remotely Save.** With [Remotely Save](https://github.com/remotely-save/remotely-save) installed, a refresh button in the status bar runs its sync at once and spins while the sync runs (Settings → General). On phones, add the command **Sync now (Remotely Save)** to the toolbar. The cloud Obsidian puts in the status bar by itself belongs to the core *Sync* plugin — turn that core plugin off if you don't use Obsidian Sync.
- The plugin runs on **iOS and Android**. Folder pages, ordering (the **Set order** dialog has per-row ▲ ▼ ⤒ ⤓ buttons; the long-press menu's move items appear once **Move menu items** is on under Settings → Sorting), icons, hide rules, new child notes (long-press menu), view modes, tasks and the tap-to-open outline all work. The edit dialog's **Priority** dropdown assigns a matrix quadrant without dragging. Features that depend on hovering — the task hover bar and the breadcrumb children menu — simply stay inactive on touch.

### Settings map

| Section | Contains |
|---|---|
| General | Interface language, status bar sync button (Remotely Save) |
| Pages & child notes | Child and home templates, child counts, links create child pages, breadcrumb children, aliases |
| Sorting | Drag to reorder, move menu items · *Maintenance*: remove stale orders |
| Interactions | Double-click expand, hide-item menu, favorites, recent, Backspace deletes an empty home note |
| Hidden files | Hide rules, show hidden files |
| Icons | Auto icon for new notes, clear all icons |
| View | Auto view mode and its property key, **Floating outline**, minimum heading count |
| Tasks | Task management, **Show task date fields**, task view |

### Upgrading from older versions

Everything migrates on first launch — no manual steps:

- From **Branch & Order** or an older **Beautify**: settings are imported as they were; old order files are converted and the originals moved to the trash.
- From **Branch Note** + **Explorer Order Editor**: each plugin's `data.json` and order note are imported.
- Order data is stored as a tree mirroring your folders, with icons inline. Older flat formats convert automatically; the pre-conversion copy is kept in the note's `indexBackup` field as a recovery backup.

> Command IDs changed from `branch-order:` to `beautify:` — rebind any hotkeys.

### Under the hood

Readable native code throughout, no bundled minified libraries. The task model follows [obsidian-tasks](https://github.com/obsidian-tasks-group/obsidian-tasks). Every setting is a slot in the ` ```json ` block of `Beautify.md`; the order slot is a document tree whose `children` mirror the vault, nodes may carry an `icon`, and `order: true` marks a folder whose children are in a saved manual order. Startup runs a self-check that stays silent when healthy, and warns only once a fault has persisted for about half a minute — a slow launch is not a fault.

---

## 中文

### 一览

- **目录即页面** —— 点击文件夹打开它的页面笔记;悬停名称点 ＋ 新建子页面;页面里自动列出子页面。
- **手动排序** —— 拖拽换序,或用排序弹窗与移动命令;每个文件夹也可以按名称、时间排序。
- **图标与隐藏规则** —— 任意条目可设 emoji 或线条图标;按名称或路径隐藏条目,一键临时显示。
- **行内任务** —— 普通 Markdown 任务 + 表情日期/优先级字段,配套工作台、看板、四象限。
- **按笔记记忆视图 + 悬浮大纲** —— 每篇笔记记住阅读/编辑模式;右侧边缘的大纲跟踪当前章节、点击跳转。
- **对同步友好,支持手机** —— 同步工具带来新配置时自动刷新;iOS / Android 可用。

### 安装

1. 从[最新 Release](https://github.com/jiangyugang/obsidian-beautify/releases/latest)下载 `main.js`、`manifest.json`、`styles.css`,放入 `<库>/.obsidian/plugins/beautify/`。
2. 重启 Obsidian,在 设置 → 第三方插件 中启用 **Beautify**。

也可以用 [BRAT](https://github.com/TfTHacker/obsidian42-brat):Add Beta Plugin → 输入 `jiangyugang/obsidian-beautify`。

### 快速上手

| 想做什么 | 怎么做 |
|---|---|
| 打开目录页面 | 点击文件列表里的文件夹 |
| 新建子页面 | 悬停名称 → **＋**,或右键 → **新建子笔记** |
| 调整顺序 | 拖拽 · 右键 → **设置排序** · 上移/下移/置顶/置底命令 |
| 设置图标、隐藏条目 | 右键该条目 |
| 新建任务 | 输入 `[]` 加空格 |
| 查看全部任务 | 运行 **Beautify: 打开任务视图** |
| 单独开关某篇的大纲 | 编辑器 ⋯ 菜单 → **悬浮大纲** |

### 功能

#### 页面

- **目录 = 页面。** 点击文件夹打开同名首页笔记(`目录/目录.md`);没有首页时显示「开始书写」引导页;空首页按退格/删除即删除(进回收站,可撤销)。
- **子页面。** 悬停名称点 **＋**(或右键 → **新建子笔记**)创建子笔记;普通笔记会先获得自己的目录再成为页面。
- **双击**页面展开/收起子项(默认开启);单击只打开笔记,折叠箭头保持原生行为。
- **面包屑子文档。** 悬停笔记顶部面包屑的任意目录段,弹出该目录的子文档列表(按保存顺序、遵循隐藏规则),点击跳转;点击面包屑本身仍是原生行为。
- 重命名目录自动同步首页名;重命名、删除自动跟随;支持撤销上次页面操作、恢复未保存草稿。

#### 排序

- 拖拽、**设置排序**弹窗、**上移 / 下移 / 置顶 / 置底**命令,或弹窗内 Alt+↑/↓。
- 每个文件夹单独选择模式:**手动**、**名称**、**最近修改**、**创建时间**。
- 未保存顺序的条目排在已保存条目之后,按该文件夹的模式排列——不会丢任何东西。

#### 文件列表外观

- **图标** —— 右键任意文件/文件夹 → **设置图标**:约 500 个 emoji + 360 个线条图标,支持中英文关键词搜索、随机选择、移除;新笔记默认自动分配随机 emoji(可关)。图标同时显示在子页面列表里。
- **隐藏规则** —— 设置中每行一条:不含 `/` 的隐藏所有同名文件夹,含 `/` 的隐藏该路径及其下全部内容。左侧功能区(ribbon)的眼睛按钮或命令「显示/隐藏被隐藏的文件」临时显示;右键「取消隐藏此项」移除命中的规则。
- **收藏与最近打开** —— 文件列表顶部两个独立分区。
- **计数** —— 文件夹上显示子项数量徽章。
- **子页面列表块** —— 在页面里放一个 ` ```bn-children ` 代码块,即按保存顺序渲染子页面,带「＋ 新建子页面」按钮,文件变化自动刷新。
- **模板** —— 子页面模板与首页模板各一,支持 `{{title}}`、`{{date}}`、`{{time}}` 占位符。
- 设置界面跟随 Obsidian 语言(中文 / 英文)。

#### 笔记

- **按笔记记忆视图。** 属性 `auto-view-mode`(键名可改)决定打开方式:`reading` 阅读视图、`edit` 实时预览、`source` 源码模式。用编辑器右上角按钮或 Ctrl/⌘+E 切换即记住该笔记;切回库默认视图自动清除。
- **悬浮大纲。** 标题数达标的笔记在右侧边缘显示一条窄竖条——每个标题一根短横线,按层级缩进;悬停展开为可点击的大纲,高亮当前章节,点击跳转。不改变正文排版,鼠标移开即收起;阅读视图、实时预览、源码模式都可用。总开关与最少标题数在 设置 → 视图;按笔记用编辑器 ⋯ 菜单的「悬浮大纲」(✓ = 显示)、命令「切换当前笔记的悬浮大纲」或面板里的眼睛按钮。选择保存为属性 `bn-outline`。

#### 任务

- **任务就是普通 Markdown。** 元数据以表情字段写在行尾,顺序不限,随库同步:

  | 字段 | 表情 | 字段 | 表情 |
  |---|---|---|---|
  | 创建 | ➕ | 开始 | 🛫 |
  | 完成 | ✅ | 计划 | ⏳ |
  | 取消 | ❌ | 截止 | 📅 |
  | 优先级 | 🔺 ⏫ 🔼 🔽 ⏬(高 → 低) | 图标 | 正文行首的 emoji |

- 输入 `[]` 加空格即建任务,自动盖今日 ➕ 戳;勾选复选框自动盖/撤 ✅ 日期,阅读视图里也能直接勾。
- **记账日期默认隐藏。** 笔记里只显示正文、📅 截止和优先级;五个时间戳(➕ ✅ ❌ 🛫 ⏳)仍完整保存在行内,在阅读视图、实时预览、源码模式中隐藏,光标所在行始终显示全文。设置 → 任务 →「任务行显示日期字段」可全部显示;任务视图卡片上的 ➕/✅/❌ 标签跟随同一开关。
- **编辑弹窗** —— 描述、状态、优先级、图标、四个日期;保存只重写那一行。命令「编辑光标处任务」、悬停工具条或点击卡片进入。
- **悬停工具条**:设图标 · 编辑 · 转为子页面。转子页面保留全部行内字段,`[[内链]]` 与 `[名称](路径.md)` 都识别。
- **任务视图。** 运行「打开任务视图」,首次自动创建 `任务视图.md`,内含代码块渲染三个视图,任务变化自动刷新,阅读与实时预览通用:
  - **工作台** —— 待办 / 今日到期 / 已逾期 / 重要 / 今日完成 / 本周完成,今日聚焦,优先级分布,最近完成。
  - **看板** —— 待办 / 已完成 / 已取消三列;拖卡片换列自动盖 ✅/❌;点卡片编辑。
  - **四象限** —— 重要 × 紧急;拖卡片换象限自动补齐或清空对应字段。

#### 同步与手机

- 全部设置都在库根目录的 `Beautify.md` 里。同步工具带来新副本时——即使 Obsidian 没有报告这次写入——插件每 10 秒以及窗口获得焦点时核对文件时间戳,变化即自动采纳:顺序、图标、隐藏规则立即生效,无需重启。万一文件列表还是没跟上同步来的内容,运行「Beautify: 重新读取 Beautify.md(以磁盘为准)」立即按磁盘内容刷新。本地改动永远不会覆盖一份尚未采纳的副本;`Beautify.md` 还没同步到或只到了一半的设备上,插件按默认设置运行,不创建也不改动该文件,等真正的配置到达后再采纳——用默认值建出的笔记会比真配置新,会在同步中胜出。
- **Remotely Save 同步按钮。** 安装了 [Remotely Save](https://github.com/remotely-save/remotely-save) 时,状态栏有一个刷新按钮,点击立即同步,同步进行中图标旋转(设置 → 通用)。手机端把命令「立即同步(Remotely Save)」加到工具栏即可。Obsidian 自己放在状态栏的那个云朵属于核心插件 Sync,不用官方同步的话把它关掉即可。
- 支持 **iOS / Android**。目录页面、排序(**设置排序**弹窗每行有 ▲ ▼ ⤒ ⤓ 按钮;长按菜单里的移动项需在 设置 → 排序 打开「移动菜单项」)、图标、隐藏规则、新建子笔记(长按菜单)、视图模式、任务、点按式悬浮大纲都可用;编辑弹窗的「优先级」下拉可以在不拖拽的情况下分配四象限。依赖悬停的功能——任务行工具条、面包屑子文档菜单——在触控上不触发。

### 设置一览

| 分组 | 内容 |
|---|---|
| 通用 | 界面语言、状态栏同步按钮(Remotely Save) |
| 页面与子笔记 | 子页面模板、首页模板、子项计数、内链创建即子页面、面包屑子文档、别名 |
| 排序 | 拖拽排序、移动菜单项 · *维护*:移除失效目录的排序 |
| 交互 | 双击展开、隐藏此项菜单项、收藏、最近打开、空首页退格删除 |
| 隐藏文件 | 隐藏规则、显示被隐藏的文件 |
| 图标 | 新文档自动图标、清除全部图标 |
| 视图 | 自动切换视图模式及属性名、**悬浮大纲**、最少标题数 |
| 任务 | 任务管理、**任务行显示日期字段**、任务视图 |

### 从旧版本升级

首次启用自动迁移,无需手动操作:

- 来自 **Branch & Order** 或旧版 **Beautify**:设置原样导入;旧排序文件自动转换,原文件移入回收站。
- 来自 **Branch Note** + **Explorer Order Editor**:分别导入各自的 `data.json` 与排序笔记。
- 排序数据以与目录结构同形的树保存,图标内联在节点上;旧的扁平格式自动转换,转换前的原始数据保留在笔记的 `indexBackup` 字段作为恢复备份。

> 命令前缀从 `branch-order:` 改为 `beautify:`,绑定过快捷键的请重新绑定。

### 技术说明

全部为可读的原生代码,不内嵌任何压缩产物;任务模型参考 [obsidian-tasks](https://github.com/obsidian-tasks-group/obsidian-tasks)。所有设置分槽存放在 `Beautify.md` 的 ` ```json ` 块里;排序槽是一棵与库结构同形的文档树,`children` 即目录结构,节点可带 `icon`,`order: true` 表示该目录的子项顺序是保存的手动排序。启动带自诊断:健康时静默,异常持续约半分钟才提醒——启动慢不算异常。

---

## License · 许可

MIT — full text in [LICENSE](LICENSE). The behaviour of the ordering and page cores follows [elfmedy/branch-note](https://github.com/elfmedy/branch-note) and [vcarus/obsidian-explorer-order-editor](https://github.com/vcarus/obsidian-explorer-order-editor) (both MIT); neither author participated in or endorses this plugin.

MIT,完整文本见 [LICENSE](LICENSE)。排序与页面核心的行为基准来自 [elfmedy/branch-note](https://github.com/elfmedy/branch-note) 与 [vcarus/obsidian-explorer-order-editor](https://github.com/vcarus/obsidian-explorer-order-editor)(均 MIT);两位原作者未参与或背书本插件。
