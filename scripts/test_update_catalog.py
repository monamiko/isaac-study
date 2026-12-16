"""Regression coverage for lecture identity and the two public YouTube feeds."""
import json
import unittest
from unittest.mock import patch
from xml.etree import ElementTree as ET

import update_catalog as updater


def feed(*videos):
    root = ET.Element('feed', xmlns='http://www.w3.org/2005/Atom')
    for video, title, channel in videos:
        entry = ET.SubElement(root, 'entry')
        for name, text in [('videoId', video), ('channelId', channel), ('title', title),
                           ('published', '2026-12-17T03:00:00Z')]:
            ET.SubElement(entry, name).text = text
    return ET.tostring(root)


class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(updater.CATALOG.read_text(encoding='utf8'))
        rows = self.data['lessons']
        self.main = {item['number']: item for item in rows if item.get('number')}
        # Simulate the unpublished state even after the real videos have arrived.
        for n in range(12, 56):
            row = self.main[n]
            row.pop('videoId', None)
            row['links'] = [link for link in row['links'] if 'youtube.com/watch' not in link[1]]

    def test_all_prepared_lessons_and_repeat_delivery(self):
        rows = self.data['lessons']
        ids = [item['id'] for item in rows]
        keys = ['id', 'summary', 'summarySource', 'terms', 'steps', 'code', 'commands', 'category']
        snapshots = {n: json.dumps([self.main[n][k] for k in keys]) for n in range(12, 56)}
        xml = feed(*[(f'main-test{n}', f'수업 | 핑크랩 Isaac Sim 강좌 {n}강', updater.CHANNEL_ID)
                     for n in range(12, 56)])
        self.assertEqual(updater.apply_feed(self.data, xml, lambda _: 99), 44)
        self.assertEqual(updater.apply_feed(self.data, xml, lambda _: None), 0)
        self.assertCountEqual(ids, [item['id'] for item in rows])
        for n, snapshot in snapshots.items():
            row = self.main[n]
            self.assertEqual(row['id'], f'course-{n}')
            self.assertEqual(row['videoId'], f'main-test{n}')
            self.assertEqual(row['duration'], 99)
            self.assertTrue(row['links'][0][1].endswith(row['videoId']))
            self.assertEqual(json.dumps([row[k] for k in keys]), snapshot)

    def test_only_recognized_channel_and_lesson(self):
        xml = feed(('extra-test1', '핑크랩 Isaac Sim 강좌 12-1강', updater.CHANNEL_ID),
                   ('wrong-test1', '핑크랩 Isaac Sim 강좌 12강', 'other'),
                   ('wrong-test2', '핑크랩 Isaac Sim 강좌 12강-2', updater.CHANNEL_ID),
                   ('wrong-test3', '다른 강의 12강', updater.CHANNEL_ID))
        self.assertEqual(updater.apply_feed(self.data, xml, lambda _: None), 1)
        self.assertNotIn('videoId', self.main[12])
        extra = next(x for x in self.data['lessons'] if x.get('videoId') == 'extra-test1')
        self.assertEqual(extra['label'], '12-1강')

    def test_fallback_and_no_overwrite(self):
        xml = feed(('first-test1', '핑크랩 Isaac Sim 강좌 제 12강', updater.CHANNEL_ID))
        with patch.object(updater, 'download', side_effect=[OSError('unavailable'), xml]), \
                patch.object(updater, 'video_metadata', return_value=None), \
                patch.object(updater.sys, 'stderr'):
            self.assertEqual(updater.update_from_youtube(self.data), 1)
        conflict = feed(('other-test1', '핑크랩 Isaac Sim 강좌 12강', updater.CHANNEL_ID))
        self.assertEqual(updater.apply_feed(self.data, conflict, lambda _: 0), 0)
        self.assertEqual(self.main[12]['videoId'], 'first-test1')
