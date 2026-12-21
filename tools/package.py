"""Produce a clean, portable release from the current commit and production build.
Usage: after npm run build and git commit, run python3 tools/package.py.
"""
from pathlib import Path
from subprocess import check_output, run
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parent.parent
assert Path.cwd() == root
if check_output(['git', 'status', '--porcelain']):
    raise SystemExit('Please commit source changes before packaging.')
artifacts = root / 'artifacts'
artifacts.mkdir(exist_ok=True)
bundle = artifacts / 'history-dual.bundle'
run(['git', 'bundle', 'create', str(bundle), '--all'], check=True)
run(['git', 'bundle', 'verify', str(bundle)], check=True)
files = check_output(['git', 'ls-files', '-z']).decode().strip('\0').split('\0')
release = artifacts / '零点突击-双地图版-完整工程.zip'
with ZipFile(release, 'w', ZIP_DEFLATED, compresslevel=9) as z:
    for name in files:
        z.write(root / name, 'zero-assault/' + name)
    z.write(bundle, 'history.bundle')
    z.write(root / 'dist' / '零点突击.html', '零点突击.html')
    for path in (root / 'dist').rglob('*'):
        if path.is_file() and path.name != '零点突击.html':
            z.write(path, 'web/' + path.relative_to(root / 'dist').as_posix())
    z.write(root / 'node_modules' / 'three' / 'LICENSE', 'web/THREE-LICENSE.txt')
    for name in ['harbor-menu.jpg', 'harbor-back.jpg', 'feel.jpg', 'live-feel.jpg', 'canyon-menu.jpg', 'canyon-motion.jpg', 'canyon-training.jpg', 'canyon-setup.jpg', 'canyon-bridge.jpg', 'public-canyon-training.jpg', 'public-canyon-menu.jpg', 'public-canyon-setup.jpg', 'field.jpg', 'duel.jpg', 'shop.jpg', 'trajectory.jpg', 'smoke.jpg', 'report.jpg', 'endurance.json']:
        path = artifacts / name
        if path.is_file():
            z.write(path, 'verification/' + name)
    z.writestr('先读我.txt', '零点突击 · ZERO ASSAULT  双地图版\n\n电站直达：https://zero-assault.deed.page/?map=canyon\n主菜单选地图，进入训练场左上角「动作调试」，或从设置选择预设。\n\n离线试玩：用支持 WebGL 2 和 JavaScript 的浏览器打开“零点突击.html”，横握设备。不要在附件预览器中运行。\n\niPhone、陀螺仪和主屏幕模式：把 web 文件夹内的全部内容部署到 HTTPS 静态站点，通过 Safari 或 Chrome 打开。\n\n源码与说明：zero-assault/README.md；验收记录：zero-assault/PROGRESS.md。\n复原 Git 历史：在解压目录运行 git clone history.bundle zero-assault-git，之后在生成的目录中运行 npm ci。\nverification：部分测试截图和软件渲染环境长测数据，不是手机 GPU 性能报告。\n')
with ZipFile(release) as z:
    assert z.testzip() is None
    print(f'{len(z.infolist())} files, {release.stat().st_size} bytes')
