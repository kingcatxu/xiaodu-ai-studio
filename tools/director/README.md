# 竖屏短剧离线导出

这是交付成片使用的本地工具。它在隔离的 Chromium 实例里调用项目的逐帧 MP4 编码器，使用本地素材，运行期间不提交生成任务。浏览器工作台的常规“导出”继续保留原声。附加的配乐、语音均衡和按气口估时的字幕只在这套工具的导演混音模式生效。

## 自检

在仓库根目录执行 `node tools/director/export.mjs .local/qa --check`。默认生成三个合成测试镜头，核验视频轨、音轨、时长、画面帧数、双封面和发布包。使用安装在标准位置的 Chrome 或 Edge，其他路径可通过 `XIAODU_BROWSER` 指定。需要支持 WebCodecs 的新版浏览器和 Node 24。

## 合成

在仓库根目录的 `.local` 下为每个版本新建单独目录，例如 `.local/cut`。请使用本机可信文件，避免在目录内使用符号链接。再次执行会刷新 out 中的交付物。

- `snapshot.json` 使用当前作品的 `{project,assets,actors:[]}`，仅需保留本片的资料。需要包含 project.scenes、project.clips 和本片 video 轨道的素材信息。视频片段要依时间排列，连续且带原生音轨，不能额外启用独立音频轨。
- 每个视频文件按素材 ID 命名为 `<asset_id>.mp4`。
- `publish.json` 使用下例。横竖封面定位是镜头序号和镜头内秒数，序号从 1 开始。焦点为纵向裁切位置，0 靠上，1 靠下。
- 开启导演混音时，提供与镜头一一对应的 `lines.json` 数组。每条含 `speaker`、`text`、`emotion`、`action` 字符串。只有主动指定 `replaceAudio` 的镜头才替换实拍原声。例如 `{"3":0.2}` 用 ref03.mp3 从第三镜 0.2 秒处开始放音。请先听校。单独调整字幕可使用 `"timing":{"1":[0.5,5.3]}`，单位是镜内秒数。该时间设置不改变音轨。

如需指定字幕停顿，可在 `publish.json` 中添加 `"captionGroups":{"1":["谁签的字？","你看背面。"]}`。每组最多 13 个全角字，按顺序拼接后应与该镜对白完全相同，含标点。只设置需要调整的镜头，其他镜头仍会自动断句。

只需重配一句时，使用 `"replaceAudio":{"3":{"from":1.1,"to":2.4,"at":1.6}}`，将 ref03.mp3 的 1.1 至 2.4 秒放到第三镜的 1.6 秒处。选区两端各用 16 毫秒交叉淡化，原片其余声音保持不变。请把切点放在气口或静音处，核对口型和音量。

```json
{
  "title": "这张单子谁签的？",
  "description": "关店后，两个人拿出了同一张签收单。",
  "topics": ["#经营短剧", "#小都查账"],
  "coverLines": ["同一张签收单", "谁签的字？"],
  "seriesTitle": "小都查账",
  "directorMix": true,
  "portraitSource": [1, 2.0],
  "landscapeSource": [1, 2.0],
  "portraitFocus": 0.3,
  "landscapeFocus": 0.15,
  "width": 720, "height": 1280, "fps": 24
}
```

运行 `node tools/director/export.mjs .local/cut`。输出在 `.local/cut/out` 内。仅重新打包时使用 `--package`。工具不会上传文件，不会替你审核或发布。字幕按文字和声音能量估算，并非自动语音识别，需校对数字、错词、停顿、口型和遮挡。双封面默认为 3:4 和 4:3。
