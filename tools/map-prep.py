#!/usr/bin/env python3
"""Build app/data/map/{meta.json,indo.bin,med.bin} from NOAA GFS-Wave 0.25 deg.

Format: see the map data contract (meta.json carries everything the page needs).
Source, primary: the public AWS bucket noaa-gfs-bdp-pds (HTTPS, no credentials): per forecast
hour the .idx plus HTTP Range requests for 6 global messages (UGRD, VGRD, HTSGW and the primary
swell partition SWELL, SWPER, SWDIR), cropped to both boxes from the same messages. Fallback:
NOMADS grib filter subsets (filter_gfswave.pl), one request per hour and box.
Only numpy is required; Pillow is used only if a message is JPEG2000 packed.

Safety: everything is built in a temp dir inside the output dir, checked, and only
then moved over the live files. On any failure the live files stay as they were
and the exit code is non-zero (2 = failed check / data problem, 3 = NOMADS refused
(403/429), 4 = network or HTTP failure). Exit 0 with no change if the newest
complete cycle is the one already published.

Usage: python3 tools/map-prep.py [--out DIR] [--cache DIR] [--cycle YYYYMMDDHH]
  --cache  keeps the downloaded subsets, and re-uses them on a re-run (dev only)
  --cycle  force a cycle (still must be complete); default = newest complete one
"""
import argparse, datetime as dt, io, json, os, shutil, struct, sys, tempfile, time
import urllib.error, urllib.request
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(HERE, '..', 'app', 'data', 'map')
BASE = 'https://nomads.ncep.noaa.gov'
UA = 'surfcast-map-prep/1 (static PWA data job; GitHub Actions)'
MIN_GAP = 1.2  # seconds between NOMADS requests (rule: at least 1 s, one at a time)
AWS = 'https://noaa-gfs-bdp-pds.s3.amazonaws.com'  # public bucket, no credentials
AWS_GAP = 0.2
WANT = [('UGRD', 'surface'), ('VGRD', 'surface'), ('HTSGW', 'surface'),
        ('SWELL', '1 in sequence'), ('SWPER', '1 in sequence'), ('SWDIR', '1 in sequence')]

HOURS = list(range(0, 73, 3)) + list(range(78, 241, 6))
CHANNELS = ['u', 'v', 'swh', 'swp', 'swd', 'hs']
SCALE = {
    'u':   {'type': 'int8',  'k': 0.25, 'o': 0, 'miss': -128},
    'v':   {'type': 'int8',  'k': 0.25, 'o': 0, 'miss': -128},
    'swh': {'type': 'uint8', 'k': 0.04, 'o': 0, 'miss': 255},
    'swp': {'type': 'uint8', 'k': 0.1,  'o': 0, 'miss': 255},
    'swd': {'type': 'uint8', 'k': 1.5,  'o': 0, 'miss': 255},
    'hs':  {'type': 'uint8', 'k': 0.04, 'o': 0, 'miss': 255},
}
BOXES = {
    'indo': {'file': 'indo.bin', 'coast': 'coast-indo.json', 'name': 'Bali, Lombok, Sumbawa',
             'west': 110, 'north': -5, 'step': 0.25, 'nx': 49, 'ny': 41},
    'med':  {'file': 'med.bin', 'coast': 'coast-med.json', 'name': 'Israel coast',
             'west': 29, 'north': 37, 'step': 0.25, 'nx': 29, 'ny': 29},
}
# (discipline 10 ocean) category, number of each GRIB2 message we use in the subset
PARAMS = {'u': (2, 2), 'v': (2, 3), 'hs': (0, 3), 'swh': (0, 8), 'swp': (0, 9), 'swd': (0, 7)}
SWELL_LTYPE = 241  # "1 in sequence" = primary partition
EDGE = 0.01        # the grid sits +4e-6 deg off the lattice; widen the request a hair


class Fail(Exception):
    def __init__(self, msg, code=2):
        super().__init__(msg); self.code = code


