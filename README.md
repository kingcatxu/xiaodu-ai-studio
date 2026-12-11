# xiaodu-ai-studio

小都说财税 · AI 短视频生产工作台

这是原生三主题视频生产工作台的 Sites 部署版本，保留 18 位固定演员、52 个原始素材与 3 段原包样音。生产访问由 ChatGPT Sites 的仅所有者策略控制。

## 可用功能

- 项目与选题、脚本及分镜编辑，真实 D1 云端保存；版本快照、导入/下载、恢复、并行修改冲突保护。
- 原始演员、固定音色标识与样音试听；素材上传到私有 R2，支持音视频 Range 播放。
- 模板或 AI 选题/脚本、角色台词拆分、批量生产；火山方舟文本和视频模型读取真实服务目录，豆包语音按官方协议及已绑定音色展示。
- 多轨时间轴、片段选择/分割/裁剪/移动/音量、预览、字幕与品牌角标。
- 豆包语音 3.0 为固定角色生成新台词；按实际音频帧计算时长；Seedance 使用固定人物参考图和已生成的配音生成视频镜头。
- HappyWan 整段有声视频：支持人物参考图配合音色参考，或配合完整对白音轨；同一剧本可以创建两个独立对比项目。返回文件按真实 MP4 轨道检查声音、尺寸、时长，原声在预览与逐帧导出中保留。
- 持久化分步任务、断点继续、并发请求锁、服务商任务 ID 留存与文件转存。生成素材与脚本仅在输入项目版本仍匹配时写回。
- 默认使用浏览器逐帧解码、Canvas 叠字与 WebCodecs 编码，视频写入固定帧时间戳，原始配音由 OfflineAudioContext 按 48 kHz 混音，输出真实 MP4。编码器按实际能力选择并记录，不支持时明确报错；兼容实时录制由用户手动选择。结果上传到 R2，并生成 SRT、脚本 TXT 和项目资料 ZIP。
- 规则检查、当前版本人工审核、发布草稿；配置自有发布网关后手动发送视频并核验回执。
- 专业暗色、运营浅色与荧光绿创作者主题。

## 本次部署边界

Sites 的部署协议是 Cloudflare Worker ES module，原工程的 Python 服务和 FFmpeg 子进程未在站点内运行。文本、配音与视频适配器直接请求用户已配置的模型服务。设置页区分凭据已保存、目录读取成功和实际生成验证；视频目录验证不等同于付费生成权限验证。

自动生产由打开的工作台逐步推进，页面关闭后进度保留，重新打开后可继续。没有常驻后台调度器；最终浏览器合成需要页面保持打开，最多 180 秒/40 MB。逐帧合成的等待时间取决于设备，编码帧包数和时间戳逐项核对；手动兼容实时录制的帧率与同步会受设备负载影响。Seedance 单个 AI 镜头最多 30 秒，HappyWan 整段任务最长 45 秒、单文件最多 40 MB。HappyWan 字幕时间暂按剧本估算、默认关闭，校准后再启用。原样音仅对应原包三句台词，不替代新台词的语音合成。生成模板不冒充 AI 生成或政策核验。发布必须有同版本人工审核、有效成片与网关真实回执。

## 开发与构建

需要 Node.js 24 或更新版本，Worker 无 npm 运行时依赖。浏览器逐帧导出使用随站点部署的 Mediabunny 1.66.7（MPL-2.0），版本、来源与许可证位于 web/vendor/，不在运行时加载第三方 CDN。

```bash
git clone https://github.com/kingcatxu/xiaodu-ai-studio.git
cd xiaodu-ai-studio
npm test
node tests/frontend.mjs
npm run build
npm run validate
npm run dev -- --port 3000
```

普通本地开发打开 `http://localhost:3000`。在 ChatGPT Work 中使用 Sites 托管的 `sites-preview start <checkout-path>` 与其返回的地址。两者使用 scripts/local-bindings.mjs 的 SQLite/文件适配器；生产使用平台提供的 D1/R2。不要把预览数据库复制到生产。

构建将 web/、worker/ 与原始 assets/seed/ 媒体打包进 dist/server/index.js。原始图片与声音逐字节保留。部署迁移位于 drizzle/，只建表和索引，不在生产请求中执行 DDL。迁移元数据一并复制到 dist/.openai/drizzle/。

## 凭据与服务

XIAODU_CONFIG_KEY 是原生 Sites Secret 中的 32 字节 Base64 AES-GCM 密钥。用户从设置页提交的服务凭据只在服务端加密保存，响应不回传明文，不存入浏览器持久存储。不要删除该密钥，否则已保存凭据无法解密。

文本服务默认适配火山方舟 HTTPS Chat Completions；可以使用站点环境变量 XIAODU_LLM_API_KEY、XIAODU_LLM_MODEL、XIAODU_LLM_BASE_URL 覆盖界面设置。额外兼容域名通过 XIAODU_ALLOWED_LLM_HOSTS 明确允许。服务地址按允许列表校验；请求不跟随重定向。真实测试记录见 VALIDATION.md；不会因保存或测试模型配置而向社交平台发布。

HappyWan 使用独立加密配置，不复用火山方舟密钥。填写业务空间专属地址和对应 API Key，模型由官方协议目录自动列出。配置格式检查不代表账号鉴权成功；实际有声视频保存后才标记生成已验证。接入说明、模式选择与测试边界见 [HAPPYWAN.md](HAPPYWAN.md)。

发布网关使用 multipart video 与 metadata，加 Idempotency-Key。只有回执包含 published 状态、发布 ID 与 HTTP(S) 链接时才记为完成。网关调用超时后应先核查目标，防止重复发布。

## 目录

- web/: 用户界面与浏览器导出器。
- worker/: D1 数据访问、API、内容流程、加密服务设置与入口。
- assets/seed/: 用户原始演员媒体。
- drizzle/: 只追加的数据库迁移。
- scripts/: 可复现构建、受管预览、测试适配器。
- tests/: 真实 SQLite 的接口与版本/审核/凭据/文件集成测试。

应用记录保存在私有服务端；修改演员或知识来源会使引用项目的旧审核失效。仅切换主题和画布辅助项不会提升内容版本。

当前功能同步自私人站点源提交 `5afd8df888c8a0eadf82950c46d6e5a970afd382`。HappyWan 接入已部署；真实 A/B 生成仍需在私人站点配置对应业务空间和 API Key，具体验证边界见 VALIDATION.md。
