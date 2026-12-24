#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Build the chat-ji-piti bird-call dataset from iNaturalist recordings.

For every configured species the script:
  1. asks the iNaturalist API for research-grade observations that carry a
     CC0 / CC BY / CC BY-SA licensed sound,
  2. downloads a few candidate recordings (one per observation),
  3. finds the most "active" stretch of birdsong, trims it to a short clip,
     normalises loudness and encodes a compact mono MP3 with ffmpeg,
  4. writes dataset/manifest.json (consumed by the website) and
     dataset/CREDITS.md (attribution required by the CC licences).

Only the Python standard library and an ffmpeg binary are required.

Usage:
    python scripts/build_dataset.py --ffmpeg /path/to/ffmpeg
    python scripts/build_dataset.py --ffmpeg /path/to/ffmpeg --only 小䴙䴘 --out /tmp/birdtest
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import math
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
from array import array
from datetime import datetime, timezone
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = Path(__file__).resolve().parent.parent
USER_AGENT = "chat-ji-piti-dataset-builder/1.0 (open-source bird-call parody site)"
INAT_API = "https://api.inaturalist.org/v1"

ALLOWED_EXT = {"mp3", "m4a", "wav", "ogg", "flac"}
PREFERRED_EXT = {"mp3", "m4a", "ogg"}
MAX_SOURCE_BYTES = 28 * 1024 * 1024      # skip gigantic uploads
MAX_SOURCE_SECONDS = 12 * 60             # only inspect the first 12 minutes
ANALYSIS_RATE = 8000                     # sample rate used for activity analysis
FRAME_SECONDS = 0.25
NOMINAL_WINDOW = 14.0                    # length of the busiest window we look for
MAX_CLIP_SECONDS = 16.0
MIN_CLIP_SECONDS = 3.0
OUTPUT_RATE = 44100
OUTPUT_BITRATE = "64k"
LOUDNESS_FILTER = "loudnorm=I=-18:TP=-1.5:LRA=11"

LICENSES = {
    "cc0": {
        "label": "CC0 1.0",
        "short": "CC0",
        "url": "https://creativecommons.org/publicdomain/zero/1.0/",
    },
    "cc-by": {
        "label": "CC BY 4.0",
        "short": "CC BY",
        "url": "https://creativecommons.org/licenses/by/4.0/",
    },
    "cc-by-sa": {
        "label": "CC BY-SA 4.0",
        "short": "CC BY-SA",
        "url": "https://creativecommons.org/licenses/by-sa/4.0/",
    },
}

