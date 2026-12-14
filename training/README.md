# 小都经营短剧台词实验

这组文件用于检查一个具体问题。给定委托、事实、前文和动作，小模型能不能把一条糟糕台词改成老板或小都真正会说的话？

**结论**　LoRA 在这批留出场景上更偏好预设的正稿，实际续写仍然丢失事实，有时会换人说话。因此只保留为本地研究模型，线上没有加载这份 LoRA。

## 实际做过的训练

采用[通义官方模型 Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct)，下载自[通义 ModelScope 仓库](https://modelscope.cn/models/Qwen/Qwen2.5-0.5B-Instruct)。底座使用 Apache 2.0 许可，保存在独立实验目录的 `qwen/LICENSE`。本次对注意力层新增的低秩矩阵做有监督微调，底座冻结。未读取豆包权重，也没有用第三方编剧系统的剧本、私有用户会话、线上作品或任何外部模型输出做权重蒸馏。

- [原创语料](scenes.jsonl)包含 32 场虚构经营冲突、224 轮对白与表演动作，每场另写 1 条失败台词和失败原因。它们没有经过市场验证或专业法律审核。角色为委托方老板与外部财税顾问小都。
- 训练用 24 场，留出 8 场，按整场隔离。每个训练案例生成逐句续写任务，另有 1 次以反例为输入的改写任务。共 168 条续写和 24 条改写。提示中提供事实卡和当前动作，不提供目标句、反例原因和后续对白。反例仅作为待改文字进入改写提示。
- RTX 2060，PyTorch 2.7.1+cu126，Transformers 4.57.6。第 9 至 24 层注意力的 Q、K、V、O 投影增加秩 8、缩放系数 16/8 的适配器。更新 720,896 个参数，三轮共 144 个 AdamW 更新步。每轮训练损失依次为 4.435、3.969、3.597。
- 底座与适配器分别校验 SHA-256。导出的 `adapter.safetensors` 为项目内 LoRA 模块格式，需搭配 [line_editor.py](line_editor.py) 加载。已用另一个进程重载，全部评测结果及生成字符串和训练后完全一致。

## 如何读结果

[实测记录](line-editor-report.json)包括训练参数、分组、输入、原模型和微调结果，保留所有失败，不删除跑题输出。训练超参数固定后跑同一批留出集。指标为单次小样本实验，未做多随机种子、真人盲评或线上转化实验。

| 同一批留出题 | 原模型 | LoRA |
|---|---:|---:|
| 56 句续写平均负对数似然 | 4.891 | 4.360 |
| 8 句改写平均负对数似然 | 4.856 | 4.402 |
| 同一提示下正稿比反例更受模型偏好 | 3/8 | 7/8 |
| 6 场新题自由生成时同时保留两个指定词 | 0/6 | 0/6 |

前两项先对每句的目标词元含结束符取平均，再对各句等权平均，越低说明模型越倾向参考答案。第三项先去掉反例输入，在同一段前文下分别比较正反文本的平均负对数似然。它衡量从现有选项中识别正稿的能力，无法推导模型能独立写好多少条。

例如鲜奶订阅已经顺延，小都原应追问再送的十瓶是补货还是送礼。模型却写出“您这句里，奶字没读。”这类输出会让观众迷失。

[另外六个新案例](controlled.jsonl)在主实验后编写，用来检验事实保留。自由生成只收到情境、动作和两个必提词。两个模型都没有同时保留两词。词面命中不等于业务正确。补充实验用作者预写的多个短语排列出候选，先过滤缺词句子，再由模型选取平均负对数似然最低的一句。两组入选句都会含两个词，这是固定规则的结果。详见[对照输出](controlled-report.json)，其中 `free` 是自由生成结果，`selected_from_fragments` 是短语组合的选择结果。

本目录的 [line-review.json](line-review.json) 为另一套轻量排序器的报告。它由 [train-line-review.mjs](../scripts/train-line-review.mjs) 从相同语料单独训练，与 LoRA 的结果分开统计。

## 复核与复现

以下命令在 `studio` 根目录执行。仅核实报告使用 Python 3.12 标准库，无需下载。

```powershell
python -B training/verify_results.py
python -B training/verify_results.py --local ../training-lab/line-editor
```

第二条还会核实本机适配器和重载结果。已训练机器可用以下命令离线重评和试写。输出目录写在仓库同级的 `training-lab`，报告保存于 `line-editor` 子目录。

```powershell
$py = "../training-lab/.venv/Scripts/python.exe"
& $py -B -X utf8 training/line_editor.py eval
& $py -B -X utf8 training/line_editor.py demo --case games
& $py -B -X utf8 training/controlled.py
```

换机器时，以下准备步骤适用于 Windows x64、CPython 3.12 和适配 CUDA 12.6 的显卡驱动。依赖下载约 2.8 GB，公开模型约 1 GB，磁盘还需容纳解压后的环境。下载脚本仅取固定文件并逐个校验摘要。微调、试写、评测均仅读取本地文件。训练目录需使用尚未存在的路径，以便保留前次结果。

```powershell
python -m venv ../training-lab/.venv
$py = "../training-lab/.venv/Scripts/python.exe"
& $py -m pip install -r training/requirements.txt
& $py -B -X utf8 training/fetch_base.py
& $py -B -X utf8 training/line_editor.py check
& $py -B -X utf8 training/line_editor.py train --out ../training-lab/reproduction
& $py -B -X utf8 training/line_editor.py eval --out ../training-lab/reproduction
& $py -B -X utf8 training/controlled.py --out ../training-lab/reproduction
```

新训练会另存报告，不修改仓库中的首轮实验记录。硬件、驱动、依赖或算子变化可能带来小幅差异。自定义试写可传 `demo --input scene.json`。格式取语料中单行 JSON，`bad.line` 从 1 起计，`lines` 中该位置的 `text` 可留空，试写程序只使用前文、目标角色、动作和 `bad.text`。
