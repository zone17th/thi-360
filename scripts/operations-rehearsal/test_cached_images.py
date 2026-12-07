import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile
from subprocess import CompletedProcess
from unittest.mock import patch

import cutover


class LegacyReaderBuild(unittest.TestCase):
    def test_only_the_catalog_class_may_differ(self):
        catalog='BOOT-INF/classes/vn/unicom/thi360/identity/application/PermissionCatalogSync.class'
        with TemporaryDirectory() as tmp:
            old,reader=(Path(tmp)/name for name in ('old.jar','reader.jar'))
            def build(path, marker, business):
                with ZipFile(path,'w') as jar:
                    jar.writestr(catalog,marker)
                    jar.writestr('BOOT-INF/classes/order.class',business)
            build(old,b'original',b'unchanged')
            build(reader,b'patched',b'unchanged')
            self.assertEqual(cutover.verify_legacy_reader(old,reader),2)
            build(reader,b'patched',b'changed')
            with self.assertRaisesRegex(ValueError,'must differ only'):
                cutover.verify_legacy_reader(old,reader)
            with self.assertRaisesRegex(ValueError,'must differ only'):
                cutover.verify_legacy_reader(old,old)


class LocalInventory(unittest.TestCase):
    def inventory(self, tagged, containers):
        def image(cmd, **kwargs):
            self.assertEqual(cmd[1:-1], ['image', 'inspect', '--format', '{{.Id}}'])
            ref = cmd[-1]
            digest = tagged.get(ref, ref if ref in containers.values() else None)
            return CompletedProcess(cmd, 0 if digest else 1, stdout=digest or '')

        def inspect(cmd, **kwargs):
            if cmd[1:3] == ['ps', '-aq']:
                self.assertIn('label=com.docker.compose.project', cmd)
                return 'c1' if containers else ''
            self.assertEqual(cmd[1:], ['container','inspect','--format','{{.Config.Image}} {{.Image}}','c1'])
            return '\n'.join(f'{ref} {digest}' for ref,digest in containers.items())

        with patch.object(cutover, 'TAGS', {'db': ('postgres:16-alpine','postgres:16')}), \
             patch.object(cutover.subprocess, 'run', image), patch.object(cutover.subprocess, 'check_output', inspect):
            return cutover.cached_images(['docker'])

    def test_prefer_tagged_image_when_both_are_available(self):
        chosen,_ = self.inventory({'postgres:16-alpine':'A','postgres:16':'B'}, {})
        self.assertEqual(chosen, {'db':'A'})

    def test_reuse_alternate_local_tag(self):
        chosen,source = self.inventory({'postgres:16':'B'}, {})
        self.assertEqual((chosen['db'],source['db']), ('B','postgres:16'))

    def test_reuse_image_with_matching_origin_held_by_stopped_stack(self):
        chosen,source = self.inventory({}, {'postgres:16-alpine':'retained'})
        self.assertEqual(chosen, {'db':'retained'})
        self.assertIn('existing container',source['db'])

    def test_other_major_does_not_satisfy_preflight(self):
        with self.assertRaisesRegex(SystemExit, 'nothing was pulled or started'):
            self.inventory({'postgres:17':'other'}, {'postgres:17':'other'})