# Curated species list. `note` and `translations` power the field-guide card
# shown in the chat UI; editions can be edited freely.
SPECIES = [
    {
        "id": "tachybaptus-ruficollis",
        "nameZh": "小䴙䴘",
        "nameEn": "Little Grebe",
        "scientificName": "Tachybaptus ruficollis",
        "inatId": 4237,
        "target": 3,
        "note": "体形圆滚滚的小型水鸟，受惊时会一头扎进水里。叫声像一串急促的小马嘶鸣。",
        "translations": [
            "这片水塘，我承包了。",
            "谁在岸上偷看我？",
            "今天也要努力摸鱼。",
        ],
    },
    {
        "id": "turdus-merula",
        "nameZh": "乌鸫",
        "nameEn": "Eurasian Blackbird",
        "scientificName": "Turdus merula",
        "inatId": 12716,
        "target": 3,
        "note": "城市草坪和公园里的常客。雄鸟全身乌黑、嘴呈橙黄色，歌声婉转多变。",
        "translations": [
            "这片草坪，现在归我了。",
            "天黑了，该我开演唱会了。",
            "刚才那声口哨，不是我吹的。",
        ],
    },
    {
        "id": "passer-montanus",
        "nameZh": "麻雀",
        "nameEn": "Eurasian Tree Sparrow",
        "scientificName": "Passer montanus",
        "inatId": 13851,
        "target": 3,
        "note": "离人最近的鸟邻居之一，脸颊有黑斑，喜欢成群结队地叽叽喳喳。",
        "translations": [
            "有米吗？没有米我可走了。",
            "叽叽喳喳叽——翻译：饭点了！",
            "这棵树是我的，那棵也是。",
        ],
    },
    {
        "id": "pycnonotus-sinensis",
        "nameZh": "白头鹎",
        "nameEn": "Light-vented Bulbul",
        "scientificName": "Pycnonotus sinensis",
        "inatId": 14621,
        "target": 3,
        "note": "头顶后部有一撮白毛，因此得名“白头”。叫声清亮，活泼好动。",
        "translations": [
            "早睡早起，白头到老。",
            "楼下的枇杷熟了没？",
            "今天也是元气满满的一天！",
        ],
    },
    {
        "id": "spilopelia-chinensis",
        "nameZh": "珠颈斑鸠",
        "nameEn": "Spotted Dove",
        "scientificName": "Spilopelia chinensis",
        "inatId": 1455918,
        "target": 3,
        "note": "脖子两侧布满黑白相间的“珍珠”斑点，常在窗台和草地上“咕咕—咕”地叫。",
        "translations": [
            "咕咕——咕，Wi-Fi 密码多少？",
            "我不是鸽子，再说一遍，我不是鸽子。",
            "窗台借我孵个蛋，谢谢。",
        ],
    },
    {
        "id": "hirundo-rustica",
        "nameZh": "家燕",
        "nameEn": "Barn Swallow",
        "scientificName": "Hirundo rustica",
        "inatId": 11901,
        "target": 3,
        "note": "春天北归、秋天南迁的候鸟，喜欢在屋檐下用泥巴筑巢。",
        "translations": [
            "春天到了，我回来打卡了。",
            "借你家屋檐住半年，不交房租。",
            "这里的虫子真香！",
        ],
    },
    {
        "id": "parus-major",
        "nameZh": "大山雀",
        "nameEn": "Great Tit",
        "scientificName": "Parus major",
        "inatId": 203153,
        "target": 3,
        "note": "头部乌黑、脸颊雪白，胸前一条黑色纵纹像系了领带。叫声清脆，常是“滴—滴—”的两声。",
        "translations": [
            "滴——滴——，扫码成功。",
            "领带一系，谁都不爱。",
            "花生瓜子给我留点！",
        ],
    },
    {
        "id": "garrulax-canorus",
        "nameZh": "画眉",
        "nameEn": "Chinese Hwamei",
        "scientificName": "Garrulax canorus",
        "inatId": 15156,
        "target": 3,
        "note": "眼周白色眉纹宛如画上去的一般，鸣声婉转嘹亮，被称为“林中歌手”。",
        "translations": [
            "这位朋友，你的眉毛画歪了。",
            "嗓门大，是因为我住得高。",
            "再唱一首，就一首。",
        ],
    },
    {
        "id": "cuculus-micropterus",
        "nameZh": "四声杜鹃",
        "nameEn": "Indian Cuckoo",
        "scientificName": "Cuculus micropterus",
        "inatId": 1904,
        "target": 2,
        "note": "叫声四声一组，听起来像“不如归去”，是初夏标志性的鸟鸣。",
        "translations": [
            "不如归去，不如归去……",
            "加班？不如归去。",
            "谁又在替我数叫声？",
        ],
    },
    {
        "id": "cuculus-canorus",
        "nameZh": "大杜鹃",
        "nameEn": "Common Cuckoo",
        "scientificName": "Cuculus canorus",
        "inatId": 1907,
        "target": 3,
        "note": "大家熟悉的“布谷鸟”，自己不筑巢，把蛋产在其他鸟的巢里。",
        "translations": [
            "布谷，布谷，该种地了！",
            "这窝蛋不是我的，但孩子是你的。",
            "谢谢招待，明年还来。",
        ],
    },
    {
        "id": "alcedo-atthis",
        "nameZh": "普通翠鸟",
        "nameEn": "Common Kingfisher",
        "scientificName": "Alcedo atthis",
        "inatId": 2599,
        "target": 3,
        "note": "体形小巧，背部和翅膀闪着蓝绿色金属光泽，常停在水边枝头伺机捕鱼。",
        "translations": [
            "鱼呢？我盯了半天了。",
            "别眨眼，我一下就抓到。",
            "今天的午餐是一条小银鱼。",
        ],
    },
    {
        "id": "upupa-epops",
        "nameZh": "戴胜",
        "nameEn": "Eurasian Hoopoe",
        "scientificName": "Upupa epops",
        "inatId": 20969,
        "target": 3,
        "note": "头顶有一排可开合的羽冠，像一把折扇，名字据说来自古代妇女的“胜”形头饰。",
        "translations": [
            "头可断，发型不能乱。",
            "本王的王冠呢？",
            "这草地里的虫子归我了。",
        ],
    },
    {
        "id": "dendrocopos-major",
        "nameZh": "大斑啄木鸟",
        "nameEn": "Great Spotted Woodpecker",
        "scientificName": "Dendrocopos major",
        "inatId": 17871,
        "target": 3,
        "note": "森林里的“鼓手”，用坚硬的嘴敲击树干找虫子，也用来宣示领地。",
        "translations": [
            "咚咚咚——有人在家吗？",
            "不是我在装修，是树在响。",
            "节拍器都没我稳。",
        ],
    },
    {
        "id": "athene-noctua",
        "nameZh": "纵纹腹小鸮",
        "nameEn": "Little Owl",
        "scientificName": "Athene noctua",
        "inatId": 19998,
        "target": 3,
        "note": "体形娇小、没有耳羽簇的小猫头鹰，白天也常站在枝头或电线杆上发呆。",
        "translations": [
            "谁？谁在白天吵我睡觉？",
            "我睁着眼不代表我醒了。",
            "再问一遍，谁？",
        ],
    },
    {
        "id": "erithacus-rubecula",
        "nameZh": "欧亚鸲",
        "nameEn": "European Robin",
        "scientificName": "Erithacus rubecula",
        "inatId": 13094,
        "target": 3,
        "note": "脸颊到胸口是一片醒目的橘红色，不怕人，是欧洲花园里的常客。",
        "translations": [
            "冬天也要唱歌给你听。",
            "你挖土，我等你翻虫子。",
            "小小身体，大大嗓门。",
        ],
    },
    {
        "id": "luscinia-megarhynchos",
        "nameZh": "夜莺",
        "nameEn": "Common Nightingale",
        "scientificName": "Luscinia megarhynchos",
        "inatId": 13079,
        "target": 3,
        "note": "以夜间婉转多变的歌声闻名，雄鸟常彻夜歌唱以吸引配偶。",
        "translations": [
            "嘘——等天黑了再唱。",
            "今晚的月色，适合配一首长歌。",
            "好听吗？我还会三十种唱法。",
        ],
    },
    {
        "id": "cyanistes-caeruleus",
        "nameZh": "蓝山雀",
        "nameEn": "Eurasian Blue Tit",
        "scientificName": "Cyanistes caeruleus",
        "inatId": 144849,
        "target": 3,
        "note": "头顶蓝色小帽、脸颊雪白的小型山雀，动作敏捷，喜欢倒挂在枝头。",
        "translations": [
            "蓝帽子一戴，谁都不爱。",
            "有葵花籽吗？我表演个倒挂。",
            "嘀嘀嘀——借过借过。",
        ],
    },
    {
        "id": "fringilla-coelebs",
        "nameZh": "苍头燕雀",
        "nameEn": "Common Chaffinch",
        "scientificName": "Fringilla coelebs",
        "inatId": 10070,
        "target": 3,
        "note": "雄鸟头顶和颈背呈灰蓝色，歌声急促响亮，结尾常带一个漂亮的“装饰音”。",
        "translations": [
            "来，听我最后一个音符——",
            "今天的歌单是循环播放。",
            "这片林子归我打歌。",
        ],
    },
    {
        "id": "oriolus-chinensis",
        "nameZh": "黑枕黄鹂",
        "nameEn": "Black-naped Oriole",
        "scientificName": "Oriolus chinensis",
        "inatId": 7867,
        "target": 3,
        "note": "通体金黄色，眼后有一道黑色宽带。古人诗中“两只黄鹂鸣翠柳”说的就是它。",
        "translations": [
            "两个黄鹂鸣翠柳，另一个堵车了。",
            "金色羽毛，金色嗓音。",
            "柳树呢？我的柳树呢？",
        ],
    },
    {
        "id": "anas-platyrhynchos",
        "nameZh": "绿头鸭",
        "nameEn": "Mallard",
        "scientificName": "Anas platyrhynchos",
        "inatId": 6930,
        "target": 3,
        "note": "雄鸟头部呈带金属光泽的绿色，是大多数家鸭的野生祖先。",
        "translations": [
            "嘎嘎嘎——开饭了吗？",
            "我头绿，但我不是海带。",
            "池塘里游一游，烦恼全没有。",
        ],
    },
    {
        "id": "gallus-gallus",
        "nameZh": "原鸡",
        "nameEn": "Red Junglefowl",
        "scientificName": "Gallus gallus",
        "inatId": 882,
        "target": 2,
        "note": "家鸡的野生祖先，雄鸟清晨会站在高处打鸣。",
        "translations": [
            "咯咯咯——翻译：快起床！",
            "喔喔喔——全村都给我醒！",
            "今天下不下蛋，看心情。",
        ],
    },
    {
        "id": "pycnonotus-jocosus",
        "nameZh": "红耳鹎",
        "nameEn": "Red-whiskered Bulbul",
        "scientificName": "Pycnonotus jocosus",
        "inatId": 14591,
        "target": 3,
        "note": "眼后有一撮鲜红色羽毛，像打了腮红；头顶黑色羽冠常常高高竖起。",
        "translations": [
            "我的腮红是天生的，谢谢。",
            "高耸的冠羽，是时尚的态度。",
            "有浆果吗？没有我可要叫了。",
        ],
    },
    {
        "id": "zosterops-simplex",
        "nameZh": "暗绿绣眼鸟",
        "nameEn": "Swinhoe's White-eye",
        "scientificName": "Zosterops simplex",
        "inatId": 980257,
        "target": 3,
        "note": "体形娇小，眼睛周围有一圈白色绒羽，像戴了一副小眼镜，喜欢在花丛中吸食花蜜。",
        "translations": [
            "别看我小，我戴的是限量款眼镜。",
            "花蜜在哪儿？我的眼镜起雾了。",
            "排队排队，一个接一个喝。",
        ],
    },
    {
        "id": "pica-serica",
        "nameZh": "喜鹊",
        "nameEn": "Oriental Magpie",
        "scientificName": "Pica serica",
        "inatId": 827401,
        "target": 2,
        "note": "黑白相间的羽色，长长的尾巴，自古被视为带来好消息的吉祥鸟。",
        "translations": [
            "喜事到！红包拿来。",
            "黑白配，永远不会错。",
            "喳喳喳——今天有好消息。",
        ],
    },
    {
        "id": "grus-japonensis",
        "nameZh": "丹顶鹤",
        "nameEn": "Red-crowned Crane",
        "scientificName": "Grus japonensis",
        "inatId": 39,
        "target": 2,
        "note": "体态优雅的大型涉禽，头顶有一块朱红色裸皮，鸣声高亢洪亮，可传出数里之外。",
        "translations": [
            "鹤鸣九皋，声闻于天。",
            "头顶一点红，气场两米八。",
            "谁在说“鹤立鸡群”？出来聊聊。",
        ],
    },
]


