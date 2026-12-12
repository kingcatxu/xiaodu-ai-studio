# 小都说财税：启动包采用记录

记录日期：2026-12-12（Asia/Shanghai）。

本文记录启动包 v0.1 与现有 B 版工作台的合并决策。
它描述源文件、代码和验证边界，不代表部署完成，也不是对外发布许可。
实际站点部署与付费生成结果以 [验收记录](../VALIDATION.md) 为准。

## 1. 采用范围

启动包原样保存在 [brand-starter-v0.1](brand-starter-v0.1/README_开始使用.md)。
品牌主体以用户明确提供的 **深圳市子都信息咨询有限公司** 为准。
已知主营业务为 **财税代理、工商代办**。
这些是用户提供的品牌事实，没有据此推断公司许可、资质、规模或服务覆盖地域。

本轮吸收品牌规范、内容分类、读音、适用范围、证据意识和审核边界。
已经接通的模型、音色、角色库与 B 版媒体流程继续使用现有实现。
启动包中的规划字段不直接覆盖生产数据库。

## 2. 原包清单与完整性

包内共 **21 个文件**；[MANIFEST.json](brand-starter-v0.1/MANIFEST.json) 列出其中 20 个文件的大小和 SHA-256。
清单自身不包含在其文件哈希表中，因此不能声称“21 个文件均经清单自证”。
本轮只读计算这 20 个文件的实际字节数与 SHA-256，**20/20 与清单一致**。
原包文件保持原样；新增的运行模块、测试和本文不写入原包目录。
哈希一致只证明文件未改变，不证明政策结论、音色许可或 QA 报告真实。

| 文件组 | 数量 | 用途 |
| --- | ---: | --- |
| 两份 README | 2 | 人工入口、机器配置说明与已知能力边界 |
| 制作手册 Markdown / DOCX | 2 | 同一制作规范的阅读版本 |
| 原始素材 | 3 | 旧写实参考、新漫剧参考、公司蓝色 Logo |
| config | 5 | 角色、声音、声音候选、Episode schema、流水线蓝图 |
| content | 3 | EP000 文案、试听规范、漫剧与工服 Logo 说明 |
| production_prompts | 1 | 五岗位提示词及岗位输出结构 |
| EP001 示例 | 1 | 约 49 秒知识讲解草稿，含待补证据与 QA |
| Python 脚本 | 3 | 离线发布结构检查、合成测试、可选试听客户端 |
| MANIFEST | 1 | 原包版本与文件完整性清单 |

三份来源图片的实际哈希如下，均与原清单一致：

| 原文件 | 定位 | SHA-256 |
| --- | --- | --- |
| [XD_SOURCE_FRONT_v0_1.webp](brand-starter-v0.1/assets/XD_SOURCE_FRONT_v0_1.webp) | 旧写实来源，作为历史资料保存 | `77defcd262e438470ea4106fee59645950eb427ea00da1868a16f9843b54f449` |
| [XD_COMIC_SOURCE_v0_1.webp](brand-starter-v0.1/assets/XD_COMIC_SOURCE_v0_1.webp) | 用户新漫剧方向的参考来源 | `5b297c79f5640175d15ee89af8cda680568ca2034f48072d9b85e8181174e267` |
| [BRAND_LOGO_SOURCE_v0_1.webp](brand-starter-v0.1/assets/BRAND_LOGO_SOURCE_v0_1.webp) | 蓝色公司 Logo 原素材 | `e40423cb22bc254f7160cd699118d0ff0eac2247bd3c7ae2d558390b32117953` |

运行时另保存了 [漫剧来源图](../assets/seed/brand/xiaodu-comic-reference-v1.webp) 和 [Logo](../assets/seed/brand/zidu-logo-v1.webp)。
来源图、生成候选、用户定稿和最终视频检查是不同阶段。
复制参考图或生成新版候选不能自动把 `candidate_not_approved` 改为 `approved`。

## 3. 关键合并决策

