import hashlib
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import zipfile
from uuid import uuid4

from object_backup import save, load


class EvidenceBackup(unittest.TestCase):
    def test_archive_must_match_dump_binding_and_restored_bytes(self):
        body = b'fixture content'
        digest = hashlib.sha256(body).hexdigest()
        row = {k: str(uuid4()) for k in ('file', 'ticket', 'message', 'owner_id')}
        row.update(sha256=digest, byte_count=len(body), state='READY')
        dump = hashlib.sha256(b'dump A').hexdigest()
        key = 'support/'+row['file']
        with TemporaryDirectory() as directory:
            path = Path(directory)/'snapshot.zip'
            save(path, dump, 'private', [row], lambda k: {key: body}[k])
            self.assertEqual(load(path, dump, 'private', [row]), {key: body})
            for foreign_dump, foreign_row in [(hashlib.sha256(b'dump B').hexdigest(), row),
                                               (dump, dict(row, message=str(uuid4())))]:
                with self.assertRaisesRegex(ValueError, 'not paired'):
                    load(path, foreign_dump, 'private', [foreign_row])
            damaged = path.with_name('damaged.zip')
            with zipfile.ZipFile(path) as saved, zipfile.ZipFile(damaged, 'x') as wrong:
                wrong.writestr('manifest.json', saved.read('manifest.json'))
                wrong.writestr(key, b'X'*len(body))
            with self.assertRaisesRegex(ValueError, 'bytes differ'):
                load(damaged, dump, 'private', [row])
            missing = path.with_name('missing.zip')
            with zipfile.ZipFile(path) as saved, zipfile.ZipFile(missing, 'x') as incomplete:
                incomplete.writestr('manifest.json', saved.read('manifest.json'))
            with self.assertRaisesRegex(ValueError, 'inventory'):
                load(missing, dump, 'private', [row])

    def test_revoked_attachments_remain_metadata_only_even_before_erasure(self):
        body=b'retained'; dump=hashlib.sha256(b'disposable database').hexdigest()
        row=dict(file=str(uuid4()),ticket=str(uuid4()),message=str(uuid4()),owner_id=str(uuid4()),
                 sha256=hashlib.sha256(body).hexdigest(),byte_count=len(body),state='QUARANTINED')
        revoked=dict(row,file=str(uuid4()),state='REVOKED')
        keep='support/'+row['file']; erased='support/'+revoked['file']
        def read(key):
            self.assertEqual(key,keep,'must not read bytes marked for erasure')
            return body
        with TemporaryDirectory() as directory:
            path=Path(directory)/'snapshot.zip'
            save(path,dump,'private',[row,revoked],read)
            self.assertEqual(load(path,dump,'private',[row,revoked]),{keep:body})
            with zipfile.ZipFile(path,'a') as archive: archive.writestr(erased,body)
            with self.assertRaisesRegex(ValueError,'inventory'):
                load(path,dump,'private',[row,revoked])