class Net:
    def __init__(self, gap=MIN_GAP, abort403=True):
        self.last = 0.0; self.count = 0; self.errors = []; self.gap = gap; self.abort403 = abort403
        self.bytes = 0; self.secs = 0.0

    def get(self, url, ok404=False, tries=5, rng=None):
        hdr = {'User-Agent': UA}
        if rng: hdr['Range'] = 'bytes=%d-%d' % rng
        for a in range(tries):
            wait = self.gap - (time.time() - self.last)
            if wait > 0: time.sleep(wait)
            self.count += 1
            try:
                req = urllib.request.Request(url, headers=hdr)
                t = time.time()
                with urllib.request.urlopen(req, timeout=60) as r:
                    data = r.read()
                self.last = time.time(); self.bytes += len(data); self.secs += self.last - t
                return data
            except urllib.error.HTTPError as e:
                self.last = time.time()
                if e.code in (403, 429) and self.abort403:
                    raise Fail('NOMADS answered HTTP %d for %s: stopping' % (e.code, url), 3)
                if e.code in (403, 404) and ok404:
                    return None
                self.errors.append('HTTP %d %s' % (e.code, url))
                if e.code == 404: raise Fail('HTTP 404 for %s' % url, 4)
            except (urllib.error.URLError, TimeoutError, OSError) as e:
                self.last = time.time()
                self.errors.append('%s %s' % (type(e).__name__, url))
            time.sleep(4 * (a + 1))
        raise Fail('giving up on %s' % url, 4)


def cyc_dir(c):  # c = datetime of the cycle
    return '/pub/data/nccf/com/gfs/prod/gfs.%s/%02d/wave/gridded' % (c.strftime('%Y%m%d'), c.hour)


def fname(c, h):
    return 'gfswave.t%02dz.global.0p25.f%03d.grib2' % (c.hour, h)


def aws_url(c, h):
    return '%s/gfs.%s/%02d/wave/gridded/%s' % (AWS, c.strftime('%Y%m%d'), c.hour, fname(c, h))


def candidates(forced, now=None):
    """The cycles to try, newest first: the forced one alone, or the current 6-hour cycle and the four before it."""
    if forced:
        return [dt.datetime.strptime(forced, '%Y%m%d%H').replace(tzinfo=dt.timezone.utc)]
    now = (now or dt.datetime.now(dt.timezone.utc)).replace(minute=0, second=0, microsecond=0)
    c = now.replace(hour=now.hour - now.hour % 6)
    return [c - dt.timedelta(hours=6 * i) for i in range(5)]


def find_cycle(net, forced, aws=None, now=None):
    """-> (cycle, 'aws' | 'nomads'). Complete = the .idx of the last hour we need is there and lists SWDIR (it is written last).
    The newest cycle AWS has complete wins, even when NOMADS already has a newer one (the hours are then read from AWS);
    NOMADS is asked only when AWS has none of the candidates complete. The log says which server answered."""
    cands = candidates(forced, now)
    tag = lambda c: c.strftime('%Y%m%d %Hz')
    if aws:
        for c in cands:
            try: idx = aws.get(aws_url(c, HOURS[-1]) + '.idx', ok404=True, tries=2)
            except Fail: idx = None
            if idx and b'SWDIR' in idx:
                print('cycle %s complete on AWS' % tag(c)); return c, 'aws'
            print('cycle %s not complete on AWS' % tag(c))
    for c in cands:
        idx = net.get(BASE + cyc_dir(c) + '/' + fname(c, HOURS[-1]) + '.idx', ok404=True)   # a NOMADS 403/429 stops the run (code 3)
        if idx and b'SWDIR' in idx:
            print('cycle %s complete on NOMADS%s' % (tag(c), ' (AWS has none of the %d candidates)' % len(cands) if aws else '')); return c, 'nomads'
        print('cycle %s not complete on NOMADS' % tag(c))
    raise Fail('no complete GFS-Wave cycle found among %d candidates on %s' % (len(cands), 'AWS or NOMADS' if aws else 'NOMADS'), 4)


