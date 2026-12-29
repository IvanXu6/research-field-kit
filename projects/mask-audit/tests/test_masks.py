"""No network, no private inputs. PNG tests require the optional Pillow install."""
import copy
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from maskcheck.core import audit, gate
from maskcheck.raster import inventory, read_json, read_raster, representative

HERE = Path(__file__).resolve().parents[1]
ROOT = HERE / 'examples'


class MaskAuditTests(unittest.TestCase):
    def setUp(self):
        self.spec = read_json(ROOT / 'tray.json')

    def test_an_image_level_match_can_hide_a_swap(self):
        out, _ = audit(self.spec, ROOT)
        maps = out['maps']
        self.assertEqual(out['image_id_pairs'], 2)
        self.assertEqual(out['foreground_pixels'], 6)
        self.assertEqual(out['palette']['rgb_diff'], 0)
        self.assertEqual(out['palette']['bgr_diff'], 6)
        self.assertEqual(out['contrasts'][0]['same_set_different_assignment'], 1)
        self.assertEqual([t['image_agree'] for t in maps.values()], [1, 1])
        self.assertEqual([t['point_agree'] for t in maps.values()], [2, 0])
        self.assertEqual([gate(out), gate(out, 'manual'), gate(out, 'reversed')], [0, 0, 1])

    def test_folder_name_is_not_evidence(self):
        item = self.spec['items'][0]
        item['group'] = '裂纹'
        del item['labels'], item['points']
        out, draft = audit(self.spec, ROOT)
        self.assertEqual(gate(out, 'manual'), 3)
        self.assertEqual(gate(out, 'reversed'), 3)
        self.assertEqual(out['maps']['manual']['images_with_labels'], 0)
        self.assertEqual([p['label'] for p in draft['items'][0]['points']], [None, None])
        self.assertNotIn('points', item)
        again, checked = audit(draft, ROOT)
        self.assertEqual(checked, draft)
        self.assertEqual(gate(again, 'manual'), 3)

    def test_inventory_picks_a_real_occurrence_of_each_id(self):
        data, skips = inventory(ROOT / 'ids')
        out, draft = audit(data, ROOT / 'ids')
        self.assertFalse(skips)
        self.assertFalse(out['maps'])
        raster = read_raster(ROOT, 'ids/tray.pgm')
        p = draft['items'][0]['points']
        self.assertEqual([raster.at(x['x'], x['y']) for x in p], [1, 2])
        for k in (0, 1, 2):
            self.assertEqual(raster.at(*representative(raster, k, raster.data.count(k))), k)

    def test_id_absent_not_mistaken_for_missing_table_value(self):
        self.spec['maps']['manual'] = {'1': '裂纹', '9': '气泡'}
        out, _ = audit(self.spec, ROOT)
        self.assertEqual(out['maps']['manual']['unknown_ids'], [2])
        self.assertEqual(out['maps']['manual']['unused_ids'], [9])
        self.assertEqual(gate(out, 'manual'), 1)

    def test_shared_label_does_not_silently_collapse(self):
        self.spec['maps']['manual']['2'] = '裂纹'
        out, _ = audit(self.spec, ROOT)
        self.assertEqual(out['maps']['manual']['name_collisions'], {'裂纹': [1, 2]})
        self.assertEqual(gate(out, 'manual'), 1)

    def test_channel_reversal_is_reported_not_applied(self):
        self.spec['palette'] = {k: v[::-1] for k, v in self.spec['palette'].items()}
        out, _ = audit(self.spec, ROOT)
        self.assertEqual(out['palette']['rgb_diff'], 6)
        self.assertEqual(out['palette']['bgr_diff'], 0)
        self.assertEqual(out['maps']['manual']['status'], 'CONSISTENT_AT_POINTS')
        self.assertEqual(gate(out, 'manual'), 1)
        del self.spec['items'][0]['colors']
        self.assertEqual(gate(audit(self.spec, ROOT)[0], 'manual'), 3)

    def test_duplicate_entries_and_wrong_dictionary_direction(self):
        bad = copy.deepcopy(self.spec)
        bad['items'].append(copy.deepcopy(bad['items'][0]))
        with self.assertRaises(ValueError):
            audit(bad, ROOT)
        self.spec['maps']['manual'] = {'裂纹': 1}
        with self.assertRaises(ValueError):
            audit(self.spec, ROOT)

    def test_invalid_points_and_broken_paths_are_never_counted_as_matches(self):
        for patch in [{'mask': '../ids/tray.pgm'}, {'colors': 'does-not-exist.ppm'},
                      {'points': [{'x': 6, 'y': 0, 'label': '裂纹'}]},
                      {'points': [{'x': 0, 'y': 0, 'label': '裂纹'}]}]:
            item = copy.deepcopy(self.spec)
            item['items'][0].update(patch)
            result, _ = audit(item, ROOT)
            self.assertEqual(result['read'], 0)
            self.assertEqual(gate(result, 'manual'), 2)
            self.assertTrue(result['errors'])

    def test_conflicting_colors_and_malformed_plain_data(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            path = folder / 'sample.pgm'
            path.write_bytes(b'P2\n3 1\n255\n1 1 2\n')
            (folder / 'c.ppm').write_bytes(b'P3\n3 1\n255\n1 0 0 2 0 0 2 0 0\n')
            self.spec['items'] = [{'mask': 'sample.pgm', 'colors': 'c.ppm'}]
            del self.spec['palette']
            out, _ = audit(self.spec, folder)
            self.assertEqual(out['palette']['shared_colors'][0]['ids'], [1, 2])
            self.assertIn('1', out['palette']['multiple_colors'])
            for payload in (b'P2\n3 1\n255\n0 2', b'P2\n2 2\n255\n3 a 5 7', b'P2\n1 1\n100\n3'):
                path.write_bytes(payload)
                self.assertEqual(gate(audit(self.spec, folder)[0]), 2)

    def test_ignore_is_not_a_foreground_class(self):
        self.spec['ignore'] = [2]
        self.spec['maps'] = {'current': {'1': '裂纹'}}
        self.spec['items'][0]['points'][1]['label'] = None
        self.spec['items'][0]['labels'] = ['裂纹']
        out, _ = audit(self.spec, ROOT)
        self.assertEqual(len(audit(self.spec, ROOT)[1]['items'][0]['points']), 1)
        self.assertEqual(out['foreground_pixels'], 3)
        self.assertEqual(out['records'][0]['ids'], [1])
        self.assertEqual(gate(out, 'current'), 0)

    def test_cli_does_not_overwrite_results(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp) / 'new'
            cmd = [sys.executable, '-B', '-S', str(HERE / 'mask_audit.py'), 'check',
                   str(ROOT / 'tray.json'), '--root', str(ROOT), '--out', str(directory)]
            run = subprocess.run(cmd, cwd=tmp, capture_output=True)
            self.assertEqual(json.loads(run.stdout)['exit'], 0)
            previous = (directory / 'report.json').read_bytes()
            retry = subprocess.run(cmd, cwd=tmp, capture_output=True)
            self.assertEqual(retry.returncode, 2)
            self.assertEqual((directory / 'report.json').read_bytes(), previous)


class OptionalPNG(unittest.TestCase):
    def test_png_l_and_rgb_and_refuse_palette(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest('Optional Pillow is unavailable.')
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            spec = read_json(ROOT / 'tray.json')
            for key, channel in [('mask', 1), ('colors', 3)]:
                original = read_raster(ROOT, spec['items'][0][key], channel)
                im = Image.frombytes('L' if channel == 1 else 'RGB',
                                     (original.width, original.height), original.data)
                spec['items'][0][key] = key + '.png'
                im.save(directory / (key + '.png'))
            out, _ = audit(spec, directory)
            self.assertEqual(gate(out, 'manual'), 0)
            self.assertEqual(gate(out, 'reversed'), 1)
            self.assertEqual(out['palette']['rgb_diff'], 0)
            for mode in ('P', 'RGBA', 'I;16'):
                Image.new(mode, (6, 5)).save(directory / 'mask.png')
                self.assertEqual(gate(audit(spec, directory)[0]), 2)


if __name__ == '__main__':
    unittest.main()
