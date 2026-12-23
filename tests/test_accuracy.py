"""Regression cases for the label-accuracy and document privacy release."""
import asyncio
import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import app
from test_session5 import call, multipart, FORM, JSON

ROOT = Path(__file__).resolve().parents[1]
GS = os.environ.get('GS_EXECUTABLE') or shutil.which('gs')


class DocumentTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.enterContext(patch.object(app, 'TEMP_DIR', self.root))
        app.limits.rates.clients.clear()

    def test_owner_and_deferred_removal(self):
        with patch.object(app, '_inspect_upload', return_value=1):
            status, data, headers = asyncio.run(call('/api/upload', multipart(b'%PDF-test'), FORM))
        self.assertEqual(status, 200)
        cookie = headers[b'set-cookie']
        self.assertIn(b'HttpOnly', cookie)
        self.assertIn(b'SameSite=strict', cookie)
        self.assertEqual(headers[b'cache-control'], b'no-store')
        self.assertEqual(headers[b'x-frame-options'], b'DENY')
        doc = data['id']
        auth = JSON + [(b'cookie', cookie.split(b';')[0])]
        body = json.dumps({'id':doc, 'page':1}).encode()
        for path in ('/api/preview', '/api/inspect', '/api/delete', '/api/channel-preview'):
            for h in (JSON, JSON + [(b'cookie', ('ic_'+doc+'=wrong').encode())]):
                self.assertEqual(asyncio.run(call(path, body, h))[0], 404)
        with patch.object(app, '_preview_job', return_value={'ok':True}):
            self.assertEqual(asyncio.run(call('/api/preview', body, auth))[0], 200)
        directory = self.root / doc
        app.files.acquire(directory, app.files._read(directory)['owner'])
        self.assertEqual(asyncio.run(call('/api/delete', body, auth))[1], {'removed':False})
        self.assertEqual(asyncio.run(call('/api/preview', body, auth))[0], 410)
        self.assertTrue(directory.exists())
        app.files.release(directory)
        self.assertFalse(directory.exists())

    def test_reject_cross_site_upload(self):
        result = asyncio.run(call('/api/upload', multipart(b'%PDF-test'), FORM + [(b'sec-fetch-site',b'cross-site')]))
        self.assertEqual(result[0], 403)
        self.assertFalse(list(self.root.iterdir()))

    def test_budget(self):
        self.assertEqual(app._average_dpi(144,144),600)
        for width,height in [(595,842),(842,1191),(1700,2200)]:
            dpi=app._average_dpi(width,height)
            app.limits.check_raster(width,height,dpi,'analysis')
            with self.assertRaises(app.limits.WorkloadError):
                app.limits.check_raster(width,height,dpi+1,'analysis')

    @unittest.skipUnless(GS, 'Ghostscript required')
    def test_fine_bars_and_solid_controls(self):
        path = ROOT / 'tests/fixtures/fine-bars.pdf'
        for page, target in enumerate([20*w/50.8*100 for w in (.1,.2,.35,.5)] + [25,100], 1):
            req = app.AnalyzeRequest(id='0'*32,page=page,cropLeft=0,cropTop=0,
                                     cropWidth=144,cropHeight=144,pdfWidthPt=144,pdfHeightPt=144)
            result=app._analysis_job(req, path)
            print('Bars/control',page,result['dpi'],result['grandTotal'],flush=True)
            self.assertEqual(result['dpi'],600)
            self.assertAlmostEqual(result['grandTotal'],target,delta=.5 if page<5 else .01)
