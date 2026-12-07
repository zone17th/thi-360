"""Check a saved ROLL rehearsal's versioned Flyway rows against its three real JARs."""
import argparse
import hashlib
import json
import re
import zipfile
import zlib
from pathlib import Path

PREFIX = 'BOOT-INF/classes/db/migration/'
NAME = re.compile(r'V([0-9]+(?:[_.][0-9]+)*)__[^/]+\.(sql|class)$')


def require(condition, message):
    if not condition:
        raise ValueError(message)


def inventory(path, expected_digest):
    with path.open('rb') as f:
        require(hashlib.file_digest(f, 'sha256').hexdigest() == expected_digest, 'different JAR: ' + path.name)
    scripts, classes = {}, {}
    with zipfile.ZipFile(path) as archive:
        for item in archive.infolist():
            if not item.filename.startswith(PREFIX) or item.is_dir():
                continue
            name = item.filename[len(PREFIX):]
            data = archive.read(item)
            if name.endswith('.class'):
                require(name not in classes, 'duplicate class: ' + name)
                classes[name] = hashlib.sha256(data).hexdigest()
            match = NAME.fullmatch(name.split('/')[-1])
            if not match or ('$' in name and name.endswith('.class')):
                continue
            version = match[1].replace('_', '.')
            require(version not in scripts, 'duplicate version: ' + version)
            if match[2] == 'sql':
                # Flyway streams UTF-8 lines through CRC32 without line terminators.
                normalized = re.sub(r'\r\n|\r|\n', '', data.decode('utf-8-sig')).encode()
                crc = zlib.crc32(normalized)
                row = [name, str(crc if crc < 2**31 else crc - 2**32)]
            else:
                row = ['db.migration.' + name[:-6].replace('/', '.'), '']
            scripts[version] = row
    require(bool(scripts) and bool(classes), 'missing migrations in JAR')
    return scripts, classes


def compare(rows, expected):
    seen, previous = set(), 0
    for raw in rows:
        rank, version, script, checksum, success = raw.split('|')
        require(int(rank) > previous and version not in seen and success == 't', 'duplicate, unordered or failed: ' + version)
        require(expected.get(version) == [script, checksum], 'script/checksum mismatch: ' + version)
        seen.add(version)
        previous = int(rank)
    require(seen == expected.keys(), 'missing migrations: ' + ','.join(sorted(expected.keys() - seen)))


def audit(evidence, stock, predecessor, candidate):
    artifacts = json.loads((evidence / 'artifacts.json').read_bytes())
    hashes = artifacts['inputs']
    measurement = (evidence / 'measurement.json').read_bytes()
    r = json.loads(measurement)
    require(r['projectClean'] and not r.get('firstFailure'), 'incomplete rehearsal')
    prior, current = r['history']['old'], r['history']['new']
    a, b, c = [inventory(path, hashes[key]) for path, key in
               [(stock, 'bootstrapStock'), (predecessor, 'old'), (candidate, 'new')]]
    require(a == b, 'migration files changed during prestaging')
    require(all(c[1].get(k) == v for k, v in b[1].items()), 'historical Java migration classes changed')
    require(current[:len(prior)] == prior and len(current) > len(prior), 'history prefix changed or upgrade absent')
    compare(prior, b[0])
    compare(current, c[0])
    return dict(project=artifacts['project'], measurementSha256=hashlib.sha256(measurement).hexdigest(),
                jars=hashes, predecessorVersions=len(prior), candidateVersions=len(current),
                addedVersions=[row.split('|')[1] for row in current[len(prior):]],
                candidateSqlChecksums=sum(bool(crc) for _, crc in c[0].values()),
                historicalJavaClassHashes=b[1], scope='Versioned migrations in the isolated rehearsal; no release qualification.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('evidence', 'bootstrap-stock', 'predecessor', 'candidate'):
        parser.add_argument('--' + name, type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(audit(args.evidence, args.bootstrap_stock, args.predecessor, args.candidate), indent=2))
