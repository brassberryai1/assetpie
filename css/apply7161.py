# One-shot: bring css/all.css to the 7.161 strip styles.
#   7.161 replaced the .my-strip markup with .ms-* classes inside the live bar, so the 7.159 .my-strip rules are
#   dead and the 7.161 block goes where they were. Run once by .github/workflows/apply-7161.yml, which then deletes
#   both this file and itself. A second run does nothing.
import io, sys
p = 'css/all.css'
s = io.open(p, encoding='utf-8').read()
if '7.161: light live strip' in s:
    print('already applied'); sys.exit(0)
lines = s.split('\n')
hit = [i for i, l in enumerate(lines) if l.startswith('html.hide-market #liveBar')]
if not hit:
    print('anchor line not found'); sys.exit(1)
i = hit[0]
block = [
    '/* 7.161: light live strip with dark text in every theme; gains green, losses red */',
    'html body #liveBar#liveBar { background: #f4f6fa !important; color: #14181f !important; }',
    'html body #liveBar#liveBar * { color: #14181f !important; text-shadow: none !important; }',
    'html body #liveBar#liveBar .lb-live, html body #liveBar#liveBar .lb-chip { background: transparent !important; }',
    'html body #liveBar#liveBar .ms-title { font-weight: 700; }',
    'html body #liveBar#liveBar :is(.lq-up .lq-c, .lq-up .lq-a, .ms-up) { color: #0a7d33 !important; }',
    'html body #liveBar#liveBar :is(.lq-dn .lq-c, .lq-dn .lq-a, .ms-dn) { color: #c4232b !important; }',
]
drop = lines[i-5:i]
if not all(('7.159: my shares strip' in drop[0], '.my-strip' in drop[1])):
    print('the 7.159 block is not where it was expected:', drop[:2]); sys.exit(1)
out = '\n'.join(lines[:i-5] + [lines[i]] + block + [''])
io.open(p, 'w', encoding='utf-8').write(out)
print('css/all.css rewritten for 7.161')
