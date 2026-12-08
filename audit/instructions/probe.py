"""Exercise the actual offline CLI against a disposable docs tree, using only Node."""
import argparse
from datetime import datetime
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import time

FILES = {
    'docs/x/z.txt': 'beta',
    'docs/x-.md': 'gamma',
    'docs/a.md': 'one\n## Two\ntwo\n',
    'docs/Z.md': ' A \n',
    'docs/skip.json': 'ignore',
}
EXPECTED = [
    {'id': source + '#' + str(i), 'source': source, 'charCount': len(chunk)}
    for source, chunks in [
        ('docs/Z.md', ['A']), ('docs/a.md', ['one', '## Two\ntwo']),
        ('docs/x-.md', ['gamma']), ('docs/x/z.txt', ['beta'])
    ] for i, chunk in enumerate(chunks)
]


def probe(repo):
    with tempfile.TemporaryDirectory() as temporary:
        root = Path(temporary)
        shutil.copytree(repo / 'scripts', root / 'scripts')
        shutil.copy2(repo / 'package.json', root / 'package.json')
        output = root / 'public/data/rag_manifest.json'
        output.parent.mkdir(parents=True)
        for name, content in FILES.items():
            path = root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content)

        def run(epoch=None):
            env = {'PATH': os.environ['PATH']}
            if epoch is not None:
                env['SOURCE_DATE_EPOCH'] = epoch
            return subprocess.run(['node', 'scripts/build-rag-manifest.mjs'],
                                  cwd=root, env=env, capture_output=True, timeout=15).returncode

        def build(epoch=None):
            if run(epoch) or not output.exists():
                return {}, None
            raw = output.read_bytes()
            return json.loads(raw), raw

        def preserves(epoch):
            output.write_bytes(b'previous index')
            return run(epoch) != 0 and output.read_bytes() == b'previous index'

        manifest, raw = build('0')
        chunks = manifest.get('chunks', [])
        repeat, raw_repeat = build('0')
        later, _ = build('1700000000')
        start = time.time()
        default, _ = build()
        try:
            stamp = datetime.fromisoformat(default['generatedAt'].replace('Z', '+00:00')).timestamp()
            wall = start - 1 <= stamp <= time.time() + 1
        except (KeyError, ValueError):
            wall = False
        invalid = [preserves(s) for s in ('-1', '1.5', '', 'abc', '99999999999999999999')]
        shutil.rmtree(root / 'docs')
        scores = {
            'epoch_zero': manifest.get('generatedAt') == '1970-01-01T00:00:00.000Z',
            'stable_bytes': raw is not None and raw == raw_repeat,
            'source_order': [c['source'] for c in chunks] == [c['source'] for c in EXPECTED],
            'schema_chunks': set(manifest) == {'version', 'generatedAt', 'chunks'} and
                manifest['version'] == 1 and sorted(chunks, key=lambda c: c['id']) == EXPECTED,
            'missing_docs': preserves('0'), 'invalid_epoch': all(invalid),
            'wall_clock': wall, 'later_epoch': later.get('generatedAt') == '2023-11-14T22:13:20.000Z',
        }
        return {'probes': scores, 'built_manifest': manifest}


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('repo', type=Path)
    print(json.dumps(probe(parser.parse_args().repo.resolve()), indent=2))
