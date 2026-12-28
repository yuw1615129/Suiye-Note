"""Use only a disposable Chrome profile and release copies."""
from pathlib import Path
import tempfile, shutil, sys, uuid, re
from playwright.sync_api import sync_playwright
from install_current import install
dist=Path(__file__).resolve().parents[1]/'dist'
a,b=sys.argv[1:]
if not __debug__ or not all(re.fullmatch(r'\d+\.\d+\.\d+',v) for v in (a,b)) or a==b:
    raise ValueError('Two distinct local release numbers required')
with tempfile.TemporaryDirectory() as tmp,sync_playwright() as p:
    root=Path(tmp).resolve()
    for version in [a,b]:
        shutil.copytree(dist/version,root/version)
    marker=str(uuid.uuid4())
    ids=set()
    for i,v in enumerate([a,b,a]):
        ext=install(root,v)
        c=p.chromium.launch_persistent_context(str(root/'profile'),channel='chrome',headless=True,
            args=['--enable-unsafe-extension-debugging'],ignore_default_args=['--disable-extensions'])
        try:
            eid=c.browser.new_browser_cdp_session().send('Extensions.loadUnpacked',{'path':str(ext)})['id']
            ids.add(eid)
            t=c.new_page()
            t.goto('chrome-extension://'+eid+'/index.html')
            t.wait_for_selector('nav button',timeout=5500)
            assert t.evaluate('chrome.runtime.getManifest().version')==v
            if not i:
                t.click('#add')
                t.fill('#title',marker)
                assert t.evaluate('save()')
                t.evaluate("localStorage.setItem('suiye.project.v1.'+current.id,'升级测试')")
            else:
                assert t.evaluate("m=>notes.some(n=>n.title===m&&localStorage.getItem('suiye.project.v1.'+n.id)==='升级测试')",marker)
            print('verified',v,eid)
        finally:
            c.close()
    assert len(ids)==1
    bad=root/b/f'Suiye-Note-{b}.zip'
    if not bad.exists():bad=next((root/b).glob('*-UI-*.zip'))
    bad.write_bytes(b'bad')
    try:
        install(root,b)
    except ValueError as e:
        assert 'Checksum' in str(e)
    else:
        raise AssertionError('accepted damaged package')
    assert install(root,a)==ext
    print('upgrade, rollback, corrupt package PASS')