def subset_url(c, h, box):
    b = BOXES[box]
    west = b['west']; east = west + (b['nx'] - 1) * b['step']
    north = b['north']; south = north - (b['ny'] - 1) * b['step']
    dirq = '%%2Fgfs.%s%%2F%02d%%2Fwave%%2Fgridded' % (c.strftime('%Y%m%d'), c.hour)
    q = ('file=%s&var_UGRD=on&var_VGRD=on&var_HTSGW=on&var_SWELL=on&var_SWPER=on&var_SWDIR=on'
         '&lev_surface=on&lev_1_in_sequence=on&subregion=&leftlon=%g&rightlon=%g&toplat=%g&bottomlat=%g'
         '&dir=%s') % (fname(c, h), west - EDGE, east + EDGE, north + EDGE, south - EDGE,
                       dirq)
    return BASE + '/cgi-bin/filter_gfswave.pl?' + q


def aws_hour(aws, c, h):
    """Fetch the 6 wanted global messages of one forecast hour (idx + HTTP Range), once for both boxes."""
    url = aws_url(c, h)
    idx = aws.get(url + '.idx', ok404=True, tries=3)
    if not idx: raise Fail('AWS: no idx for f%03d' % h, 4)
    rows = []
    for ln in idx.decode().strip().splitlines():
        p = ln.split(':'); rows.append((int(p[1]), p[3], p[4]))
    rows.append((None, None, None))
    spans = []
    for i, (off, var, lev) in enumerate(rows[:-1]):
        if (var, lev) in WANT:
            end = rows[i + 1][0]
            if end is None: raise Fail('AWS: idx has no end offset for %s' % var, 4)
            if spans and spans[-1][1] + 1 == off: spans[-1][1] = end - 1   # adjacent messages: one request
            else: spans.append([off, end - 1])
    if len([1 for r in rows[:-1] if (r[1], r[2]) in WANT]) != len(WANT):
        raise Fail('AWS: idx is missing some of the wanted messages', 4)
    return b''.join(aws.get(url, rng=(a, b)) for a, b in spans)


# ---- minimal GRIB2 reader: grid template 3.0, packing templates 5.0 (simple) and 5.40 (JPEG2000)
def _sm(v, bits):  # sign-magnitude
    return -(v & ((1 << (bits - 1)) - 1)) if v >> (bits - 1) else v


def read_grib(b):
    pos = 0; out = []
    while b[pos:pos + 4] == b'GRIB':
        ln = struct.unpack('>Q', b[pos + 8:pos + 16])[0]; p = pos + 16; m = {}
        while p < pos + ln - 4:
            sl = struct.unpack('>I', b[p:p + 4])[0]; sn = b[p + 4]; s = b[p:p + sl]
            if sn == 3:
                m['ni'], m['nj'] = struct.unpack('>II', s[30:38])
                la1, lo1, _, la2, lo2, di, dj = struct.unpack('>iiBiiII', s[46:71])
                m.update(la1=_sm(la1 & 0xffffffff, 32) / 1e6, lo1=lo1 / 1e6, la2=_sm(la2 & 0xffffffff, 32) / 1e6,
                         lo2=lo2 / 1e6, di=di / 1e6, dj=dj / 1e6, scan=s[71])
            elif sn == 4:
                m['cat'], m['num'], m['ltype'] = s[9], s[10], s[22]
            elif sn == 5:
                m['npts'] = struct.unpack('>I', s[5:9])[0]; m['tmpl'] = struct.unpack('>H', s[9:11])[0]
                m['R'] = struct.unpack('>f', s[11:15])[0]
                m['E'] = _sm(struct.unpack('>H', s[15:17])[0], 16)
                m['D'] = _sm(struct.unpack('>H', s[17:19])[0], 16)
                m['nb'] = s[19]
            elif sn == 6:
                m['bitmap'] = s[6:] if s[5] == 0 else None
                if s[5] not in (0, 255): raise Fail('unsupported bitmap indicator %d' % s[5])
            elif sn == 7:
                m['data'] = s[5:]
            p += sl
        out.append(m); pos += ln
    if not out: raise Fail('response is not GRIB2 (first bytes %r)' % b[:60])
    return out


