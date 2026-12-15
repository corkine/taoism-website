# PRD：道经释义——划线、注释、选段问 AI 与独立文件 WebDAV 同步

## 1. 背景与目标

目前「道经释义」包含两个共享同一套道家典籍与 WebDAV 同步数据的客户端：

- **Flutter 客户端**：`corkine/cyberMeFlutter`（`lib/taoism/`，Riverpod + Freezed + SharedPreferences）
- **Web 客户端**：`corkine/taoism-website`（React + TypeScript + Zustand + localStorage）

现有体系已覆盖章节级（个人释义、章节问 AI）、分卷级（分卷定义、结构问 AI）与全书级（全文问 AI）。但阅读《庄子》《列子》等单篇较长的典籍时，缺少对**字、词、句、段**粒度的精读记录与讨论入口。

### 1.1 本期目标

1. **产品层面**：引入「划线 + 纯文本注释 + 选段问 AI + 划线汇总」，形成完整的四级阅读与 AI 研讨体系：

| 知识粒度 | 阅读记录 | AI 研讨 |
| --- | --- | --- |
| 字、词、句、段 | 划线与注释 | 选段问 AI |
| 章节 | 个人释义 | 章节问 AI |
| 分卷、篇章 | 分卷定义 | 结构问 AI |
| 整部典籍 | 整体阅读体系 | 全文问 AI |

2. **架构层面**：以划线为第一个业务域，落地**独立文件 + 记录级合并**的轻量同步机制，避免旧客户端覆盖新数据，同时修复同步期间编辑丢失与删除复活问题。

### 1.2 非目标（明确不做）

