from pathlib import Path

TARGET = Path('js/testnet-treasury-admin.js')
OLD = "var anchor = main.querySelector('.rules-panel');"
NEW = """var anchor = main.querySelector('.ownership-panel') ||
      main.querySelector('.liquidity-panel') ||
      main.querySelector('.payment-verification-panel') ||
      main.querySelector('.rules-panel');"""

if not TARGET.is_file():
    raise SystemExit(f'ERROR: {TARGET} was not found. Run this from the test-albukhr-app repository root.')

source = TARGET.read_text(encoding='utf-8')
if source.count(OLD) == 1:
    TARGET.write_text(source.replace(OLD, NEW, 1), encoding='utf-8')
    print('SUCCESS: ALBUKHR TREASURY now inserts before the first Admin panel (Project Ownership).')
elif source.count(NEW) == 1:
    print('NO CHANGE: The ALBUKHR TREASURY ordering fix is already present.')
else:
    raise SystemExit('ERROR: Expected original insertion line was not found exactly once. No file was changed.')