def values(m):
    """Return a (nj, ni) float array, NaN where masked, in the file's scan order."""
    n = m['ni'] * m['nj']; nb = m['nb']; cnt = m['npts']
    if m['tmpl'] == 0:
        if nb == 0:
            x = np.zeros(cnt)
        else:
            bits = np.unpackbits(np.frombuffer(m['data'], dtype=np.uint8))[:cnt * nb].reshape(cnt, nb)
            x = (bits.astype(np.uint64) << np.arange(nb - 1, -1, -1, dtype=np.uint64)).sum(axis=1).astype(np.float64)
    elif m['tmpl'] == 40:
        from PIL import Image
        a = np.array(Image.open(io.BytesIO(m['data']))).astype(np.int64).ravel()
        if nb < 16: a = a >> (16 - nb)
        x = a.astype(np.float64)[:cnt]
    else:
        raise Fail('unsupported packing template 5.%d' % m['tmpl'])
    v = (m['R'] + x * 2.0 ** m['E']) / 10.0 ** m['D']
    if m['bitmap'] is not None:
        bm = np.unpackbits(np.frombuffer(m['bitmap'], dtype=np.uint8))[:n].astype(bool)
        if bm.sum() != cnt: raise Fail('bitmap/data count mismatch')
        full = np.full(n, np.nan); full[bm] = v; v = full
    elif cnt != n:
        raise Fail('data count %d != grid %d with no bitmap' % (cnt, n))
    return v.reshape(m['nj'], m['ni'])


def to_box(m, box):
    """Place one message on the box lattice (row 0 = north), NaN outside / masked."""
    b = BOXES[box]; nx, ny, st = b['nx'], b['ny'], b['step']
    if abs(m['di'] - st) > 1e-6 or abs(m['dj'] - st) > 1e-6:
        raise Fail('unexpected grid step %s/%s' % (m['di'], m['dj']))
    v = values(m)
    if m['scan'] & 0x40: v = v[::-1]            # file runs south to north: flip so row 0 is north
    if m['scan'] & 0x80 or m['scan'] & 0x20:    # -i direction or j-consecutive: not what NOAA sends
        raise Fail('unsupported scan mode %d' % m['scan'])
    north = max(m['la1'], m['la2']); west = m['lo1']
    j0 = round((b['north'] - north) / st); i0 = round((west - b['west']) / st)
    if abs((b['north'] - north) / st - j0) > 0.05 or abs((west - b['west']) / st - i0) > 0.05:
        raise Fail('grid not on the 0.25 lattice: north %s west %s' % (north, west))
    out = np.full((ny, nx), np.nan)
    sj0, si0 = max(0, -j0), max(0, -i0)
    dj0, di0 = max(0, j0), max(0, i0)
    h = min(v.shape[0] - sj0, ny - dj0); w = min(v.shape[1] - si0, nx - di0)
    if h <= 0 or w <= 0: raise Fail('subset does not overlap the box')
    out[dj0:dj0 + h, di0:di0 + w] = v[sj0:sj0 + h, si0:si0 + w]
    covered = np.zeros((ny, nx), bool); covered[dj0:dj0 + h, di0:di0 + w] = True
    if not covered.all(): raise Fail('subset does not cover the whole %s box' % box)
    return out


def parse_subset(raw, box):
    ms = read_grib(raw); got = {}
    for key, (cat, num) in PARAMS.items():
        sel = [m for m in ms if m['cat'] == cat and m['num'] == num]
        if key in ('swh', 'swp', 'swd'): sel = [m for m in sel if m['ltype'] == SWELL_LTYPE]
        else: sel = [m for m in sel if m['ltype'] != SWELL_LTYPE]
        if len(sel) != 1: raise Fail('%s: expected 1 message for %s, got %d' % (box, key, len(sel)))
        got[key] = to_box(sel[0], box)
    return got


def fill_nearest(a):
    """NaN cells (land) take the value of the nearest valid (sea) cell."""
    nan = np.isnan(a)
    if not nan.any(): return a
    if nan.all(): return a
    sj, si = np.nonzero(~nan); lj, li = np.nonzero(nan)
    d = (lj[:, None] - sj[None, :]) ** 2 + (li[:, None] - si[None, :]) ** 2
    out = a.copy(); out[nan] = a[sj[d.argmin(axis=1)], si[d.argmin(axis=1)]]
    return out


