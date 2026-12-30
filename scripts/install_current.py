"""Switch the local unpacked Chrome extension. The versioned packages stay intact."""
from pathlib import Path
from hashlib import sha256
import argparse, json, re, tempfile, zipfile, io

def require(ok, message):
    if not ok:
        raise ValueError(message)

def checked(base, path):
    require(path.resolve().parent == base and path.resolve() == path and not path.is_symlink(),
            'Unexpected path or junction: '+str(path))
    return path

def files(folder):
    result = {}
    for path in folder.iterdir():
        checked(folder, path)
        require(path.is_file(), 'Unexpected nested directory')
        result[path.name] = path.read_bytes()
    return result

def install(dist, version):
    require(re.fullmatch(r'\d+\.\d+\.\d+',version), 'Invalid version')
    dist = dist.resolve(strict=True)
    release = checked(dist,dist/version)
    name = f'Suiye-Note-{version}.zip'
    if not (release/name).exists():name = f'Suiye-UI-Pilot-{version}.zip'
    data = checked(release,release/name).read_bytes()
    sums = checked(release,release/'SHA256.txt').read_text().splitlines()
    require(sha256(data).hexdigest()+'  '+name in sums, 'Checksum mismatch')
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        names=z.namelist()
        require(len(names)==len(set(n.lower() for n in names)) and all(
            n=='mermaid.min.js' or re.fullmatch(r'[A-Za-z0-9_-]+\.[a-z0-9]+',n) for n in names), 'Invalid paths')
        expected={n:z.read(n) for n in names}
    manifest=json.loads(expected['manifest.json'])
    require(manifest['version']==version and manifest['manifest_version']==3 and
            {'panel.html','index.html','worker.js'}<=expected.keys(),'Invalid release')
    require(files(checked(release,release/'ext'))==expected,'Release folder differs from ZIP')
    live=checked(dist,dist/'current')
    live.mkdir(exist_ok=True)
    target=checked(live,live/'ext')
    previous=checked(live,live/'previous')
    if not target.exists() and previous.exists():
        previous.rename(target)
    if target.exists() and files(target)==expected:
        return target
    with tempfile.TemporaryDirectory(dir=live) as tmp:
        stage=checked(live,Path(tmp))
        fresh=stage/'ext'
        fresh.mkdir()
        for n,b in expected.items():
            (fresh/n).write_bytes(b)
        require(files(fresh)==expected,'Incomplete staging')
        if target.exists():
            for folder in (target,previous):
                if not folder.exists():
                    continue
                old=files(folder)
                oldver=json.loads(old['manifest.json'])['version']
                require(re.fullmatch(r'\d+\.\d+\.\d+',oldver),'Unknown installed version')
                source=checked(dist,dist/oldver)
                require(old==files(checked(source,source/'ext')), 'Local changes detected, update cancelled')
            if previous.exists():
                previous.rename(stage/'old')
            target.rename(previous)
        try:
            fresh.rename(target)
        except OSError:
            if previous.exists() and not target.exists():
                previous.rename(target)
            raise
    return target

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('version',nargs='?',default=json.loads((Path(__file__).resolve().parents[1]/'package.json').read_text())['version'])
    print(install(Path(__file__).resolve().parents[1]/'dist',parser.parse_args().version))
