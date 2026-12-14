# 编剧研究与复现

## 范围

`sources.json` 固定五个版本。767 个 Git blob 逐个复算对象哈希、文件 SHA-256 和清单摘要。其中 478 个文本文件切出 8,430 段，4,974 段命中至少一个关键词类别。自动分段包括源码、文档和辅助文本。分段数量不能代表方法数量，也不能证明每一行都经人工读懂。原仓库不会被执行。

每个仓库的根许可证保存在 `licenses/`。IBSEN 中另有单独许可的 data 目录，12 个对象只纳入文件盘点。源码检索库仅保存在研究机。外部样例、小说、真实客户作品和整套提示词均未导入对白训练集或发给线上角色。

## 从源方法到小都

路径与依据行写在 [23 张方法卡](../worker/writer-knowledge.js)。标题和业务规则为小都改编，链接用于定位来源，不表示上游项目做过这类财税委托，也不表示它们认可本项目。只有通过审核的自写说明可以进线上提示。自动索引未直接接入线上，避免把外部提示、范本或用户材料带入新剧。

| 参考 | 原方法 | 落地与限制 |
|---|---|---|
| [IBSEN](https://github.com/OpenDFM/ibsen) | 演员记忆、导演轮次与目标 | 在场区间、角色可见信息、同分支公开记忆、先后接话。局部复演由上一句原话触发，禁止无限多轮 |
| [Zenstory](https://github.com/zenstory-ai/drama-skills) | 主角诉求、开场危机、定稿与镜头动作衔接 | 选题须具体到委托，老板的错招有现实收益，镜头保留站位和证物交接 |
| [艾玛编剧](https://github.com/adoria111/emma-screenwriting-skills) | 期待、因果倒推、逐句精修 | 结局倒查信息来源，核验原句、金额、发言者和锁词。台词事实仍需人工判断 |
| [Screenwriting Skills](https://github.com/jtydhr88/screenwriting-skills) | 对立意愿、隐情、场景转折、停顿 | 小都用可核实的细节扭转选择，老板要付代价，镜头可以停在听者身上 |
| [Scriptforge](https://github.com/eastmoonzi/Scriptforge) | 人物上下文、对话顺序、Fountain 元素 | 角色记忆按集和分支筛选，按行对照、分幕阅读与导出。锁稿和行号绑定是本项目的约束 |

## 复核

在独立的研究目录 sources 下按仓库短名称保存 Git 快照，以 sources.json 的 commit 为 HEAD。IBSEN 也支持同一提交的 GitHub ZIP 与递归树元数据，命名为 ibsen.zip 和 tree.json。所有对象先验哈希再建库。命令的工作目录为小都源码根目录。

```sh
python research/build_library.py ../writer-research
python research/build_library.py ../writer-research --query 潜台词
node scripts/train-line-review.mjs --check
node --test tests/writer-knowledge.test.mjs tests/writers-director.test.mjs tests/writers-room.test.mjs
```

`library.sqlite` 的 files 表记载仓库、路径、SHA-256、长度和类型，sections 表记载行范围、标题、关键词标签与正文。重新生成前请使用独立目录。遇到上游更新时必须另做审查。

## 整剧对照

见 [试读协议](blind_protocol.md)。在隔离目录对两个版本运行相同的 script 任务，使用临时内存数据库。正式库仅在服务器内只读提供文字配置，评测限制请求目标和次数，日志只记录题目、公开成稿、请求档位、回执、耗时与用量，不保存推理正文。测试无需把账号或密钥写入源码。评测每个版本只跑一次，每个题材只有一个观察值。

`prepare_blind.py` 按内容哈希排列甲乙。`report.py` 读取本地独立试验目录、评审和训练记录，生成可离线试读的页面。样本的两个评分模型和生成评测用途不同，不能互相替代。
