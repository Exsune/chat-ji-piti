# dataset/ — 鸟鸣数据集

这个目录是 chat鸡䴙䴘 唯一的内容来源：**25 种鸟、71 段真实鸣叫**，全部来自 [iNaturalist](https://www.inaturalist.org/) 上由观鸟者上传、并被社区鉴定为「研究级（Research Grade）」的观察记录。

> 这些录音不是本项目录制的，也不是无主素材。每一段都有各自的作者和 CC 许可，使用、转载或再分发前请先读 [CREDITS.md](CREDITS.md)。

## 一览

| 项目 | 数值 |
| --- | --- |
| 物种 | 25 种（21 种各 3 段，4 种各 2 段） |
| 片段 | 71 段 |
| 音频总体积 | 约 6.63 MiB（6,953,544 字节） |
| 单段时长 | 3.5–16.0 秒，平均 12.2 秒 |
| 音频格式 | MP3 · 单声道 · 44.1 kHz · 64 kbps |
| 许可分布 | CC BY 4.0 × 56 · CC0 1.0 × 10 · CC BY-SA 4.0 × 5 |
| 数据快照 | 2026-12-24 生成（`manifest.json` 的 `meta.generatedAt`） |

物种名单：小䴙䴘、乌鸫、麻雀、白头鹎、珠颈斑鸠、家燕、大山雀、画眉、四声杜鹃、大杜鹃、普通翠鸟、戴胜、大斑啄木鸟、纵纹腹小鸮、欧亚鸲、夜莺、蓝山雀、苍头燕雀、黑枕黄鹂、绿头鸭、原鸡、红耳鹎、暗绿绣眼鸟、喜鹊、丹顶鹤。

## 目录结构

```text
dataset/
├─ manifest.json      # 网站读取的完整数据（物种、片段、署名、翻译）
├─ manifest.js        # 同一份数据的 JS 包装（window.__JI_PITI_MANIFEST__），让 file:// 直接打开也能工作
├─ CREDITS.md         # 逐段署名表：录音者、许可、观察记录、录制日期
├─ README.md          # 本文件
└─ audio/
   └─ <slug>/
      └─ <nn>-<soundId>.mp3
```

例如 `audio/tachybaptus-ruficollis/01-189790.mp3` 是小䴙䴘的第 1 段片段，原始声音编号为 189790。

## 为每段录音做了什么

构建脚本 `scripts/build_dataset.py` 对每个物种执行同样的流程：

1. **筛选**：只向 iNaturalist API 查询 `research` 质量等级、且声音许可为 `cc0`、`cc-by`、`cc-by-sa` 的观察记录，按 API 投票排序取前两页（最多 30 条候选）；每条观察记录只取它的第一个合规声音。
2. **下载**：mp3 / m4a / ogg 格式排在前面，其次才是 wav / flac；单个文件超过 28 MB 跳过，只分析前 12 分钟。
3. **挑最热闹的一段**：以 8 kHz 单声道解码，每 0.25 秒统计一次能量，找出能量最高的一小段窗口（大概就是鸟叫最密集的地方）；如果整段本来就不足 16 秒，就整段保留。
4. **剪辑**：裁成 3–16 秒，切掉 100 Hz 以下低频，两端分别加 0.2 秒 / 0.45 秒淡入淡出避免爆音。
5. **响度归一**：`loudnorm=I=-18:TP=-1.5:LRA=11`，让 71 段录音在手机外放和耳机里音量接近。
6. **转码**：单声道 44.1 kHz MP3，64 kbps，并重新解码校验时长与完整性。
7. **写清单**：生成 `manifest.json`、`manifest.js` 与 `CREDITS.md`。

因此这里的 MP3 **不是原始录音**，而是经过剪辑、响度归一和重新编码的改编版本。按照许可要求：

- **CC BY 4.0**（56 段）：保留署名，注明做过修改——本目录与 `CREDITS.md` 即为此而设。
- **CC BY-SA 4.0**（5 段）：同样署名、注明修改，改编后的音频片段继续以 CC BY-SA 4.0 提供。
- **CC0 1.0**（10 段）：公有领域，仍列出录音者与来源以示感谢。

「鸟语翻译」（`clip.translation`）是写死在 `scripts/build_dataset.py` 里的中文段子，属于本项目原创的恶搞文案，不是对鸟鸣含义的翻译，也不来自 iNaturalist。

## manifest.json 结构

```jsonc
{
  "meta": {
    "name": "chat鸡䴙䴘 鸟鸣数据集",
    "version": "1.0.0",
    "generatedAt": "2026-12-24",
    "speciesCount": 25,
    "clipCount": 71,
    "clipFormat": "MP3 · mono · 44100 Hz · 64k",
    "source": "iNaturalist (research grade, CC0 / CC BY / CC BY-SA)",
    "licenseNote": "……"
  },
  "species": [
    {
      "id": "tachybaptus-ruficollis",
      "nameZh": "小䴙䴘",
      "nameEn": "Little Grebe",
      "scientificName": "Tachybaptus ruficollis",
      "inatId": 4731,
      "taxonUrl": "https://www.inaturalist.org/taxa/4731",
      "note": "图鉴里的一句物种小注……",
      "clips": [
        {
          "id": "tachybaptus-ruficollis-01",
          "file": "audio/tachybaptus-ruficollis/01-189790.mp3",
          "duration": 3.6,                 // 秒
          "sizeBytes": 29301,
          "translation": "这片水塘，我承包了。",
          "source": {
            "provider": "iNaturalist",
            "soundId": 189790,
            "observationId": 74320952,
            "observationUrl": "https://www.inaturalist.org/observations/74320952",
            "author": "Zinogre",
            "authorLogin": "zinogre",
            "authorUrl": "https://www.inaturalist.org/people/zinogre",
            "licenseCode": "cc-by",       // cc0 | cc-by | cc-by-sa
            "license": "CC BY 4.0",
            "licenseShort": "CC BY",
            "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
            "recordedOn": "2021-04-17",
            "location": "……",
            "originalUrl": "……",
            "originalFormat": "mp3"
          }
        }
      ]
    }
  ]
}
```

- `clip.file` 是相对 `dataset/` 的路径；网站上拼成 `dataset/<file>`。
- `manifest.js` 内容为 `window.__JI_PITI_MANIFEST__ = { ... };`，与 `manifest.json` 由同一脚本同一次写出。改数据请改脚本并重新生成，不要只手改其中一个。
- 网页运行时只读清单和 MP3，不会向 iNaturalist 或任何其他服务器发请求。

## 重新生成 / 增删物种

需要 Python 3.10+ 和 ffmpeg（脚本只用标准库）。

```bash
# 全量重建：会清空并重写 dataset/audio、manifest.json、manifest.js、CREDITS.md
python scripts/build_dataset.py --ffmpeg /path/to/ffmpeg

# 只调试一个物种，输出到临时目录，不碰正式数据集
python scripts/build_dataset.py --ffmpeg /path/to/ffmpeg --only 小䴙䴘 --out /tmp/birdtest

# 并发数（默认 3）
python scripts/build_dataset.py --ffmpeg /path/to/ffmpeg --workers 4
```

物种名单、学名、iNaturalist 分类 ID、图鉴小注和鸟语翻译都在 `scripts/build_dataset.py` 顶部的 `SPECIES` 列表里。对国内访问来说 iNaturalist API 偶尔会超时，脚本已带重试与 `curl` 回退；构建日志里被跳过的候选（过短、下载失败等）属于正常现象。

## 署名与更正

- 完整逐段署名见 **[CREDITS.md](CREDITS.md)**（网站「鸟鸣图鉴」和「关于」对话框里也有入口）。
- 原始录音的版权始终属于各录音者；本项目只按 CC 条款使用其片段。
- 如果你是某段录音的作者，希望更正署名或将其从本项目移除，请提交 Issue，我们会尽快更新清单并重新生成。
