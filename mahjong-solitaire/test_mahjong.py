"""Run with Python Playwright and Chromium. CHROME may specify a local executable."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as engine:
    browser = engine.chromium.launch(executable_path=os.getenv("CHROME"))
    page = browser.new_page(reduced_motion="reduce")
    errors = []
    page.set_default_timeout(4000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""let seed=7123;
        Math.random=()=> ((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);""")
    page.goto(Path(__file__).with_name("index.html").resolve().as_uri())
    js = page.evaluate
    assert js("new Set(F.map(picture)).size === 18")
    assert js("F.slice(7,10).every(f => picture(f).includes('萬') && !picture(f).includes('万'))")
    page.click("#type-size")
    page.reload()
    assert js("document.documentElement.classList.contains('large')")
    for width, height in [(320, 640), (390, 844), (430, 920), (844, 390), (1280, 840)]:
        page.set_viewport_size({"width": width, "height": height})
        for level, count in [("hard", 108), ("normal", 72), ("easy", 36)]:
            page.select_option("#difficulty", level)
            assert page.locator(".tile").count() == count
            assert js("document.documentElement.scrollWidth <= innerWidth")
            assert js("availablePairs()>0 && !locked")
            assert js("Array.from(document.querySelectorAll('.free')).every(b=>b.querySelector('svg'))")
            assert not page.locator(".blocked svg").count()
            assert js("Array.from(document.querySelectorAll('.actions button')).every(b=>b.offsetHeight>=44)")
            page.click("#type-size")
            assert js("document.documentElement.scrollWidth <= innerWidth")
            page.click("#type-size")
        page.click("#album")
        page.click("#gallery form button")
    page.click("#type-size")
    page.wait_for_timeout(100)
    for delay, selector, n in [(10, "#hint.guide", 1), (20, ".tile.hint", 2), (30, ".lift", 2)]:
        js(f"idleSince=Date.now()-{delay*1000};idle()")
        assert page.locator(selector).count() == n, (selector,js("[idleStage, paused(),locked,level]"))
    page.click("#auto")
    js("idleSince=Date.now()-31000;idle()")
    assert not page.locator(".hint").count()
    js("$('.blocked').click()")
    assert js("!started && !score")
    js("hint(); treasure=tiles[Number($('.hint').dataset.id)].face;render()")
    page.click("#hint")
    ids = js("Array.from(board.querySelectorAll('.hint'),t=>t.dataset.id)")
    page.click(f'[data-id="{ids[0]}"]')
    assert js("$('#sample').innerHTML === $('.selected .face svg').outerHTML")
    assert page.locator('.selection-mark').inner_text() == '✓'
    page.wait_for_selector(f'.hint[data-id="{ids[1]}"]')
    page.click(f'[data-id="{ids[1]}"]')
    page.wait_for_function("!locked")
    assert js("$('#sample').hidden")
    assert js("score===300 && activeTiles().length===34")
    page.click("#shuffle")
    page.click("#undo")
    assert js("score===0 && activeTiles().length===36 && peak===0")
    page.click("#restart")
    page.click("#restart-cancel")
    assert js("started")
    # A vertical stack cannot be fixed by swapping faces.
    js("""tiles=tiles.slice(0,2).map((t,z)=>({...t,z,x2:0,y2:0,face:F[0]}));render()""")
    assert js("!availablePairs() && $('#shuffle').classList.contains('guide')")
    page.click("#shuffle")
    assert js("availablePairs()===1")
    for index, level in enumerate(["easy", "normal", "hard", "easy", "easy", "easy"]):
        js(f"level='{level}';difficulty.value=level;newGame()")
        js("""async () => {
          for(let i=0; i<65 && activeTiles().length; i++) {
            if (!availablePairs()) reshuffle();
            hint();
            const pair=[...board.querySelectorAll('.hint')];
            if(pair.length!==2) throw Error('hint');
            const id=pair[1].dataset.id;
            pair[0].click();
            board.querySelector('[data-id="'+id+'"]').click();
            while(locked && activeTiles().length) await new Promise(r=>setTimeout(r,15));
          }
        }""")
        page.wait_for_selector("#again", timeout=2500)
        assert js("activeTiles().length===0 && progress.count") == index+1
        page.click("#again")
    page.reload()
    page.click("#album")
    assert page.locator("#pictures button:enabled").count() == 6
    assert js("progress.hard.score > 0 && !$('#auto').checked")
    assert not errors, errors
    browser.close()
    print("PASS")
