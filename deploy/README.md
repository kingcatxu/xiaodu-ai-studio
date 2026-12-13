# 小都创作空间独立部署

本版基于 GitHub 提交 `2aaa38940fbcccf12946104508e14b08b1b362e4`，保留原来的 Sites 构建入口。独立站只运行 `scripts/serve.mjs`，不开放开发预览、QA 路由或外部存储服务。域名为 [xiaodu.zidutax.com](https://xiaodu.zidutax.com/)。

## 服务器布局

| 位置 | 用途 |
| --- | --- |
| `/opt/xiaodu-toonflow/studio` | Compose 配置和只读 runtime |
| `/var/lib/xiaodu-toonflow/studio` | 私有数据，属主 UID 1000，目录权限 0700 |
| `/etc/nginx/sites-available/xiaodu-toonflow` | 当前站点配置，转发至 127.0.0.1 的 13763 端口 |
| `/var/lib/xiaodu-toonflow-acme` | 证书续期验证目录 |

父目录名沿用服务器已有的数据盘挂载。Docker 启动检查依赖这两个挂载点，保留挂载关系。正式站容器为 `xiaodu-studio-studio-1`，重启后需要重新登录，作品和模型连接会保留。

## 6.0.11 经营短剧与抖音作品简介

新写经营短剧默认让两位当事人围绕一件事同场对戏。明确指定的角色、原稿和分支设定优先。新分镜按场次保持站位、参考图顺序和动作接续，明确换场或双结局回到起点时重新建立场景。实际视频仍按对白分段生成，需检查跨段的口型、站位和道具。已保存的旧片不会自动重拍。

写稿时可在同一次请求中生成独立的作品简介。打包优先使用成片对应版本的简介，缺失时尝试用该版本的剧情冲突和观众问题补充。没有可用文案时可在弹窗中填写。已保存成片中的对白和角色编号会被过滤，旧版本不读取新稿。离线导演工具仍可通过 publish.json 提供专门撰写的简介。

## 6.0.10 长稿恢复与成片保存

本次升级要同时更新 `dist/server/index.js` 和 `scripts/local-bindings.mjs`。只读容器内的 SQLite 临时表使用内存，数据库与 WAL 继续保存在原数据卷中。临时空间不足时请核对容器内存。媒体最后一步保存失败后，可重试已完成的本地提交，无需再次调用合成服务。

文本流分别限制首段可见文字等待 150 秒、内容停顿 75 秒、总计 420 秒。文本调用持有的任务租约会随进度刷新，防止另一窗口误接管。反向代理应容纳整次文本请求。旧版长剧遇到超时或结构错误且原稿人物能全部匹配时，可用原稿重新安排分镜。截断的预览不会作为成稿。若作品版本已变化，先核对当前稿。

选定拍摄批次可以在服务器内部向运行环境传入 `XIAODU_SHOOT_PLAN` 对象，包含 parallel、seconds、model、resolution、reaction 字段。默认不启用，只对新建的分镜视频任务生效。该限制按已提交的镜头秒数计算，不能替代供应商账单，也不涵盖其他作品、新建重拍任务或配音。任务编号未知时严禁自动重发。待服务商任务必须继续按原编号推进。浏览器常规导出与[本地导演混音工具](../tools/director/README.md)独立。

## 6.0.8 系列与常驻角色

首次读取会使用独立标记和事务仅补充 7 对新演员与肖像。保留既有角色、业务数据、声音设置和任务。系列版本与媒体审批独立，续集按起始作品和请求编号幂等创建。站点使用的账号需要具备豆包语音 2.0 与 3.0 的相应音色权限。详见[系列手册](../docs/series-608.md)。

## 6.0.7 演员与表演

首次读取作品时，站点为小都、宋然、唐医生、杜叔和邓工添加电影感 3D 形象。仅对仍使用原始默认图和描述的演员自动切换。保留旧形象、项目快照和配音配置。作品的镜头编辑页可以调整情绪、强度与动机。未生成的镜头在创建任务时规划表演，重试沿用该任务的计划。豆包 2.0 的内置 Vivi 音色可接收语气说明，其他音色以语速、停顿和视频动作指导为主。

## 构建和验证

在源码根目录使用 Node.js 24 或更新版本运行以下命令。

```sh
node scripts/build.mjs
node scripts/validate-artifact.mjs
node --test tests/*.test.mjs
node tests/frontend.mjs
node tests/frontend-export.mjs
docker run --rm --network none --user 1000:1000 -v "$PWD:/app:ro" -w /app node:24-bookworm-slim node scripts/check-standalone.mjs
```

最后一项在独立容器中临时创建账号与数据库，验证匿名访问限制、改密、重启、待导出任务和最后一条会话的删除。模型测试使用模拟响应。

## 发布文件

在 Linux 上从仓库根目录打包运行文件。压缩包不包含账号或业务数据。

```sh
mkdir -p dist/release/runtime/{dist/server,scripts,drizzle}
cp dist/server/index.js dist/release/runtime/dist/server/
cp package.json dist/release/runtime/
cp scripts/{serve,account,local-bindings}.mjs dist/release/runtime/scripts/
cp drizzle/0000_cloud_records.sql dist/release/runtime/drizzle/
cp deploy/{compose.yaml,nginx.conf} dist/release/
tar -C dist/release -czf dist/xiaodu-web.tgz runtime compose.yaml nginx.conf
```

仅首次初始化时，在可信本地运行 `node scripts/init-account.mjs /path/to/empty-private-dir`。将其中的 `account.json` 以 0600 权限和属主 1000 放入服务器私有数据目录，妥善保管本地 `login.txt`。更新时保留整个私有数据目录，尤其是 `records.sqlite`、`preview-key`、`account.json` 和 `bucket`。密钥文件用于解密模型凭据。

解压到应用目录，确认容器用户可读 runtime。运行 `sudo docker compose up -d --force-recreate`，在 Nginx 启用本目录的配置，核对证书路径并执行 `sudo nginx -t` 后再重载。单进程持有登录会话，不要对同一数据目录开启多副本。

## 日常操作

- 首次登录后，从侧栏底部的“账号设置”弹窗修改初始密码或退出登录。修改密码后需重新登录。“模型设置”可随时配置创作、语音和视频服务。新站包含角色与品牌参考资料，首次启动不导入示例作品或选题。
- HappyWan 的“业务空间 ID”可直接填写北京地域的 ws- 开头标识，也可粘贴业务空间专属域名或完整接口地址。其他地域请粘贴完整地址以保留地域。检查配置不会生成视频。
- 配好创作模型后，每次进入首页或点击“换一组”会调用一次模型，按服务商规则计费。灵感只在当前页面展示，离开首页即丢弃。选中并发送后才会创建作品。
- 简洁创作里讨论短剧后，说“先做一集”即可沿用刚才的方案。短剧写稿和精简时会核对小都与配角的实际台词。首稿缺少对话时会额外调用一次创作模型修订，仍不合格则保留原作品。需要改写单人稿时，点击“改成双人短剧”即可重新写稿并编排分镜。已有配音或视频的作品会先另存副本，制作中的任务需先完成或停止。
- 简洁创作中的经营短剧按完整对白分段。旧会话中可点击“用原稿打磨短剧”。系统会核对原稿人物、数字、对白轮次和篇幅，检测到删戏会请求一次补写。若两次都遗漏，且人物能唯一对应演员库，会保留原版对白，分镜需再确认。完整度检查无法代替人工审稿。
- 短剧最多 60 镜、10 分钟。预计每段不超过 45 秒、10 镜，预估供排演参考，最终时长取决于音视频。HappyWan 按镜头独立提交并计费，点击制作前请确认镜头数量。保持工作台打开，完成后浏览器将原声画面依次合成为一条视频。长短剧合成文件上限为 96 MB，普通上传仍为 40 MB。
- 口播等定长稿自动修订后仍超长时，可选“继续精简文案”让创作模型再改一次，或保留当前稿并延长至建议时长。延长时长会沿用当前文案整理分镜，不会重新生成文案。建议时长按 5 秒向上取整，最多 45 秒。实际配音仍需通过音频时长校验。
- 点击成片的“抖音发布包”可编辑标题、简介和话题，分别选择横竖封面的视频帧或本地图片。浏览器打包原视频、两张 JPG、文案和 JSON 后下载，封面与编辑内容不会上传或自动发布。
- 在创作和最终导出期间保持工作台打开。确认删除会同时停止已完成原片的待导出标记，制作中或本页正在合成时仍需先停止任务。
- 执行 `sudo docker logs --since 30m --timestamps xiaodu-studio-studio-1` 检查服务。创作失败记录只含错误类别和状态标记。遇到 `invalid_scene` 重新选择当前镜头，遇到 `invalid_followup` 编辑原需求后再发送。
- 登录后访问 `/api/health` 核对运行时和各服务配置。该接口不执行付费生成。