def quantise(f, stats):
    """f: dict of float arrays -> list of 6 byte arrays (channel order) for one frame."""
    u = fill_nearest(f['u']); v = fill_nearest(f['v'])
    arr = {'u': u, 'v': v, 'swh': f['swh'], 'swp': f['swp'], 'swd': f['swd'], 'hs': f['hs']}
    # swell direction is a circle: 0..360 -> raw 0..239 (360 wraps to 0)
    out = []
    for c in CHANNELS:
        s = SCALE[c]; a = arr[c]; nanm = np.isnan(a)
        lo, hi = (-127, 127) if s['type'] == 'int8' else (0, 254)
        x = np.round((np.where(nanm, 0, a) - s['o']) / s['k'])
        if c == 'swd': x = np.mod(x, 240)
        stats[c]['clip'] += int(((x < lo) | (x > hi))[~nanm].sum())
        x = np.clip(x, lo, hi)
        x = np.where(nanm, s['miss'], x)
        out.append(x.astype(np.int8 if s['type'] == 'int8' else np.uint8))
        if (~nanm).any():
            stats[c]['min'] = min(stats[c]['min'], float(a[~nanm].min()))
            stats[c]['max'] = max(stats[c]['max'], float(a[~nanm].max()))
            stats[c]['n'] += int((~nanm).sum())
    return out