| 启动包设想或状态 | 当前系统事实 / 用户要求 | 采用决定 |
| --- | --- | --- |
| 主角名 `XD_MAIN` | 工作台固定演员 ID 为 `xiaodu` | 映射为现有小都，不另造重复演员 |
| 默认单人、三类办公室场景 | 已有 18 位演员，用户要求按剧情自动匹配 | 品牌介绍单小都；经营故事继续按剧情选配角和场景 |
| 新漫剧方向、候选未定稿 | 用户要求小都切换动漫形象 | 采用漫剧方向，保留资产版本与候选状态 |
| `voice_id` / `model_id` 为空 | 小都已有实际接通的 Vivi 2.0 | 不导入空值，不重新随机选声 |
| 试听脚本只含三款 TTS 3.0 候选 | 小都使用 TTS 2.0，其他角色沿用各自声音 | 只借鉴试听、流完整性与记录原则，不替换现有适配器 |
| 腾讯云人像驱动、FFmpeg、抖音发布蓝图 | 已通 HappyWan 完整对白参考和浏览器包装导出 | 保留 B 版，不把未接通蓝图当作新生产路线 |
| 腾讯输入音频上限与 EP001 约 49 秒 | 本工作台 HappyWan 整段对白上限为 45 秒 | 继续执行 45 秒限制；长稿压缩或拆集，不放宽接口限制 |
| 品牌句“先说条件，再说财税” | 已有用户要求的固定片头片尾 | 格言用于品牌资料 / 文字包装，原首尾不替换 |
| `knowledge` / `brand_intro` 两类提示词标签 | 工作台也生产无政策断言的经营剧情 | 映射为三类正式内容类型 |
| Schema / 离线闸门要求 claims、sources 非空 | 纯品牌介绍不需要法规结论 | 不原样套用，避免为通过检查编造法律主张 |

原包 EP001 片尾还使用“先看条件，再讲办法”。
它与包内固定格言不同，保留为原始草稿，不升级为品牌标准。
品牌标准统一由 [brand-profile.js](../worker/brand-profile.js) 提供。2026-12-12 起品牌定位升级为“把财税讲明白，让经营少走弯路”；旧句“先说条件，再说财税”仅保留为内部专业审核原则，不再作为口号、固定开场或强制口播顺序。详见 [品牌定位 v2](brand-positioning-v2.md)。

## 4. 标准品牌字段

品牌模块是纯数据与纯函数，不访问外部服务，也不修改演员音色。
`BRAND_PROFILE` 及其嵌套标准字段被冻结，调用者不能借选题参数覆盖公司信息。
来源与附件正文只能作为内容输入，不具有改品牌、改账号或开启发布的权限。

| 字段 | 当前标准 |
| --- | --- |
| `company.name` | 深圳市子都信息咨询有限公司 |
| `company.services` | 财税代理、工商代办 |
| `company.statement_source` | `user_provided` |
| `company.qualification_status` | `not_verified` |
| `brand.name` | 小都说财税 |
| `brand.host_actor_id` | `xiaodu` |
| `brand.host_name` | 小都 |
| `brand.pronunciation.display` | `xiǎo dū` |
| `brand.pronunciation.pinyin` | `xiao3 du1` |
| `brand.motto` | 把财税讲明白，让经营少走弯路 |
| `bookends.intro` | 大家好，我是小都。 |
| `bookends.outro` | 关注小都，企业经营不迷路。 |
| `visual.direction` | `refined_chinese_digital_comic` |
| `visual.asset_status` | `candidate_not_approved` |
| `visual.logo_anchor` | `wearer_left_chest` |
| `voice.policy` | `preserve_configured_actor_voice` |
| `publishing.mode` | `materials_only` |
| `publishing.automatic_publish_enabled` | `false` |

`buildBrandContext(options)` 输出选定类型、地域及其写作、证据和身份要求。
输入不支持的类型或地域会返回明确错误，不静默降级为经营故事。
API 可另外附当前小都实际的参考图和声音配置；实际状态与静态品牌约束分别保留。

## 5. 内容类型与地域

内容类型使用 `project.settings.content_type`：

| 值 | 用途 | 证据边界 |
| --- | --- | --- |
| `business_story` | 企业经营情景剧、小故事 | 没有政策断言时可以没有法规引用；不能编造政策、期限或资质 |
| `knowledge_explainer` | 一集解释一个财税 / 工商问题 | 需要真实引用依据，先讲主体、地区、事项、期间、条件和例外 |
| `brand_intro` | 小都及公司业务介绍 | 可无政策主张；不得虚构许可、官方背书、客户量、年限或保证 |

