"""在原本 map.github.io 專案根目錄執行，保留牛牛原始程式。"""
from pathlib import Path
import re
import sys

path = Path(sys.argv[1] if len(sys.argv) > 1 else 'map.html')
original = path.read_text(encoding='utf-8')
if 'src="map-alerts.js"' in original:
    print('已更新，未重複修改。')
    raise SystemExit(0)
if not (path.parent / 'map-alerts.js').is_file():
    raise SystemExit('請先將 map-alerts.js 放在 map.html 同一層。')
# 只修改原本 cameras 陣列的非牛牛項目；三個牛牛項目逐字保留。
pattern = r'(    const cameras = \[\n)(.*?)(    \];)'
match = re.search(pattern, original, flags=re.S)
if not match:
    raise SystemExit('找不到原版 cameras 陣列，未修改檔案。')
lines = match.group(2).splitlines(keepends=True)
cows = [line for line in lines if re.search(r"name:\s*'測試牛[123]'", line)]
if len(cows) != 3:
    raise SystemExit('原版牛牛設定與預期不同，未修改檔案。')
updated = original[:match.start()] + match.group(1) + ''.join(cows) + match.group(3) + original[match.end():]
# 原本重置按鈕誤設為高雄，改回東海。
old = '      map.setView([22.6195, 120.2818], 18);'
if updated.count(old) != 1:
    raise SystemExit('找不到預期的重置座標，未修改檔案。')
updated = updated.replace(old, '      map.setView([24.1811, 120.6029], 18);', 1)
# 原來的 script、cowIcon、牛牛 marker / popup、Discord 按鈕不變。
anchor = '  </script>'
if updated.count(anchor) != 1:
    raise SystemExit('原始 script 結尾與預期不同，未修改檔案。')
updated = updated.replace(anchor, anchor + '\n  <script src="map-alerts.js"></script>', 1)
backup = path.with_name(path.name + '.before-map-update')
if not backup.exists():
    backup.write_text(original, encoding='utf-8')
path.write_text(updated, encoding='utf-8')
print(f'已更新 {path}；原版備份：{backup}（不用上傳 GitHub）')
