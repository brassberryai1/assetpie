# Rebuild css/all.css after editing any stylesheet. Order matters.
import io
FILES = ['css/app.css', 'css/themes2.css', 'css/kits-2-18.css', 'css/kits-3-15.css', 'css/kits-3-16.css', 'css/kits-4-02.css', 'css/ui3d.css', 'css/softglass.css', 'css/kits-4-21.css', 'css/kits-6-01.css', 'css/kits-6-10.css', 'css/kits-6-24.css', 'css/kits-6-37.css', 'css/layout-dial.css', 'css/kits-6-42.css', 'css/fix-6-42.css', 'css/glass-6-42.css', 'css/touch-6-44.css', 'css/kits-6-45.css', 'css/kits-6-47-sculpted.css', 'css/dial-detail-6-48.css', 'css/kits-6-51-hardware.css', 'css/fix-7-02.css', 'css/fix-7-03.css', 'css/sort-7-12.css', 'css/sheetrows-7-13.css', 'css/soft-full.css', 'css/snap-7-72.css']
EXTRA = io.open('css/all.css', encoding='utf-8').read().split('/* 7.80:')[1]
out = [f'/* == {f} == */\n' + io.open(f, encoding='utf-8').read() for f in FILES]
io.open('css/all.css', 'w', encoding='utf-8').write('\n'.join(out) + '\n/* 7.80:' + EXTRA)
