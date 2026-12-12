# 参考 Open AI Canvas 的改造记录

研究日期：2026-12-12  
参考版本：[`ddcat-ai/open-ai-canvas@1d30d601eecaa2645fd9bdd430836d72417353e6`](https://github.com/ddcat-ai/open-ai-canvas/tree/1d30d601eecaa2645fd9bdd430836d72417353e6)

本记录依据参考项目的实际代码、编剧与审阅文档整理。**“参考项目具备”不代表“小都工作台已经实现”。** 研究结论、实施目标和本分支验收状态分别列出；未完成验收的能力不计作交付。没有运行参考项目的付费视频生成，也没有以其演示内容推断生成成功率或传播效果。

## 1. 借鉴重点

优先借鉴可编辑的生产对象、阶段审阅、实际生成参数、局部重做、版本依赖和剪辑工程。画布是组织这些对象的界面形式；只有增加节点和连线，不能解决一次成片后无法修改的问题。

### 已核实的参考实现

| 能力 | 参考源码 | 核实结果与实施启示 |
| --- | --- | --- |
| 阶段编排与放行 | [drama_orchestrator.go](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/internal/app/drama_orchestrator.go) 的 `advanceEpisode`、`mediaHeld`、`sampleBlocked` | 剧本、提示词、审阅、视频、合成分开推进。支持先做剧本、逐集审阅和样片后继续；应让用户在收费媒体生成前检查具体产物。 |
| 真实进度 | [drama_workflow.go](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/internal/app/drama_workflow.go) 的 `dramaWorkflowSnapshot` | 总览从集、段和任务状态聚合；过期成片不算已完成。界面应说明当前阶段、阻塞原因和可执行下一步。 |
| 剧本与分镜结构 | [prompts.go](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/internal/production/prompts.go) 的 `PlanPrompt`、`ScriptPrompt` | 大纲含梗概、开场与结尾；分镜含角色数组、说话人、动作、起幅、景别、运镜、道具和时长。用户已有剧本与 AI 改编原文采用不同约束。 |
| 多人出镜与角色资料 | [models_drama.go](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/internal/model/models_drama.go) 的 `DramaShot`、`DramaCast` | `CastIDsJSON` 记录入画角色，`Speaker` 记录当前说话人；同时管理造型、场景和道具。一个人说话不意味着画面里只能有一个人。 |
| 请求与参考素材一致 | [drama_segment_video.go](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/internal/app/drama_segment_video.go) 的 `prepareDramaSegment` | 根据模型能力计算参考图/音频容量，首帧占图片名额，并记录每项是否实际发送。角色库存在不等于对应图片已进入生成请求。 |
| 连续性处理 | 同上 `dramaSceneCut`、`prepare`；[timing.go](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/internal/production/timing.go) 的 `ShotScene.CutsAfter` | 最新实现允许并行出片，或按场景在换场时断开尾帧；使用场景 ID、昼夜、内外和时间跳转判断。尾帧不应强行锁住反打或新场景的构图。 |
| 段提示词与手稿 | [segment_writer.go](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/internal/production/segment_writer.go) 的 `SegmentWriterPrompt`；`applySegmentPrompt` | 视频提示词由已定镜头表派生，保留台词、镜序、时间码与真实参考编号。手稿与 AI 新稿分开，避免重新生成覆盖人工修改。 |
| 版本与下游失效 | [repository_drama.go](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/internal/repository/repository_drama.go) 的 `SaveDramaSegmentEdits`、`invalidateDramaSegment` | 事务内检查 revision；改动标记相关视频及成片过期，取消旧排队任务，保留历史素材。参考实现的非并行模式仍会使后续全部段过期，可进一步精确到实际依赖。 |
| 旧任务与恢复 | `drama_segment_video.go` 的 `applySegmentVideo`、`ReprocessDramaSegmentVideo` | 付费完成但已过期的结果进入历史 Take，不覆盖新稿；生成成功而抽帧/后处理失败时重放原结果，不再请求模型。 |
| 非破坏性剪辑 | [episode-cut.ts](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/web/src/lib/drama/episode-cut.ts) 的 `EpisodeCut`、`CutEdit` | 工程保存素材引用、顺序、源入出点、拆分、变速、字幕、音量、配乐和叠加；剪辑调整不需要重新生成全部视频。 |
| 真实合成 | [drama-cut-render.ts](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/web/src/services/drama-cut-render.ts) 的 `renderEpisodeCut`；[timeline_render_plan.go](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/internal/app/timeline_render_plan.go) | 浏览器与后端各有真实编码合成路线。剪辑界面上的修改必须进入实际导出参数，不能只改变预览。 |

## 2. 本项目的设计选择

以下为适配小都工作台的原创实施设计，不宣称参考项目已有相同产品开关。

### 按内容类型设计开场与收尾

| 类型 | 开场默认方向 | 收尾默认方向 | 品牌片段 |
| --- | --- | --- | --- |
| 漫剧 | 异常、情境、冲突或声音冷开场 | 伏笔回收、反转余波、连载悬念 | 长片头默认关闭，可选小角标 |
| 短剧 | 人物正在行动与具体障碍 | 关系、认知或处境发生变化 | 独立尾卡可选，可调时长 |
| 情景剧 | 日常场景与人物关系 | 包袱回收和人物反应 | 不挤占表演与包袱 |
| 口播 | 具体问题、案例、结果或反常识 | 可执行建议，可选互动引导 | 可用简短身份条 |
| 小故事 | 人物愿望、生活细节与阻碍 | 情绪落点、呼应或有铺垫的反转 | 可只留署名或角标 |

叙事策略与品牌素材是两类配置。用户已写好的开场、结尾和旧项目品牌资产应保留；切换类型不能悄悄覆盖。片头片尾时长应纳入总时长预算。

### 多人镜头进入数据与请求

出镜角色数组与当前发言人分离；对剧情类内容，分镜应有建立人物关系、冲突或共同反应的同框镜头。多人存在必须落实到站位、朝向、视线、行动与道具归属。单人特写仍可服务剧情；口播不强制加入多人。

例如，三人同框可以让一人在前景看合同、一人在中景推证据、一人在后景门口观察。角色同时存在于一个空间内，画面才有互动信息。换机位时维持人物和物件状态，重新指定构图；换场时断开不适用的首帧续接。

参考调度方法：[blocking-playbooks.md](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/builtin/curated/packages/zen-drama-storyboard/references/blocking-playbooks.md)。

### 质量审阅有证据，保留不同风格

- 人物有明确愿望、阻力、筹码和代价；生活细节承担叙事作用。
- 反转由前文事实支持，并改变认知、关系或处境；不能凭空添加证据消除此前代价。
- 心理变化外化为可拍动作、物证或明确声音；人物的信息边界和台词动机一致。
- 钩子提出的期待有对应兑现；不要用夸张标题代替故事推进。
- 审阅建议指向具体镜头、原句与理由；结构缺陷、工艺建议和审美偏好分开。
- 不把每场必反转、固定节奏或固定高潮设为跨题材门槛。声音/文字钩子、生活流留白、喜剧重复包袱都可以成立。
- 自动检查不等于成片验收，也不产生可信的“爆款概率”。真实观众留存、完播和互动需要发布后数据验证。

参考方法：[选题迭代](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/builtin/curated/packages/emma-topic-development/SKILL.md)、[故事与剧本核查](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/builtin/curated/packages/zen-drama-review/references/rubric-story-script.md)、[去套路审阅](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/backend/builtin/curated/packages/zen-drama-review/references/anti-template-repair.md)。这些文档作为研究资料使用；其海外长篇短剧默认值不直接用于本项目。

## 3. 技术边界与尚不能据此宣称的能力

- 参考项目 Go 服务和服务器 FFmpeg 不能直接运行在 Sites Worker；本项目应沿用实际可运行的媒体服务与浏览器导出，不将 UI 改造说成已部署服务器编码器。
- 多角色提示词和参考图提高控制能力，不能保证每次生成的脸、站位、嘴型和声音都正确。最终验收必须检查视频本身。
- 某些供应商限制参考图数量或图生视频与声音参考组合；超限/缺失不能默默伪装成全部参考已使用。
- 参考项目有完整画布、3D 预演、跨设备同步、媒体队列等能力；本次阅读并不意味着这些功能已移植。
- 连续性模式、版本依赖、自动重试、素材缓存都应在实际调用边界验证；仅有字段或提示词不算流程闭环。

## 4. 本分支实施与验收对照

本分支已把下列能力接入 v2 导演稿的界面、数据与任务流程。表中的“已实现”指代码与操作链已经接入，不等于已经部署或已通过真实生成品质验收。实际测试运行记录见 [VALIDATION.md](../VALIDATION.md)，操作与接口说明见 [导演工作台使用说明](director-workbench.md)。

| 本项目目标 | 当前实现与代码落点 | 验证范围与仍需检查的边界 |
| --- | --- | --- |
| 五类形式与自适应开场、收尾 | `worker/story-craft.js`、`worker/branding.js`、`web/app.js`：新建稿默认 v2；漫剧、短剧、情景剧、口播、小故事各有默认策略，可显式选择；不统一添加固定问好和关注，不扣固定 7 秒 | `tests/story-craft.test.mjs` 覆盖策略、旧包装去除及用户自写文本保留。第 2 节提出的独立可调尾卡、身份条并未全部作为新编辑器移植；本轮交付的是策略配置及现有品牌资产兼容 |
| 选题、剧本与创作结构 | `worker/topic-planning.js`、`worker/jobs.js`：题材、内容目标、风格和历史去重进入 AI 输入；`script.story_design` 保存处境、得失、钩子、铺垫、转折、兑现、结尾、观众期待；对白与导演说明分开 | `tests/topic-planning.test.mjs`、`tests/story-craft.test.mjs` 检查输入、字段、预算与错误处理；不据此断言内容一定精彩，也不把知识讲解强制戏剧化 |
| 多人同框与实际参考素材 | 镜头 `actor_id` 与 `visible_actor_ids` 分离；`direction` 保存站位、互动、动作、景别、叙事作用、铺垫、兑现、连续性和 `scene_cut`。`worker/jobs.js` 实际发送全部同镜演员参考图，并单独处理不说话的演员 | `tests/story-craft.test.mjs`、`tests/director-workflow.test.mjs` 覆盖图片与音轨引用、静默角色和请求范围。构图、脸、视线、道具和口型仍取决于上游模型；“同框人数”不是实际画面检测结果 |
| 剧本、分镜与成片分别审阅 | `worker/workflow.js`、`worker/api.js`：批准绑定对应内容指纹，修改后显示过期；当前剧本与分镜未通过时阻止付费配音和视频。界面提供分阶段确认、备注和撤回 | `tests/director-workflow.test.mjs`、`tests/director-ui.test.mjs` 覆盖批准、失效、并发与提交前检查。成片确认是审片记录；当前导出入口检查时间轴就绪与浏览器能力，未强制要求 `final` 已批准 |
| 选中镜头生成与重做 | `worker/jobs.js` 按 `scene_ids` 提交独立 HappyWan 请求，保存逐镜回执，再替换所选镜头；其他镜头与素材保留。界面支持待更新、勾选或单镜生成 | `tests/director-workflow.test.mjs` 覆盖真实请求构造与模拟供应商响应；每个镜头不再被要求重复整片首尾。模拟响应不能验证供应商生成质量 |
| 稿件历史与镜头 Take | `worker/db.js` 自动存档变更前的工程，也可命名检查点、查看和恢复；每镜保存素材版本与输入签名，支持采用历史 Take | `tests/director-workflow.test.mjs`、`tests/director-ui.test.mjs` 及现有任务回归覆盖版本保护、局部替换与素材过期。当前镜头列表保留最近 20 个 Take；不宣称无限版本存储 |
| 异步任务与费用重复保护 | `worker/jobs.js` 保存服务商任务 ID、参考素材与结果；内容版本冲突不覆盖新稿；允许的失败路径查询或恢复旧结果，无法确认的 TTS 结果不会被自动重试成第二次请求 | 任务与导演工作流测试覆盖回执复用、重试限制和恢复稿审阅。取消本地流程不能保证撤回已被上游接受的请求 |
| 非破坏性剪辑与真实导出 | `web/app.js` 编辑真实视频的顺序、源入点、长度、拆分与原声音量；`web/cloud-export.js` 将当前时间轴编码为 MP4，保留源素材；导出登记校验项目版本 | `tests/director-ui.test.mjs`、`tests/frontend-export.mjs` 覆盖编辑参数与浏览器合成路径。需要支持编码的浏览器并保持页面打开；未移植服务器 FFmpeg |
| 字幕校准与原生声音 | 字幕初始估时并默认关闭，允许逐句改文字、起点和时长；手工字幕进入 MP4 与资料包 SRT。仍有估时条目时标草稿。TTS 仅作对白参考，导出保留 HappyWan 原声，不重复叠加 | `tests/director-workflow.test.mjs` 覆盖手工与估时 SRT 共存、全部校准后文件名及音轨引用。没有新增 ASR 自动对齐；准确性仍须听片校准 |
| 旧稿、人物和品牌资产保留 | 历史工程不自动强迁移；升级创建独立导演稿，旧作品与视频保留。当前稿保存已审阅人物形象快照，避免角色库切换影响进行中的镜头；资料包列出同镜静默演员和实际参考音频参数 | 品牌、形象、历史兼容与导演工作流测试覆盖相关数据保护。旧整片不会被伪装成一组已生成的独立新镜头；新外观需在新的编剧或规划过程中审阅 |
| 可解释的结构质量报告 | `worker/story-craft.js` 与 `worker/workflow.js` 输出代码、严重程度、镜号或文本证据及建议；剧情缺少关系镜在分镜阶段阻断，其余艺术判断保留人工审阅 | 不把结构检查当作视觉检测、事实联网核验或爆款预测，`probability` 保持 `null` |
| 完整无限画布、3D 预演与连续性引擎 | 本轮未移植。采用六阶段编辑工作台；连续性与换场信息进入提示，未新增自动尾帧续接、跨设备协作或常驻媒体队列 | 不因参考项目具备这些功能就计入本项目交付；不把字段存在说成自动保证镜头连续 |
| 真实视频品质与传播表现 | 本次升级尚未制作真实付费验收样片 | 需要实际生成、完整看片与后续观众数据；不能以自动化测试、结构报告或参考项目演示推断品质、留存或爆款概率 |

## 5. 许可证与来源保留

参考仓库的 [LICENSE](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/LICENSE) 为 MIT，版权人为 `Copyright (c) 2026 ddcat and Open AI Canvas contributors`。[NOTICE](https://github.com/ddcat-ai/open-ai-canvas/blob/1d30d601eecaa2645fd9bdd430836d72417353e6/NOTICE) 另列 3D World Engine 与第三方材料说明；内置方法包也有各自 LICENSE。

本文为架构与创作方法的归纳，没有成段复制参考源代码或手册。若后续复制实质代码、文档或资源，应在相应目录保留其完整版权和许可，并核对该组件自己的许可证。固定 commit 用于追溯本次研究依据，不表示参考项目后续版本不会变化。