- 不做多色划线、标签体系、富文本/Markdown 注释、自动 AI 注释。
- 不重写或迁移现有 v2 备份文件 `/daoism_backup.json` 中的释义、分卷、AI 设置与快捷提问词。
- 不引入重型通用同步框架、完整 CRDT 库或额外后端服务，不引入 WebDAV `PROPFIND` / oplog 碎片文件。
- 复习/背诵页（如 Web 端 [ReviewChapterContent.tsx](file:///home/corkine/Desktop/taoism-website/src/components/ReviewChapterContent.tsx)）暂不支持划线编辑，仅在主阅读页提供。

---

## 2. 功能需求

### 2.1 原文划线与注释

保持现有道经释义克制的古籍排版风格，参考微信读书的轻交互：

1. **文本选择范围**：支持在主阅读页原文中选择任意连续文本（单字、词语、句子、同章内跨段落）。
2. **选中操作菜单**：选中后弹出轻量工具条，提供 4 个操作：
   - **划线**：立即创建一条无注释的划线。
   - **注释**：若该选区尚未划线，自动创建划线并打开注释输入框；若已存在完全相同的划线，直接打开编辑该划线注释。
   - **问 AI**：直接以当前选中文本打开 AI 对话，**不自动创建划线**。
   - **复制**：复制选中文本到剪贴板。
3. **视觉样式**：
   - 全站统一一种克制的下划线颜色（适配深浅色主题，呼应现有主题强调色，如朱砂红/暖灰），不提供颜色选择器。
   - **无注释划线**与**有注释划线**通过纯文本装饰区分（例如：纯划线用细实线下划线；有注释划线用虚线/双下划线或极淡底色），**禁止在正文中插入图标 `WidgetSpan` 或额外 DOM 占位元素**，避免破坏排版或导致选区偏移错位。
   - 注释默认不展开，不打断正文阅读流。
4. **点击已有划线**：点击已划线文本，弹出轻量浮层（Web 为 Popover/Modal，Flutter 为 BottomSheet），展示：
   - 原文摘录与当前注释（纯文本，用于记录读音、通假字、训诂或个人理解，不区分注释类型）。
   - 操作：**编辑注释**、**问 AI**、**取消划线**（删除，若带注释需二次确认或提供撤销）。
5. **边界情况**：
   - **重复划线**：在同一章同一位置对完全相同文本再次划线，不新建重复记录，直接定位/打开已有划线。
   - **重叠划线**：渲染时将区间拆分为原子片段叠加渲染；点击重叠区域时，若命中多条划线则列出供用户选择，或优先展示较短的一条并允许切换。
   - **无法定位的划线**：若极端情况下文本无法匹配原文，**禁止自动删除**，仍保留在数据中，可在「划线汇总」中查看、编辑与删除。
   - **Web《老子》首字下沉**：[ChapterContent.tsx](file:///home/corkine/Desktop/taoism-website/src/components/ChapterContent.tsx#L103) 对《老子》使用了 `first-letter:float-left`。当划线包含第 1 个字符时，需确保不会破坏首字排版（可在存在覆盖首字的划线时平滑降级或对首字单独处理）。

### 2.2 划线汇总与跳转

1. 在主阅读界面合适位置提供「划线/笔记」汇总入口（例如侧边栏 Tab 或顶部工具栏入口）。
2. 默认展示当前典籍的划线列表，支持切换查看「全部典籍」或「仅看有注释」。
3. 排序规则：按**书籍 → 章节 ID 升序 → 章节内原文出现位置升序**（无法定位的排在对应章节末尾，标注「原文未匹配」）。
4. 每条记录展示：章节标题、原文摘录、注释预览（如有）。点击后跳转到对应书籍与章节，并滚动/闪烁高亮到原文位置。

### 2.3 选段问 AI

**严格复用现有 AI 对话组件、流式响应、模型配置与多轮对话能力**，不另建独立 AI 系统：

1. **两种入口**：
   - 临时选中文字 →「问 AI」：携带选段上下文打开 AI 面板，不产生划线记录。
   - 点击已有划线 →「问 AI」：携带选段上下文 + 该划线已有注释打开 AI 面板。
2. **会话隔离策略**：
   - 现有两端切换章节不清空历史；但发起**新的选段问 AI**时，应自动开启新会话（或清空旧会话），避免上一话题的历史消息污染当前选段讨论。
3. **上下文构造**：
   - 系统提示词包含：当前典籍名称与章节标题、当前章节完整原文、明确标记为「当前讨论选段」的选中文本、当前章节个人释义（如有）、当前划线注释（如有）。
   - 引导 AI 围绕选中片段展开训诂/语境/义理分析，结合全章理解，而不泛泛翻译整章。
   - 对话界面顶部展示清晰的**选段上下文引用条**（可折叠长选段），让用户明确当前讨论焦点。
4. **选段专用快捷词**：
   - 现有默认快捷词（[prompt.ts](file:///home/corkine/Desktop/taoism-website/src/utils/prompt.ts#L79-L98)）面向整章，在选段模式下补充/切换为 3 个内置选段快捷词：
     - `字词训诂`：解释选段中的生僻字读音、通假字与词义。
     - `语境解析`：结合本章上下文，解析此句的含义与逻辑作用。
     - `评析注释`：结合我的划线注释（如有）进行点评与延伸思考。
5. **将 AI 回答保存为划线注释**：
   - 每条 AI 回复提供「存为注释」按钮，**必须由用户主动点击触发**。
   - 若来自「临时选段」，保存时自动先创建对应划线，再写入注释。
   - 若该划线**尚无注释**，直接写入并提示已保存；若**已有注释**，弹窗让用户选择「追加到末尾」或「替换原有注释」，严禁静默覆盖。
6. **代码复用点**：
   - Web：在 [useAIUIStore.ts](file:///home/corkine/Desktop/taoism-website/src/store/useAIUIStore.ts#L24-L26) 的 `PromptMode` 中新增 `{ kind: 'selection'; bookId: string; chapterId: number; text: string; occurrence: number; highlightId?: string }`，复用 [AIModal.tsx](file:///home/corkine/Desktop/taoism-website/src/components/AIModal.tsx)。
   - Flutter：扩展 [TaoismAIModal](file:///home/corkine/Desktop/cyberMeFlutter/lib/taoism/components/ai_assistant.dart#L13-L21) 接受可选的选段上下文参数，复用现有对话与流式逻辑。

---

## 3. 数据模型与跨端定位协议

### 3.1 原文数据一致性修复（前置项）

当前 [liezi_split.json](file:///home/corkine/Desktop/cyberMeFlutter/assets/taoism/liezi_split.json)（无 `\u3000\u3000`）与 [liezi.ts](file:///home/corkine/Desktop/taoism-website/src/data/liezi.ts)（含 `\u3000\u3000`）存在空白符差异，且两端对段落换行与缩进的渲染方式不同。实现前需：
1. 统一两端 `liezi` 的原始文本空白格式。
2. 定位算法本身做到**对所有空白字符不敏感**，从根源上免疫渲染层差异。

### 3.2 业务模型：`Highlight`

```ts
interface Highlight {
  bookId: string;      // 如 'zhuangzi' | 'liezi' | 'laozi' | 'yinfujing' | 'sunzi'
  chapterId: number;   // 章节 ID（1-based，与 Chapter.id 一致）
  text: string;        // 用户选中的原文文本（去除首尾空白，保留展示可读性）
  occurrence: number;  // 在本章归一化正文中的第 N 次出现（0-based）
  note: string | null; // 纯文本注释，无注释时为 null
  createdAt: string;   // ISO-8601 UTC 时间戳
}
```

### 3.3 归一化定位算法（两端完全一致）

不持久化字符偏移量，运行时按以下确定性算法计算高亮区间：

1. **归一化函数 `normalize(s)`**：移除所有空白字符（匹配 `/[\s\u3000]+/g`），返回归一化字符串 `norm` 及长度相同的映射数组 `normToRaw: number[]`（记录 `norm[i]` 在原始字符串 `raw` 中的字符索引）。
2. **创建划线时计算 `occurrence`**：
   - 将选区起点 `rawStart` 映射为最近的 `normStart`；
   - 对选中文本计算 `normTarget = normalize(selectedText).norm`；
   - 在章节归一化正文 `chapterNorm` 中从头查找所有 `normTarget` 的出现位置，统计起始位置 `< normStart` 的出现次数，即为 `occurrence`。
3. **渲染定位时反推原文区间**：
   - 在 `chapterNorm` 中查找 `normTarget` 的第 `occurrence` 次出现，得到 `[normStart, normEnd)`；
   - 通过 `normToRaw` 映射回原始字符串区间 `[normToRaw[normStart], normToRaw[normEnd - 1] + 1]`；
   - 若找不到第 `occurrence` 次，可做一次容错回退（当全章仅出现 1 次时取第 0 次）；仍找不到则标记为「未匹配」，仅在汇总列表展示。

---

## 4. 独立文件 WebDAV 同步协议

### 4.1 远端路径（扁平同级，零 `MKCOL`）

为彻底避免 WebDAV 创建子目录的 `MKCOL` 及其浏览器 CORS 限制，新集合文件与现有 v2 备份**平级存放**：

```
WebDAV/
├── daoism_backup.json       # 现有 v2 全量备份（保持不变）
└── daoism_highlights.json   # 新增：划线同步集合
```

- **路径解析规则**：
  - Web 端：`${cfg.url}/daoism_highlights.json`。
  - Flutter 端：取 `cfg.path` 所在父目录 + `/daoism_highlights.json`（默认 `cfg.path = '/daoism_backup.json'`，解析结果同为 `/daoism_highlights.json`）。
- 未来若迁移释义或分卷，沿用同级命名（如 `daoism_interpretations.json`）。

### 4.2 同步数据结构

```ts
interface SyncRecord<T> {
  id: string;        // 稳定 UUID v4
  revision: number;  // 逻辑版本号，从 1 开始，每次本地修改递增：Math.max(knownRev, 0) + 1
  deviceId: string;  // 客户端持久化生成的唯一 UUID
  updatedAt: string; // ISO-8601 UTC 时间戳（如 2026-12-15T08:50:00.000Z）
  deleted: boolean;  // Tombstone 删除标记
  value: T | null;   // deleted === true 时为 null
}

interface SyncCollection<T> {
  schemaVersion: number; // 当前为 1
  records: Record<string, SyncRecord<T>>;
}
```

### 4.3 确定性记录级合并规则（纯函数）

对两个 `SyncCollection<T>` 按 `record.id` 求并集。同一 `id` 双方均存在时，按以下严格顺序决胜：

1. `revision` 更大者胜；
2. `revision` 相同：`updatedAt` 字典序更大（时间更晚，统一 UTC ISO 格式）者胜；
3. `revision` 与 `updatedAt` 均相同：`deleted === true` 胜（删除优先，避免并发删除被静默复活）；
4. 仍相同：`deviceId` 字典序更大者胜。

该规则天然满足**幂等性、交换性、结合性**，两端实现 ~30 行纯函数，同一组输入必然产生完全一致的输出。第一版不做 Tombstone 自动清理。

### 4.4 协议版本保护

- 读取远端文件时检查 `schemaVersion`：
  - 若 `schemaVersion > SUPPORTED_SCHEMA_VERSION`（当前为 `1`），**立即中止同步并提示用户升级客户端**，严禁降级覆盖远端文件。
  - 若远端返回 `404`，视为空集合，首次上传时创建文件。

### 4.5 同步流程与并发保护（渐进增强）

1. **同步期间本地编辑保护（`mutationSeq`）**：
   - 本地每次增/改/删划线时递增内存计数器 `mutationSeq`，并标记 `highlightsDirty = true`。
   - 同步开始前记录 `startSeq = mutationSeq`；
   - 同步上传成功后，将远端合并结果写回本地时，**只合并未在本次同步期间再次被本地修改的记录**（或者直接用 `merge(latestLocal, remote)` 再判断）；仅当 `mutationSeq === startSeq` 时才清除 `highlightsDirty`，否则保持 dirty 触发下一轮防抖同步。
2. **条件写入（渐进增强）**：
   - `GET` 获取远端内容的同时尝试读取响应头 `ETag`。
   - 合并后执行 `PUT`：
     - 若远端曾返回非空 `ETag`，携带 `If-Match: <etag>`；若远端为 `404` 新建文件，携带 `If-None-Match: *`。
     - 若 `PUT` 返回 `412 Precondition Failed`，自动重新 `GET → merge → PUT`，最多重试 2 次；仍失败则报同步冲突错误供用户重试。
     - 若浏览器因 CORS 读不到 `ETag` 或服务端不支持条件头，**优雅降级为 `GET → merge → PUT`**，保证功能正常可用。
3. **触发时机**：
   - 复用现有自动同步开关（`autoSync`）：应用启动、切回前台（Web `visibilitychange` / Flutter `resumed`）、本地修改防抖（2~5s）以及用户手动点击同步按钮时，分别同步 v2 备份与 `daoism_highlights.json`，互不阻塞。

### 4.6 代码模块划分（薄架构）

两端各拆为 3 个清晰的小模块，避免过度抽象：

1. **`webdav_client`**：通用 `getJson(path) -> { data, etag }` / `putJson(path, data, { ifMatch?, ifNoneMatch? })`。
2. **`record_merge`**：`SyncRecord` 合并与 `Highlight` 归一化定位纯函数（无副作用，方便单元测试）。
3. **`highlights_sync`**：本地持久化（Flutter 单独 key 或扩展状态，Web 扩展 Zustand persist）、`mutationSeq` 变更追踪、防抖调度与错误状态管理。

> 顺带清理项：修复 Flutter [provider.dart](file:///home/corkine/Desktop/cyberMeFlutter/lib/taoism/provider.dart#L281-L285) 中 `updateWebDAVConfig` 未持久化的 bug，以及移除 [sync_logic.dart](file:///home/corkine/Desktop/cyberMeFlutter/lib/taoism/sync_logic.dart) 与 `provider.dart` 中重复的 `mergeTaoismData`。

---

## 5. 手动备份导入导出与兼容性

1. **旧客户端兼容**：旧版本只读写 `/daoism_backup.json`，不会触碰 `/daoism_highlights.json`，新划线数据完全安全。
2. **手动导出**：导出 JSON 保持 `version: 2, type: 'daoism_backup'` 主体不变，在顶层附加可选字段 `highlights: SyncCollection<Highlight>`。
   - 旧客户端导入该文件时会自动忽略未知的 `highlights` 字段，不报错；
   - 新客户端导入时，除恢复 v2 数据外，将 `highlights` 与本地划线做**记录级合并**（不粗暴覆盖本地新增划线）。
3. **手动导入旧备份**：导入不含 `highlights` 字段的旧 JSON 时，保留本地现有划线不清空。

---

## 6. 测试与验收标准

### 6.1 跨端共享测试样本（必须）

建立一份两端内容完全一致的 JSON 测试夹具（fixture），分别在 Dart（`flutter test`）和 TypeScript 中运行单元测试，覆盖：

1. **合并逻辑**：双端离线新增不同划线、一端改注释一端新增、双端改同一条注释（高 revision 胜 / 同 revision 晚时间胜 / 同时间删除胜 / 全相同 deviceId 胜）、一端删除另一端旧快照不复活、幂等/交换/结合律、未知高版本 `schemaVersion` 拒写。
2. **定位算法**：单字/词语/跨段落划线、含 `\u3000` 与 `\n\n` 差异的跨端定位、同章重复词按 `occurrence` 精准定位、无法匹配文本优雅降级不崩溃。

### 6.2 端到端验收清单

- [ ] Flutter 创建划线与注释 → Web 同步后精准渲染且样式克制（深浅色主题正常）。
- [ ] Web 创建跨段落划线 → Flutter 同步后精准渲染。
- [ ] 一端删除划线 → 另一端同步后正确移除，不会复活。
- [ ] 同步进行中用户继续划线/改注释 → 同步完成后新修改不丢失且自动触发下一轮同步。
- [ ] 服务端返回 412 时自动重拉合并并重试成功；拿不到 ETag 时正常降级同步成功。
- [ ] 断网/上传失败提示清晰，恢复网络后重试成功，不产生重复记录。
- [ ] 旧客户端修改 v2 释义并同步，不影响 `daoism_highlights.json`。
- [ ] 选中文字直接问 AI 不创建划线；已有划线问 AI 正确携带原文、选段与注释上下文。
- [ ] 将 AI 回答保存为注释时，已有注释会提示「追加 / 替换」，不静默覆盖。
- [ ] 划线汇总列表按书籍与原文顺序展示，点击可准确跳转原文位置；未匹配划线仍可见可删。