def check_files(tmp, meta, prev_run):
    """Re-read what was written and verify it. Raises Fail."""
    hours = meta['hours']
    if hours != sorted(set(hours)): raise Fail('hours not ascending')
    C = len(CHANNELS)
    if prev_run and meta['run'] <= prev_run: raise Fail('run %s is not newer than published %s' % (meta['run'], prev_run))
    for box, b in meta['boxes'].items():
        raw = open(os.path.join(tmp, b['file']), 'rb').read()
        exp = len(hours) * C * b['ny'] * b['nx']
        if len(raw) != exp: raise Fail('%s size %d != formula %d' % (box, len(raw), exp))
        a = np.frombuffer(raw, dtype=np.uint8).reshape(len(hours), C, b['ny'], b['nx'])
        for ci, c in enumerate(CHANNELS):
            s = meta['scale'][c]
            ch = a[:, ci]
            ch = ch.view(np.int8) if s['type'] == 'int8' else ch
            ok = ch != s['miss']
            if not ok.any(): raise Fail('%s channel %s is all missing' % (box, c))
            for f in range(len(hours)):
                if not ok[f].any(): raise Fail('%s frame %d channel %s is all missing' % (box, f, c))
            val = ch[ok].astype(np.float64) * s['k'] + s['o']
            lim = {'u': (-60, 60), 'v': (-60, 60), 'swh': (0, 20), 'hs': (0, 20), 'swp': (0, 40), 'swd': (0, 360)}[c]
            if val.min() < lim[0] or val.max() > lim[1]: raise Fail('%s %s out of range %s' % (box, c, (val.min(), val.max())))
        # u/v must never be missing (land filled) and wind speed within 0-60
        uv = a[:, 0:2].view(np.int8)
        if (uv == -128).any(): raise Fail('%s wind has missing cells' % box)
        spd = np.hypot(uv[:, 0] * 0.25, uv[:, 1] * 0.25)
        if spd.max() > 60: raise Fail('%s wind speed %s > 60 m/s' % (box, spd.max()))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=DEFAULT_OUT); ap.add_argument('--cache'); ap.add_argument('--cycle'); ap.add_argument('--nomads-only', action='store_true')
    args = ap.parse_args()
    out = os.path.abspath(args.out); os.makedirs(out, exist_ok=True)
    t0 = time.time(); net = Net(); aws = Net(gap=AWS_GAP, abort403=False)
    if args.nomads_only: aws = None
    prev_run = None
    try: prev_run = json.load(open(os.path.join(out, 'meta.json')))['run']
    except (OSError, ValueError, KeyError): pass
    tmp = tempfile.mkdtemp(prefix='.map-prep-', dir=out)
    try:
        c, src = find_cycle(net, args.cycle, aws)
        run = c.strftime('%Y-%m-%dT%H:00Z')
        print('cycle', run, 'from', src.upper())
        if src == 'nomads': aws = None   # AWS does not have this cycle: every hour from NOMADS
        if prev_run and run == prev_run:
            print('already published (%s), nothing to do' % run); return 0
        if prev_run and run < prev_run: raise Fail('newest complete cycle %s is older than published %s' % (run, prev_run))
        files = {k: open(os.path.join(tmp, v['file']), 'wb') for k, v in BOXES.items()}
        stats = {k: {c_: {'min': 1e9, 'max': -1e9, 'clip': 0, 'n': 0} for c_ in CHANNELS} for k in BOXES}
        fsz = {k: 0 for k in BOXES}
        route = {'aws': [0, 0.0], 'nomads': [0, 0.0]}
        for h in HOURS:
            th = time.time(); got = None; used = 'nomads'
            if aws:
                try:
                    raw = aws_hour(aws, c, h)  # one fetch of 6 global messages feeds both boxes
                    got = {box: parse_subset(raw, box) for box in BOXES}; used = 'aws'
                except (Fail, ValueError, ImportError) as e:
                    print('f%03d: AWS route failed (%s), falling back to NOMADS' % (h, e), flush=True)
                    got = None
            if got is None:
                got = {}
                for box in BOXES:
                    cp = os.path.join(args.cache, '%s_f%03d_%s.grib2' % (c.strftime('%Y%m%d%H'), h, box)) if args.cache else None
                    if cp and os.path.exists(cp): raw = open(cp, 'rb').read()
                    else:
                        raw = net.get(subset_url(c, h, box))
                        if cp: os.makedirs(args.cache, exist_ok=True); open(cp, 'wb').write(raw)
                    try: got[box] = parse_subset(raw, box)
                    except Fail as e: raise Fail('f%03d %s: %s' % (h, box, e))
            for box in BOXES:
                for q in quantise(got[box], stats[box]):
                    files[box].write(q.tobytes()); fsz[box] += q.size
            route[used][0] += 1; route[used][1] += time.time() - th
            print('f%03d ok via %s, %.1f s' % (h, used, time.time() - th), flush=True)
        for fh in files.values(): fh.close()
        meta = {'v': 1, 'run': run, 'made': dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
                'hours': HOURS, 'channels': CHANNELS, 'scale': SCALE, 'boxes': BOXES}
        with open(os.path.join(tmp, 'meta.json'), 'w') as fh:
            json.dump(meta, fh, indent=1); fh.write('\n')
        check_files(tmp, meta, prev_run)
        for box in BOXES:
            for c_ in CHANNELS:
                s = stats[box][c_]
                print('%-4s %-3s range %.2f..%.2f  clipped %d of %d' % (box, c_, s['min'], s['max'], s['clip'], s['n']))
        # replace: bins first, meta last (the page reads meta, then the bins it names)
        for name in [v['file'] for v in BOXES.values()] + ['meta.json']:
            os.replace(os.path.join(tmp, name), os.path.join(out, name))
        for r, (n, t) in route.items():
            if n: print('route %s: %d hours, %.1f s per hour' % (r, n, t / n))
        if aws: print('AWS: %d requests, %d bytes (%d per hour), %d errors' % (aws.count, aws.bytes, aws.bytes // max(1, route['aws'][0]), len(aws.errors)))
        print('written %s; %d NOMADS requests, %d retries/errors, %.0f s' % (out, net.count, len(net.errors), time.time() - t0))
        for box in BOXES:
            print('%s: %d bytes, %d per frame' % (box, fsz[box], fsz[box] // len(HOURS)))
        return 0
    except Fail as e:
        print('FAILED: %s' % e, file=sys.stderr)
        for er in net.errors: print('  http error:', er, file=sys.stderr)
        return e.code
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    sys.exit(main())
