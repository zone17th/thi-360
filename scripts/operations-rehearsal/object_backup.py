"""Pair a disposable evidence bucket backup with the database dump that references it."""
import hashlib
import json
import zipfile
from uuid import UUID


def binding(dump_sha, bucket, rows):
    files = []
    seen = set()
    for row in sorted(rows, key=lambda r: r['file']):
        file_id = str(UUID(row['file']))
        if file_id != row['file']:
            raise ValueError('non-canonical evidence ID')
        if file_id in seen:
            raise ValueError('repeated evidence ID')
        seen.add(file_id)
        # A revoked attachment still has an audit row. Even if deletion is queued and
        # bytes still exist at the source, that object must not travel to the new bucket.
        if row['state'] == 'REVOKED':
            continue
        if row['state'] not in ('READY', 'QUARANTINED'):
            raise ValueError('unexpected bound evidence state: '+row['state'])
        files.append({k: row[k] for k in ('file', 'ticket', 'message', 'owner_id', 'sha256', 'byte_count')})
    return {'format': 1, 'dumpSha256': dump_sha, 'bucket': bucket, 'files': files}


def checked_bytes(data, row):
    if len(data) != row['byte_count'] or hashlib.sha256(data).hexdigest() != row['sha256']:
        raise ValueError('evidence bytes differ from database for '+row['file'])
    return data


def save(path, dump_sha, bucket, rows, read):
    manifest = binding(dump_sha, bucket, rows)
    with zipfile.ZipFile(path, 'x', zipfile.ZIP_STORED) as archive:
        for row in manifest['files']:
            key = 'support/'+row['file']
            archive.writestr(key, checked_bytes(read(key), row))
        archive.writestr('manifest.json', json.dumps(manifest, sort_keys=True))


def load(path, dump_sha, bucket, rows):
    expected = binding(dump_sha, bucket, rows)
    with zipfile.ZipFile(path) as archive:
        keys = ['support/'+row['file'] for row in expected['files']]
        if sorted(archive.namelist()) != sorted(['manifest.json', *keys]):
            raise ValueError('object backup inventory differs from restored database')
        if json.loads(archive.read('manifest.json')) != expected:
            raise ValueError('object backup is not paired to this dump and these evidence rows')
        # Verify the entire fixture before writing the first byte to the destination.
        return {key: checked_bytes(archive.read(key), row) for key, row in zip(keys, expected['files'])}