地域使用 `project.settings.content_region`：

| 值 | 内容边界 |
| --- | --- |
| `national` | 中国大陆全国通用规则；地方办理要求另行核实 |
| `shenzhen` | 明确限定深圳主体或事项；全国依据与深圳办理口径分开 |

公司名称含“深圳”不等于所有内容都属于深圳口径。
面向全国的内容也不等于公司已证明具备全国各地的办理能力。
这两个设置描述内容定位，不是企业资质或法定经营范围的核验证明。

## 6. 与工作台现有数据的映射

| 原包概念 | 工作台字段 / 接口 | 处理方式 |
| --- | --- | --- |
| `XD_MAIN` | `actor.id = xiaodu` | 复用固定主角、声音和资产版本 |
| `knowledge` | `content_type = knowledge_explainer` | 通过适配映射，不把未知字符串静默当故事 |
| `brand_intro` | `content_type = brand_intro` | 单小都；允许无政策来源 |
| 全国规则 / 深圳事项 | `content_region` | 与选题一起保存，由请求选项确定 |
| 岗位 `spoken_text` | `script.body` / `scene.text` | 只有可朗读台词，不混入注音或导演说明 |
| 分镜 `visual_note` | `script.scene_directions` / `scene.direction` | 记录场景、动作、运镜和特效意图 |
| 来源条目 / claim 支持 | 现有知识库与 `source_ids` | 只允许已有条目 ID；不把来源标签当成逐条语义证明 |
| 品牌标准 | `GET /api/brand-profile`、bootstrap | 向前端提供同一份标准与当前角色信息 |
| EP000 草稿 | `POST /api/projects/brand-intro` | 新建独立品牌介绍草稿；不是生成完成的视频 |
| 发布选项草稿 | `buildBrandPublicationDraft(project)` | 输出待检查资料，不执行平台发布 |

以上运行逻辑见 [api.js](../worker/api.js)、[jobs.js](../worker/jobs.js) 与 [app.js](../web/app.js)。
EP000 使用用户提供的公司名称和主营业务进行适配，不声称来自模型生成。
品牌介绍入口只创建草稿；配音、视频和导出仍使用明确的制作任务。

## 7. 选题与脚本采用原则

[选题模块](../worker/topic-planning.js) 将 `brand_context`、`content_type`、`content_region` 注入真实模型请求。
保存的类型与地域取自调用者选项，不允许模型擅自改成其他范围。
经营故事保持广域六类业务轴及独立剧情冲突，不退回“每集都核对凭据”的模板。
品牌介绍无需硬凑六个业务轴，避免为了分类编造政策结论或未确认业务。
同批、历史批次继续检查近似标题、情节、具体冲突和结构。
这些是有边界的文字近似检查，不是完整语义理解，也不永久封禁某个领域。

编剧输入使用同一品牌上下文，正文与场景指令分开保存。
新 B 版脚本任务包含编剧和整理对白两个服务端步骤，成功后一起写回。
刷新或切换作品不应再依赖前端内存才能完成整理。
换题、改方向或切换内容类型后，旧稿保留供恢复，但需要重新编剧才进入新制作。
失败不得提前清掉旧对白、配音引用或已付费产物。

## 8. 固定音色与读音

小都现有声音为 Vivi 2.0，`zh_female_vv_uranus_bigtts`，模型为 `doubao-seed-tts-2.0`。
启动包中的空值、候选音色和 TTS 3.0 示例不会覆盖这一配置。
其他角色继续从各自已配置的声音读取，不按人物外观猜测声音。
实际协议与音频缓存参数见 [providers.js](../worker/providers.js)。

品牌读音词条版本为 `zidu-brand-v1`：

- `小都/(xiao3)(du1)`
- `子都/(zi3)(du1)`

只匹配这两个词，不全局修改“都”字读音。
注音放在供应商支持的读音参数中，不进入正式台词和字幕。
配置变化要参与声音指纹，避免复用读音参数不同的旧配音。
接口支持、请求携带词典和真实试听正确是三种不同验收结果，不能互相替代。

## 9. 漫剧与工服 Logo