# --------------------------------------------------------------------------- #
# HTTP helpers (curl is used instead of urllib so retries and limits are easy)
# --------------------------------------------------------------------------- #
def curl_json(url: str, tries: int = 4):
    last_err = None
    for attempt in range(tries):
        proc = subprocess.run(
            ["curl.exe", "-sS", "--max-time", "45", "-A", USER_AGENT, url],
            capture_output=True,
        )
        try:
            return json.loads(proc.stdout.decode("utf-8"))
        except Exception as exc:  # noqa: BLE001 - network responses are unreliable
            last_err = exc
            time.sleep(1.2 * (attempt + 1))
    print(f"  ! API request failed: {url} ({last_err})", flush=True)
    return None


def download(url: str, dest: Path, max_bytes: int = MAX_SOURCE_BYTES) -> bool:
    for attempt in range(3):
        if dest.exists():
            dest.unlink()
        proc = subprocess.run(
            [
                "curl.exe", "-sS", "-L", "--max-time", "150",
                "--max-filesize", str(max_bytes),
                "-A", USER_AGENT, "-o", str(dest), url,
            ],
            capture_output=True,
        )
        if proc.returncode == 0 and dest.exists() and dest.stat().st_size > 1024:
            return True
        time.sleep(1.0 + attempt)
    if dest.exists():
        dest.unlink()
    return False


