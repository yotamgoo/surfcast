// tools/map-prep.py find_cycle: the newest cycle AWS has complete wins; NOMADS only when AWS has none; the log names the server.
// Runs the real Python function against stub servers (no network). Skipped where python3 with numpy is not installed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PREP = fileURLToPath(new URL('../tools/map-prep.py', import.meta.url));
const PY = `
import importlib.util as u, json, sys, datetime as dt
s = u.spec_from_file_location('mp', sys.argv[1]); m = u.module_from_spec(s); s.loader.exec_module(m)
case = json.loads(sys.argv[2])
class Stub:
    def __init__(self, have, refuse=False): self.have = have; self.refuse = refuse; self.asked = []
    def get(self, url, ok404=False, tries=5, rng=None):
        self.asked.append(url)
        if self.refuse: raise m.Fail('NOMADS answered HTTP 429', 3)
        return b'1:0:d=x:SWDIR:surface:240 hour fcst:' if any(('gfs.%s/%s/' % (c[:8], c[8:])) in url for c in self.have) else None
aws = Stub(case['aws']) if case['aws'] is not None else None
nom = Stub(case['nomads'], case.get('refuse', False))
now = dt.datetime(2026, 12, 16, 16, 40, tzinfo=dt.timezone.utc)
try:
    c, src = m.find_cycle(nom, case.get('forced'), aws, now=now)
    out = {'cycle': c.strftime('%Y%m%d%H'), 'src': src}
except m.Fail as e:
    out = {'fail': e.code if hasattr(e, 'code') else None}
out['awsAsked'] = len(aws.asked) if aws else 0; out['nomAsked'] = len(nom.asked)
print('RESULT ' + json.dumps(out))
`;
const ok = spawnSync('python3', ['-c', 'import numpy'], { encoding: 'utf8' }).status === 0;
const run = c => {
  const r = spawnSync('python3', ['-c', PY, PREP, JSON.stringify(c)], { encoding: 'utf8' });
  const line = (r.stdout || '').split('\n').find(l => l.startsWith('RESULT '));
  assert.ok(line, r.stderr); return { ...JSON.parse(line.slice(7)), log: r.stdout };
};

test('find_cycle: AWS complete wins over a newer NOMADS cycle; NOMADS only when AWS has none; the log names the server', { skip: !ok && 'python3 with numpy not installed' }, () => {
  // now 16:40 UTC: candidates 12z, 06z, 00z, 18z (15th), 12z (15th)
  let r = run({ aws: ['2026121606'], nomads: ['2026121612', '2026121606'] });
  assert.equal(r.cycle, '2026121606'); assert.equal(r.src, 'aws'); assert.equal(r.nomAsked, 0, 'NOMADS not asked when AWS has one');
  assert.match(r.log, /cycle 20261216 12z not complete on AWS/); assert.match(r.log, /cycle 20261216 06z complete on AWS/);
  r = run({ aws: [], nomads: ['2026121612'] });
  assert.equal(r.cycle, '2026121612'); assert.equal(r.src, 'nomads'); assert.equal(r.awsAsked, 5, 'all five candidates asked on AWS first');
  assert.match(r.log, /complete on NOMADS \(AWS has none of the 5 candidates\)/);
  r = run({ aws: [], nomads: [] }); assert.equal(r.fail, 4, 'no complete cycle anywhere: exit code 4, nothing written');
  r = run({ aws: [], nomads: ['2026121612'], refuse: true }); assert.equal(r.fail, 3, 'a NOMADS 429 stops the run');
  r = run({ aws: null, nomads: ['2026121606'] }); assert.equal(r.src, 'nomads'); assert.equal(r.cycle, '2026121606', '--nomads-only');
  r = run({ aws: ['2026121600'], nomads: [], forced: '2026121600' }); assert.equal(r.cycle, '2026121600'); assert.equal(r.src, 'aws');
});
