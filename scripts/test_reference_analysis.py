import json
import subprocess
import tempfile
import unittest
from pathlib import Path

from reference_analysis import analyze


class ReferenceAnalysisTest(unittest.TestCase):
    def test_cut_crop_metadata_and_contact_sheet(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            video = root / 'test.mp4'
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i',
                'color=c=black:s=160x120:r=10:d=2', '-f', 'lavfi', '-i',
                'color=c=white:s=160x120:r=10:d=2', '-filter_complex',
                '[0:v][1:v]concat=n=2:v=1:a=0[v]', '-map', '[v]', '-c:v', 'libx264', str(video)], check=True)
            output = root / 'result'
            result = analyze(video, output, [0, 0, 80, 120], sample_fps=2)
            self.assertEqual(result['crop_xywh'], [0, 0, 80, 120])
            self.assertEqual(len(result['shots']), 2)
            self.assertAlmostEqual(result['shots'][1]['start_seconds'], 2.0, places=1)
            self.assertEqual(len(result['samples']), 8)
            self.assertLess(result['samples'][0]['mean_luma'], result['samples'][-1]['mean_luma'])
            self.assertEqual(len(json.loads((output / 'analysis.json').read_text())['source_sha256']), 64)
            self.assertTrue((output / 'contact-sheet.jpg').is_file())
            with self.assertRaises(ValueError):
                analyze(video, root / 'bad', [100, 0, 100, 100])


if __name__ == '__main__':
    unittest.main()