def run_ffmpeg(ffmpeg: str, args: list[str], timeout: int = 150):
    return subprocess.run(
        [ffmpeg, "-hide_banner", "-nostdin", "-loglevel", "error", *args],
        capture_output=True,
        timeout=timeout,
    )


# --------------------------------------------------------------------------- #
# Audio analysis
# --------------------------------------------------------------------------- #
def decode_pcm(ffmpeg: str, source: Path, extra: list[str] | None = None) -> array:
    args = ["-v", "error", "-i", str(source), "-vn"]
    if extra:
        args += extra
    args += ["-ac", "1", "-ar", str(ANALYSIS_RATE), "-f", "s16le", "-"]
    proc = subprocess.run(
        [ffmpeg, "-hide_banner", "-nostdin", *args],
        capture_output=True,
        timeout=180,
    )
    samples = array("h")
    samples.frombytes(proc.stdout[: len(proc.stdout) // 2 * 2])
    if sys.byteorder == "big":
        samples.byteswap()
    return samples


def frame_energies(samples: array, frame_len: int) -> list[float]:
    energies: list[float] = []
    for offset in range(0, len(samples) - frame_len + 1, frame_len):
        frame = samples[offset: offset + frame_len]
        energies.append(sum(x * x for x in frame) / frame_len)
    return energies


def choose_window(energies: list[float], duration: float) -> tuple[float, float] | None:
    """Return (start, end) seconds for the most interesting stretch of audio."""
    if not energies:
        return None
    peak = max(energies)
    if peak <= 0:
        return None

    if duration <= MAX_CLIP_SECONDS:
        start, end = 0.0, duration
        # Trim leading / trailing silence relative to the loudest frame.
        threshold = peak * 0.04
        active = [i for i, e in enumerate(energies) if e > threshold]
        if active:
            start = max(0.0, active[0] * FRAME_SECONDS - 0.25)
            end = min(duration, (active[-1] + 1) * FRAME_SECONDS + 0.35)
        if end - start < MIN_CLIP_SECONDS:
            start, end = 0.0, min(duration, MAX_CLIP_SECONDS)
    else:
        win_frames = max(1, int(round(NOMINAL_WINDOW / FRAME_SECONDS)))
        if len(energies) <= win_frames:
            return None
        # Sliding-window energy sum via prefix sums.
        prefix = [0.0]
        for energy in energies:
            prefix.append(prefix[-1] + energy)
        best_i, best_sum = 0, -1.0
        for i in range(0, len(energies) - win_frames + 1):
            total = prefix[i + win_frames] - prefix[i]
            if total > best_sum:
                best_i, best_sum = i, total
        # Step back to a quiet frame so the clip starts just before a phrase.
        low = max(0, best_i - 6)
        start_frame = min(range(low, best_i + 1), key=lambda k: energies[k])
        start = start_frame * FRAME_SECONDS
        end = min(duration, start + MAX_CLIP_SECONDS)
        if end - start < MIN_CLIP_SECONDS:
            return None
    if end - start < MIN_CLIP_SECONDS:
        return None
    return start, end


def encode_clip(ffmpeg: str, source: Path, dest: Path, start: float, end: float):
    clip_len = end - start
    fade_out_start = max(0.0, clip_len - 0.45)
    audio_filter = (
        f"highpass=f=100,{LOUDNESS_FILTER},"
        f"afade=t=in:st=0:d=0.2,afade=t=out:st={fade_out_start:.2f}:d=0.45"
    )
    proc = run_ffmpeg(
        ffmpeg,
        [
            "-y",
            "-ss", f"{start:.3f}",
            "-t", f"{clip_len:.3f}",
            "-i", str(source),
            "-vn",
            "-af", audio_filter,
            "-ac", "1",
            "-ar", str(OUTPUT_RATE),
            "-c:a", "libmp3lame",
            "-b:a", OUTPUT_BITRATE,
            "-map_metadata", "-1",
            str(dest),
        ],
    )
    if proc.returncode != 0 or not dest.exists():
        message = proc.stderr.decode("utf-8", errors="replace").strip().splitlines()
        print(f"  ! ffmpeg encode failed: {message[-1] if message else 'unknown error'}", flush=True)
        return None
    # Decode the result to measure the exact clip duration and verify integrity.
    pcm = decode_pcm(ffmpeg, dest)
    if len(pcm) < ANALYSIS_RATE * MIN_CLIP_SECONDS * 0.8:
        return None
    return round(len(pcm) / ANALYSIS_RATE, 2)


# --------------------------------------------------------------------------- #
# iNaturalist candidates
# --------------------------------------------------------------------------- #
def gather_candidates(species: dict) -> list[dict]:
    candidates: list[dict] = []
    seen_sounds: set[int] = set()
    for page in (1, 2):
        params = {
            "taxon_id": species["inatId"],
            "quality_grade": "research",
            "sound_license": "cc0,cc-by,cc-by-sa",
            "per_page": 50,
            "page": page,
            "order_by": "votes",
        }
        data = curl_json(f"{INAT_API}/observations?{urllib.parse.urlencode(params)}")
        if not data:
            break
        results = data.get("results") or []
        for obs in results:
            sounds = [
                sound for sound in obs.get("sounds") or []
                if sound.get("license_code") in LICENSES and sound.get("file_url")
            ]
            if not sounds:
                continue
            sound = sounds[0]
            if sound.get("id") in seen_sounds:
                continue
            file_url = sound["file_url"].split("?")[0]
            ext = file_url.rsplit(".", 1)[-1].lower() if "." in file_url else ""
            if ext not in ALLOWED_EXT:
                continue
            seen_sounds.add(sound.get("id"))
            user = obs.get("user") or {}
            author = (user.get("name") or "").strip() or user.get("login") or "iNaturalist contributor"
            candidates.append(
                {
                    "order": len(candidates),
                    "soundId": sound.get("id"),
                    "fileUrl": sound["file_url"],
                    "ext": ext,
                    "licenseCode": sound["license_code"],
                    "observationId": obs.get("id"),
                    "observationUrl": f"https://www.inaturalist.org/observations/{obs.get('id')}",
                    "observedOn": obs.get("observed_on") or (obs.get("time_observed_at") or "")[:10],
                    "location": obs.get("place_guess") or "",
                    "author": author,
                    "authorLogin": user.get("login") or "",
                    "authorUrl": f"https://www.inaturalist.org/people/{user.get('login')}" if user.get("login") else "",
                    "taxonName": (obs.get("taxon") or {}).get("name") or species["scientificName"],
                }
            )
        next_page = (data.get("total_results") or 0) > page * 50
        if not next_page or len(candidates) >= 30:
            break
        time.sleep(0.35)
    # Smaller, browser-friendly formats first, API ranking otherwise preserved.
    candidates.sort(key=lambda c: (0 if c["ext"] in PREFERRED_EXT else 1, c["order"]))
    return candidates


def build_species(ffmpeg: str, species: dict, audio_root: Path, work_root: Path) -> dict | None:
    slug = species["id"]
    print(f"→ {species['nameZh']} ({species['scientificName']})", flush=True)
    candidates = gather_candidates(species)
    if not candidates:
        print(f"  ! no licensed recordings found for {species['nameZh']}", flush=True)
        return None

    work_dir = work_root / slug
    work_dir.mkdir(parents=True, exist_ok=True)
    out_dir = audio_root / slug
    out_dir.mkdir(parents=True, exist_ok=True)

    clips: list[dict] = []
    attempts = 0
    max_attempts = min(len(candidates), max(species["target"] + 5, 8))
    for candidate in candidates:
        if len(clips) >= species["target"] or attempts >= max_attempts:
            break
        attempts += 1
        label = f"{candidate['soundId']}.{candidate['ext']}"
        source = work_dir / f"{candidate['soundId']}.{candidate['ext']}"
        if not download(candidate["fileUrl"], source):
            print(f"  · skip {label} (download failed / too large)", flush=True)
            continue
        try:
            samples = decode_pcm(ffmpeg, source, ["-t", str(MAX_SOURCE_SECONDS)])
        except Exception as exc:  # noqa: BLE001
            print(f"  · skip {label} (decode failed: {exc})", flush=True)
            source.unlink(missing_ok=True)
            continue
        duration = len(samples) / ANALYSIS_RATE
        if duration < MIN_CLIP_SECONDS:
            print(f"  · skip {label} (only {duration:.1f}s long)", flush=True)
            source.unlink(missing_ok=True)
            continue
        frame_len = int(ANALYSIS_RATE * FRAME_SECONDS)
        energies = frame_energies(samples, frame_len)
        window = choose_window(energies, duration)
        if not window:
            print(f"  · skip {label} (silent or unusable)", flush=True)
            source.unlink(missing_ok=True)
            continue

        index = len(clips) + 1
        filename = f"{index:02d}-{candidate['soundId']}.mp3"
        dest = out_dir / filename
        clip_duration = encode_clip(ffmpeg, source, dest, *window)
        source.unlink(missing_ok=True)
        if clip_duration is None:
            dest.unlink(missing_ok=True)
            print(f"  · skip {label} (encode failed)", flush=True)
            continue

        license_info = LICENSES[candidate["licenseCode"]]
        clips.append(
            {
                "id": f"{slug}-{index:02d}",
                "file": f"audio/{slug}/{filename}",
                "duration": round(clip_duration, 1),
                "sizeBytes": dest.stat().st_size,
                "translation": species["translations"][(index - 1) % len(species["translations"])],
                "source": {
                    "provider": "iNaturalist",
                    "soundId": candidate["soundId"],
                    "observationId": candidate["observationId"],
                    "observationUrl": candidate["observationUrl"],
                    "author": candidate["author"],
                    "authorLogin": candidate["authorLogin"],
                    "authorUrl": candidate["authorUrl"],
                    "licenseCode": candidate["licenseCode"],
                    "license": license_info["label"],
                    "licenseShort": license_info["short"],
                    "licenseUrl": license_info["url"],
                    "recordedOn": candidate["observedOn"] or None,
                    "location": candidate["location"] or None,
                    "originalUrl": candidate["fileUrl"],
                    "originalFormat": candidate["ext"],
                },
            }
        )
        print(
            f"  ✓ {filename}  {clip_duration:.1f}s  {dest.stat().st_size // 1024} KB"
            f"  [{license_info['short']} · {candidate['author']}]",
            flush=True,
        )
    if not clips:
        print(f"  ! produced no clips for {species['nameZh']}", flush=True)
        return None
    return {
        "id": slug,
        "nameZh": species["nameZh"],
        "nameEn": species["nameEn"],
        "scientificName": species["scientificName"],
        "inatId": species["inatId"],
        "taxonUrl": f"https://www.inaturalist.org/taxa/{species['inatId']}",
        "note": species["note"],
        "clips": clips,
    }


# --------------------------------------------------------------------------- #
# Documentation output
# --------------------------------------------------------------------------- #
def write_credits(path: Path, species_entries: list[dict]):
    lines = [
        "# 鸟鸣录音来源与署名 / Credits",
        "",
        "本数据集中的全部鸟鸣片段均来自 [iNaturalist](https://www.inaturalist.org/) 上由社区鉴定为“研究级（Research Grade）”的观察记录，",
        "且仅选用采用 **CC0 / CC BY / CC BY-SA** 许可的录音。",
        "",
        "每个片段都经过自动剪辑（截取鸣叫最活跃的一段）、高通滤波、响度归一（-18 LUFS）并转码为单声道 64 kbps MP3。",
        "这些处理构成对原录音的改编：CC BY 片段以 CC BY 4.0 发布，CC BY-SA 片段以 CC BY-SA 4.0 发布，CC0 片段保持公有领域。",
        "原始录音的版权始终归原作者所有；如需完整原始录音，请访问对应的观察记录页面。",
        "",
        "| 物种 | 片段 | 录音者 | 许可 | 录制日期 | 观察记录 |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for sp in species_entries:
        for clip in sp["clips"]:
            src = clip["source"]
            author = f"[{src['author']}]({src['authorUrl']})" if src.get("authorUrl") else src["author"]
            clip_link = f"[{clip['file'].split('/')[-1]}](../dataset/{clip['file']})"
            lines.append(
                "| {zh} <br><sub>{sci}</sub> | {clip} | {author} | [{lic}]({licurl}) | {date} | [{obs}]({obsurl}) |".format(
                    zh=sp["nameZh"],
                    sci=sp["scientificName"],
                    clip=clip_link,
                    author=author,
                    lic=src["license"],
                    licurl=src["licenseUrl"],
                    date=src.get("recordedOn") or "—",
                    obs=src["observationId"],
                    obsurl=src["observationUrl"],
                )
            )
    lines += [
        "",
        "## 许可说明",
        "",
        "- **CC0 1.0**：https://creativecommons.org/publicdomain/zero/1.0/",
        "- **CC BY 4.0**：https://creativecommons.org/licenses/by/4.0/",
        "- **CC BY-SA 4.0**：https://creativecommons.org/licenses/by-sa/4.0/",
        "",
        "如果你认为某条录音的署名或授权信息有误，请提交 Issue，我们会尽快更正或移除。",
        "",
    ]
    path.write_text("\n".join(lines), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--ffmpeg", default="ffmpeg", help="path to the ffmpeg executable")
    parser.add_argument("--out", default=str(ROOT / "dataset"), help="output directory (default: dataset/)")
    parser.add_argument("--only", action="append", default=[], help="build only the given species (Chinese name, English name or slug); may repeat")
    parser.add_argument("--workers", type=int, default=3, help="parallel species workers (default: 3)")
    parser.add_argument("--keep-work", action="store_true", help="keep downloaded source audio in the work directory")
    args = parser.parse_args()

    ffmpeg = args.ffmpeg
    if shutil.which(ffmpeg) is None and not Path(ffmpeg).exists():
        parser.error(f"ffmpeg not found: {ffmpeg}")

    out_dir = Path(args.out).resolve()
    audio_root = out_dir / "audio"
    out_dir.mkdir(parents=True, exist_ok=True)

    selected = SPECIES
    if args.only:
        keys = {k.strip().lower() for k in args.only}
        selected = [
            sp for sp in SPECIES
            if sp["id"].lower() in keys or sp["nameZh"] in keys or sp["nameEn"].lower() in keys
        ]
        if not selected:
            parser.error("--only did not match any species")
    else:
        # Full rebuild: start from a clean audio directory so no stale clips remain.
        if audio_root.exists():
            shutil.rmtree(audio_root)
    audio_root.mkdir(parents=True, exist_ok=True)

    work_root = Path(tempfile.mkdtemp(prefix="ji-piti-build-"))
    print(f"Building {len(selected)} species → {out_dir}", flush=True)
    entries: dict[str, dict] = {}
    try:
        with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
            futures = {pool.submit(build_species, ffmpeg, sp, audio_root, work_root): sp for sp in selected}
            for future in concurrent.futures.as_completed(futures):
                sp = futures[future]
                try:
                    entry = future.result()
                except Exception as exc:  # noqa: BLE001
                    print(f"  ! {sp['nameZh']} crashed: {exc}", flush=True)
                    entry = None
                if entry:
                    entries[sp["id"]] = entry
    finally:
        if not args.keep_work:
            shutil.rmtree(work_root, ignore_errors=True)
        else:
            print(f"Kept work directory: {work_root}", flush=True)

    ordered = [entries[sp["id"]] for sp in selected if sp["id"] in entries]
    clip_count = sum(len(sp["clips"]) for sp in ordered)
    manifest = {
        "meta": {
            "name": "chat-ji-piti 鸟鸣数据集",
            "description": "chat鸡䴙䴘使用的鸟鸣片段集：按物种分目录存放，全部来自 iNaturalist 上采用 CC0 / CC BY / CC BY-SA 许可的研究级观察记录。",
            "version": "1.0.0",
            "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%d"),
            "speciesCount": len(ordered),
            "clipCount": clip_count,
            "clipFormat": f"MP3 · mono · {OUTPUT_RATE} Hz · {OUTPUT_BITRATE}",
            "source": "iNaturalist (research grade, CC0 / CC BY / CC BY-SA)",
            "licenseNote": "各片段版权归原录音者所有并遵循其 CC 许可；片段经过剪辑、响度归一与转码，衍生片段沿用原许可。完整署名见 dataset/CREDITS.md。",
        },
        "species": ordered,
    }
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    # Same data as a tiny script so the site also works when index.html is
    # opened straight from disk (file://), where fetch() is blocked by CORS.
    (out_dir / "manifest.js").write_text(
        "// Auto-generated by scripts/build_dataset.py — do not edit by hand.\n"
        "window.__JI_PITI_MANIFEST__ = "
        + json.dumps(manifest, ensure_ascii=False, separators=(",", ":"))
        + ";\n",
        encoding="utf-8",
    )
    write_credits(out_dir / "CREDITS.md", ordered)

    print("\nDone.", flush=True)
    print(f"Species with clips: {len(ordered)}/{len(selected)} · clips: {clip_count}", flush=True)
    missing = [sp["nameZh"] for sp in selected if sp["id"] not in entries]
    if missing:
        print("Species without clips: " + "、".join(missing), flush=True)
    total_bytes = sum(p.stat().st_size for p in audio_root.rglob("*.mp3"))
    print(f"Audio size: {total_bytes / (1024 * 1024):.2f} MB", flush=True)


if __name__ == "__main__":
    main()
