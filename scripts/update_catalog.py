"""Update known PinkLAB series from the channel's public YouTube Atom feed."""
import argparse
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen
from xml.etree import ElementTree as ET

CHANNEL_ID = 'UCm_8NGDSmmHk_ibf-zTW3Fg'
FEED = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + CHANNEL_ID
PLAYLIST = 'https://www.youtube.com/feeds/videos.xml?playlist_id=PLF7gKbmQxJ10'
CATALOG = Path(__file__).resolve().parents[1] / 'public' / 'catalog.json'
NUMBERED = re.compile(r'핑크랩\s*Isaac\s*Sim\s*강좌\s*(?:제\s*)?(\d{1,2})(?:\s*[-–]\s*(\d+)(?:\s*강)?|\s*강)(?!\d|\s*[-–]\s*\d)', re.I)
PENDULUM = re.compile(r'핑크랩\s*펜듈럼\s*(?:Sim.to.Real|강화학습)\s*(\d+)\s*편', re.I)
PLAYER = re.compile(r'ytInitialPlayerResponse\s*=\s*(\{)')
VIDEO_ID = re.compile(r'[A-Za-z0-9_-]{11}')
LAB = 'https://isaac-sim.github.io/IsaacLab/'
SIM = 'https://docs.isaacsim.omniverse.nvidia.com/5.1.0/'


def download(url):
    request = Request(url, headers={'User-Agent': 'Mozilla/5.0'})
    with urlopen(request, timeout=18) as response:
        return response.read(8_000_000)


def video_metadata(video_id):
    """Watch metadata is optional. Atom is authoritative for title and publication."""
    try:
        html = download('https://www.youtube.com/watch?v=' + video_id).decode('utf-8')
        match = PLAYER.search(html)
        if match:
            player = json.JSONDecoder().raw_decode(html[match.start(1):])[0]
            details = player.get('videoDetails', {})
            if details.get('channelId') == CHANNEL_ID and details.get('videoId') == video_id:
                duration = int(details.get('lengthSeconds', 0))
                return duration if duration > 0 else None
    except (OSError, ValueError):
        print(f'Optional metadata unavailable for {video_id}', file=sys.stderr)
    return None


def apply_feed(data, xml, duration_for):
    entries = ET.fromstring(xml).findall('{*}entry')
    if not entries:
        raise ValueError('YouTube feed contained no entries')
    lessons = data['lessons']
    by_id = {item['id']: item for item in lessons}
    known = {item['videoId'] for item in lessons if item.get('videoId')}
    added = 0
    for entry in reversed(entries):
        video_id = entry.findtext('{*}videoId', '')
        channel = entry.findtext('{*}channelId', '')
        title = entry.findtext('{*}title', '').strip()
        published = entry.findtext('{*}published', '')
        if channel != CHANNEL_ID or not VIDEO_ID.fullmatch(video_id) or not title or video_id in known:
            continue
        match = NUMBERED.search(title)
        pendulum = PENDULUM.search(title)
        if not (match or pendulum):
            continue
        if match:
            number = int(match[1])
            base = by_id.get(f'course-{number:02}')
            if not base or (not match[2] and base.get('videoId')):
                continue
            if match[2]:
                row = dict(id='yt-'+video_id, order=number*10+1, label=f'{number}-{match[2]}강',
                           category=base['category'], links=[['Isaac Sim 문서 (5.1)', SIM]])
                lessons.append(row)
            else:
                row = base
        else:
            number = int(pendulum[1])
            row = dict(id='yt-'+video_id, order=801+number*10, label=f'펜듈럼 {number}편',
                       category='강화학습', links=[['Isaac Lab 문서', LAB]])
            lessons.append(row)
        row.update(videoId=video_id, title=title, published=published, duration=duration_for(video_id))
        row.setdefault('links', []).insert(0, ['핑크랩 원본 영상 및 공개 설명',
                                               'https://www.youtube.com/watch?v=' + video_id])
        known.add(video_id)
        added += 1
    if added:
        data['updated'] = datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')
        lessons.sort(key=lambda row: row.get('order', 10000))
    return added


def update_from_youtube(data):
    count = successes = 0
    for url in (FEED, PLAYLIST):
        try:
            count += apply_feed(data, download(url), video_metadata)
            successes += 1
        except (OSError, ValueError, ET.ParseError) as error:
            print(f'::warning::Feed unavailable ({url}): {error}', file=sys.stderr)
    if not successes:
        raise RuntimeError('No PinkLAB feed available, leaving catalog intact')
    return count


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--catalog', type=Path, default=CATALOG)
    parser.add_argument('--feed-file', type=Path)
    args = parser.parse_args()
    data = json.loads(args.catalog.read_text(encoding='utf8'))
    if args.feed_file:
        count = apply_feed(data, args.feed_file.read_bytes(), lambda _: None)
    else:
        count = update_from_youtube(data)
    if count:
        tmp = args.catalog.with_suffix('.tmp')
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf8')
        tmp.replace(args.catalog)
    print(f'{count} new PinkLAB videos')


if __name__ == '__main__':
    main()