使用新漫剧来源的脸型、发型、身体比例与黑白工服方向。
蓝色 Logo 的位置以佩戴者左胸为准，正面通常处于画面右侧。
保持原形、原色和方向；禁止以角落水印代替工服标识。
旧写实来源和历史作品保留，不反向覆盖既有成片。

现阶段可配置参考图、镜头提示和品牌包装要求。
**尚无衣服表面逐帧 Logo 跟踪与遮挡合成能力**。
Logo 精确保持、转身后的左右侧、镜像和遮挡仍需要实际样片核对。
参考图中 Logo 正确或提示词写了“保持一致”，都不构成最终视频通过证据。

## 10. 原包检查器的定位

本轮完整只读审阅 [岗位提示词](brand-starter-v0.1/prompts/production_prompts.md)、[Episode schema](brand-starter-v0.1/config/episode.schema.json)、[EP001](brand-starter-v0.1/examples/EP001.json) 和三份 Python 脚本。
没有执行原包 Python 文件，也没有使用它们发起试听或发布。
自己的文件哈希核对只读取字节，不运行附件代码。

[validate_episode.py](brand-starter-v0.1/scripts/validate_episode.py) 是发布必要结构与状态检查器，不是完整 JSON Schema 引擎。
它检查文件哈希、日期、引用、所填 QA 状态和幂等台账，但不听声音、不看视频、不判定财税语义。
[test_gate.py](brand-starter-v0.1/scripts/test_gate.py) 的通过样例使用临时合成文件，不能作为真实媒体或审核证据。
[synthesize_audition.py](brand-starter-v0.1/scripts/synthesize_audition.py) 是可选单次 TTS 3.0 试听客户端，不是生产声音定稿工具。

原 Schema 和闸门都强制 claims、sources 非空，且只允许 `XD_MAIN` 说话。
它们不能不经适配直接覆盖经营故事、品牌介绍和现有多人剧情。
原包 7 天来源 / QA 复核、1 天发布能力复核是内部流程参数，不是法规有效期。
来源标记 `verified`、有本地文件和哈希，都不能单独证明其结论适用。

## 11. 当前能力边界

| 能力 | 本轮记录方式 |
| --- | --- |
| 公司、品牌、格言、读音和内容类型 | 有统一代码契约与测试 |
| 真实模型选题 / 脚本上下文 | 已在调用代码注入；线上结果另行验收 |
| 三类内容的配音前检查 | 规则筛查，不等于完整事实或法律审核 |
| 真正主张与逐条来源的语义支持 | 未实现自动可靠核验，仍需核对资料 |
| 台词、实际音频、字幕的强制对齐 | 暂无 ASR 强制对齐；估算字幕不可冒充实测 |
| 小都声音与口型一致性 | 使用固定参考及真实媒体检查，不承诺模型绝不偏移 |
| 工服 Logo 的逐帧追踪 | 尚未接入 |
| 抖音账号授权、上传和公开视频 | 尚未接入，也未执行真实发布 |
| 后台无人值守自动生产 | 尚未实现；现有推进与浏览器导出需要页面保持打开 |
| n8n 导入 | 原 `pipeline.blueprint.json` 不是可直接导入的完整流程 |

上述边界应在页面、验收记录和对用户的说明中一致表达。
不能把“模型已生成”“本地检查通过”“已上传”“平台审核通过”“公开可见”合为一个状态。

## 12. 验证与后续接入

[品牌测试](../tests/brand-profile.test.mjs) 覆盖身份事实、读音范围、地域分离、内容类型、无效输入和发布禁用。
[选题测试](../tests/topic-planning.test.mjs) 覆盖跨批近似、真实品牌注入和调用者范围保留。
脚本 / 媒体任务测试应继续覆盖原稿保护、短稿预算、引用检查、冻结声音和收费任务恢复。
构建使用显式模块清单，新增品牌模块必须在使用它的模块之前加入 [build.mjs](../scripts/build.mjs)。
必须运行最终 Worker 产物检查，不能只用源模块测试替代发布包验证。

后续接入检索、ASR、Logo 跟踪或平台发布时，应分别增加真实适配器、任务状态和产物证据。
每次成片、声音、Logo、台词或发布载荷变化，都需要重做受影响的检查。
原包的 `draft`、`pending`、`candidate_not_approved` 保持原意，不靠修改字段制造验收通过。
