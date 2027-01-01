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
    # Replay one guaranteed route through 500 independent deals per difficulty.
    for difficulty, layers in [('easy',[14,12,6,4]), ('normal',[26,24,12,8,2]), ('hard',[32,30,20,10,8,6,2])]:
        stats = js("""([difficulty,layers]) => {
          level=difficulty;
          const {cols,rows}=CFG[level], shapes=new Set();
          let opening=0, forced=0, moves=0, wins=0, covered=0, links=0, greedyWins=0, forks=0;
          for(let i=1;i<=500;i++){
            seed=Math.imul(i,2654435761)>>>0;
            const route=dealMountain();
            const check=(ok,reason)=>{if(!ok) throw Error(level+' '+i+' '+reason)};
            check(tiles.length===layers.reduce((a,b)=>a+b),'count');
            check(layers.every((n,z)=>tiles.filter(t=>t.z===z).length===n),'layers');
            // Rows can be offset by half a tile. Shared edges count, corners do not.
            const base=tiles.filter(t=>!t.z);
            const reached=new Set([base[0]]);
            for(const t of reached) for(const u of base){
              const dx=Math.abs(t.x2-u.x2), dy=Math.abs(t.y2-u.y2);
              if((dx===2 && dy<2)||(dy===2 && dx<2)) reached.add(u);
            }
            check(reached.size===base.length,'base');
            shapes.add(tiles.map(t=>[t.x2,t.y2,t.z].join(',')).sort().join(';'));
            check(tiles.some(t=>t.x2%2 || t.y2%2),'offset');
            for(const t of tiles){
              check(t.x2>=0 && t.y2>=0 && t.x2+2<=cols*2 && t.y2+2<=rows*2,'bounds');
              check(!tiles.some(u=>u!==t && u.z===t.z && overlap(u,t)),'collision');
              check(!t.z || tiles.some(u=>u.z===t.z-1 && overlap(u,t)),'support');
            }
            const copies=F.map(face=>tiles.filter(t=>t.face===face).length);
            check(level==='easy' ? copies.filter(n=>n===4).length===6 && copies.filter(n=>n===2).length===6
                                  : copies.every(n=>n===(level==='normal'?4:6)), 'face counts');
            const upper=tiles.filter(t=>t.z>0);
            check(tiles.every(t=>t.faceUp || (t.z>0 && !free(t))),'hidden base or move');
            check(upper.filter(t=>t.faceUp).length===upper.length/2,'upper quota');
            const choices=availablePairs();
            check(choices>=2,'opening');
            opening+=choices;
            let hasFork=false;
            for(const [a,b] of route){
              check(a!==b && free(tiles[a]) && free(tiles[b]) && tiles[a].face===tiles[b].face,'illegal pair');
              const x=tiles[a], y=tiles[b];
              if(Math.abs(x.x2-y.x2)+Math.abs(x.y2-y.y2)>=6 && (x.z===0)!==(y.z===0)) links++;
              if(activeTiles().length===18){
                const rest=activeTiles();
                covered+=rest.filter(t=>rest.some(u=>u.z>t.z && overlap(t,u))).length;
              }
              const playable=tiles.filter(t=>free(t));
              const matches=playable.filter(t=>t.face===x.face);
              if(matches.length>=3 && activeTiles().length<=24 &&
                 activeTiles().some(t=>t.face===x.face && matches.some(u=>u.z>t.z && overlap(u,t)))) hasFork=true;
              if(availablePairs()===1 && matches.length===2) forced++;
              moves++;
              tiles[a].active=tiles[b].active=false;
            }
            check(activeTiles().length===0,'unfinished');
            if(hasFork) forks++;
            // Evaluate fresh random moves with the live rules, independent of the selector.
            tiles.forEach(t=>t.active=true);
            while(activeTiles().length){
              const options=[], open=tiles.filter(t=>free(t));
              for(const a of open) for(const b of open)
                if(a.id<b.id && a.face===b.face) options.push([a,b]);
              if(!options.length) break;
              const [a,b]=options[Math.floor(Math.random()*options.length)];
              a.active=b.active=false;
            }
            if(!activeTiles().length) wins++;
            // Recount the entire board after each candidate, independently
            // checking the incremental gain calculation on the first deals.
            const graph=blockers(tiles), removed=new Uint8Array(tiles.length);
            const open=[], after=[], available=new Uint8Array(tiles.length);
            seed=Math.imul(i,1234568)>>>0;
            for(let step=0;step<route.length;step++){
              openTiles(graph,removed,open);
              for(const id of open) available[id]=1;
              let best=-1, x, y;
              for(const a of open) for(const b of open){
                if(a>=b || tiles[a].face!==tiles[b].face) continue;
                removed[a]=removed[b]=1;
                openTiles(graph,removed,after);
                removed[a]=removed[b]=0;
                if(i<=20) check(gainForPair(graph,removed,available,a,b)===after.length-open.length+2,'gain');
                const value=after.length+Math.random();
                if(value>best){ best=value; x=a; y=b; }
              }
              if(best<0) break;
              removed[x]=removed[y]=1;
            }
            if(removed.every(Boolean)) greedyWins++;
          }
          return [shapes.size,opening/500,forced/moves,wins/500,covered/500,links/moves,greedyWins/500,forks/500];
        }""", [difficulty,layers])
        print(difficulty, stats, flush=True)
        assert stats[0] > 1 and stats[2] < .35
        assert stats[4] >= {"easy":4,"normal":6,"hard":8}[difficulty]
        assert stats[5] >= {"easy":.15,"normal":.30,"hard":.4}[difficulty]
        assert stats[3] < {"easy":.7,"normal":.22,"hard":.12}[difficulty]
        assert stats[6] < {"easy":.8,"normal":.22,"hard":.11}[difficulty]
        assert stats[7] > .5
    page.reload()
    assert js("new Set(F.map(picture)).size === 18")
    assert js("F.slice(7,10).every(f => picture(f).includes('萬') && !picture(f).includes('万'))")
    assert js("!titleScreen.hidden && !tiles.length && !started && seconds===0")
    assert page.locator("#levels button").count() == 3
    assert page.locator("#difficulty").count() == 0
    page.click("#ranking-open")
    assert page.is_visible("#rank-empty")
    page.click("#ranking-close")
    page.click("#type-size")
    page.reload()
    assert js("document.documentElement.classList.contains('large')")
    def menu_action(selector):
        page.click("#menu-open")
        assert js("paused() && options.open")
        page.click(selector)

    for width, height in [(320, 640), (390, 844), (430, 920), (844, 390), (1280, 840)]:
        page.set_viewport_size({"width": width, "height": height})
        for level, count in [("hard", 108), ("normal", 72), ("easy", 36)]:
            if js("titleScreen.hidden"):
                menu_action("#to-title")
            assert js("!titleScreen.hidden && document.documentElement.scrollWidth <= innerWidth")
            assert js("Array.from(levelButtons).every(b=>b.offsetHeight>=44 && b.scrollWidth<=b.clientWidth)")
            page.click(f'[data-level="{level}"]')
            assert js("titleScreen.hidden && !started && seconds===0")
            assert page.locator("#total-score").inner_text() == "0点"
            assert page.locator(".tile").count() == count
            assert js("document.documentElement.scrollWidth <= innerWidth")
            assert js("availablePairs()>=2 && !locked && tiles.some(t=>t.face===treasure)")
            assert js("""[...board.querySelectorAll('.free')].every(button=>{
                const r=button.getBoundingClientRect();
                return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2).closest('.tile')===button;
            })""")
            assert js("Array.from(document.querySelectorAll('.free')).every(b=>b.querySelector('svg'))")
            assert page.locator('.tile[data-layer="0"] svg').count() == {"easy":14,"normal":26,"hard":32}[level]
            assert page.locator('.tile:not([data-layer="0"]) svg').count() == {"easy":11,"normal":23,"hard":38}[level]
            assert not page.locator(".back svg").count()
            assert js("""[...board.querySelectorAll('.blocked')].every(b=>{
                const t=tiles[Number(b.dataset.id)];
                return t.faceUp ? b.matches('.preview-face') && !!b.querySelector('svg') &&
                    b.getAttribute('aria-label').includes(faceLabel(t.face))
                    : !!b.querySelector('.back') && b.getAttribute('aria-label').includes('裏向き牌');
            })""")
            assert js("Array.from(document.querySelectorAll('.actions button:not([hidden])')).every(b=>b.offsetHeight>=44)")
            assert js("document.documentElement.scrollHeight <= innerHeight + 1")
            assert page.locator(".actions button:visible").count() == 3
            assert js("$('#hint').scrollWidth <= $('#hint').clientWidth && $('#hint').scrollHeight <= $('#hint').clientHeight")
            if width == 390:
                tile = page.locator(".tile").first.bounding_box()
                assert tile["width"] >= {"easy":107,"normal":83,"hard":68}[level]
                assert tile["height"] >= {"easy":122,"normal":96,"hard":96}[level]
            menu_action("#type-size")
            page.click("#menu-close")
            assert js("document.documentElement.scrollWidth <= innerWidth")
            menu_action("#type-size")
            page.click("#menu-close")
        menu_action("#album")
        page.click("#gallery form button")
        page.click("#menu-close")
    menu_action("#type-size")
    page.click("#menu-close")
    page.wait_for_timeout(100)
    assert not page.locator("#auto").count()
    assert not page.locator(".hint").count()
    original_faces = js("tiles.map(t=>t.faceUp)")
    for selector in ('.preview-face', '.blocked:not(.preview-face)'):
        js("selector=>$(selector).click()",selector)
        assert js("selected===null && activeTiles().length===36 && !started && !score")
    assert js("tiles.map(t=>t.faceUp)") == original_faces
    assert js("!started && !score")
    js("hint(); treasure=tiles[Number($('.hint').dataset.id)].face;render()")
    page.click("#hint")
    ids = js("Array.from(board.querySelectorAll('.hint'),t=>t.dataset.id)")
    page.click(f'[data-id="{ids[0]}"]')
    assert js("$('#sample').innerHTML === $('.selected .face svg').outerHTML")
    assert js("tiles.map(t=>t.faceUp)") == original_faces
    assert page.locator('.selection-mark').inner_text() == '✓'
    page.wait_for_selector(f'.hint[data-id="{ids[1]}"]')
    page.click(f'[data-id="{ids[1]}"]')
    page.wait_for_function("!locked")
    assert js("$('#sample').hidden")
    assert js("score===300 && activeTiles().length===34")
    assert js("$('#total-score').textContent === '300点' && !msg.textContent")
    assert js("$('#score').textContent === '300'")
    page.click("#menu-open")
    page.click("#ranking-open")
    page.click('[data-rank="hard"]')
    assert js("level==='easy' && paused() && !scoresFor('easy').length")
    before = js("seconds")
    page.wait_for_timeout(1100)
    assert js("seconds") == before
    page.click("#ranking-close")
    page.keyboard.press("Escape")
    assert not js("paused()")
    # Advance the clock an hour and find a legal pair without asking for a hint.
    js("""() => {
        const now = Date.now;
        Date.now = () => now() + 3600000;
        const freeTiles = activeTiles().filter(t=>free(t));
        const a = freeTiles.find(t=>freeTiles.some(u=>t!==u && t.face===u.face));
        const b = freeTiles.find(t=>t!==a && t.face===a.face);
        treasure = null;
        for (const t of [a,b]) board.querySelector('[data-id="'+t.id+'"]').click();
        Date.now = now;
    }""")
    page.wait_for_function("!locked")
    assert js("score===500 && combo===2")
    page.click("#hint")
    assert js("score===450 && combo===0 && $('#total-score').textContent==='450点'")
    page.click("#undo")
    assert js("score===250 && combo===0")
    menu_action("#shuffle")
    assert js("score===150 && combo===0")
    assert js("""()=>{
        const upper=activeTiles().filter(t=>t.z);
        return activeTiles().every(t=>t.faceUp || (t.z && !free(t))) &&
          upper.filter(t=>t.faceUp).length===Math.max(Math.ceil(upper.length/2),upper.filter(t=>free(t)).length);
    }""")
    page.click("#undo")
    assert js("score===0 && activeTiles().length===36 && peak===0")
    assert js("tiles.map(t=>t.faceUp)") == original_faces
    assert page.locator("#total-score").inner_text() == "0点"
    menu_action("#to-title")
    assert js("paused() && !restartDialog.hidden")
    page.keyboard.press("Escape")
    assert js("started && !gameScreen.inert && activeTiles().length===36")
    menu_action("#to-title")
    page.click("#restart-confirm")
    assert js("!titleScreen.hidden && tiles.length===0 && !started")
    page.click('[data-level="easy"]')
    page.locator(".free").first.click()
    menu_action("#restart")
    page.click("#restart-cancel")
    assert js("started")
    # A vertical stack cannot be fixed by swapping faces.
    js("""score=75;combo=4;selected=null;tiles=tiles.slice(0,2).map((t,z)=>({...t,z,x2:0,y2:0,face:F[0]}));render()""")
    assert js("!availablePairs() && !$('#rescue').hidden && $('#hint').hidden")
    js("hint()")
    assert js("score===75 && combo===4")
    page.click("#rescue")
    assert js("score===0 && combo===0")
    assert js("availablePairs()===1")
    for index, level in enumerate(["easy", "normal", "hard", "easy", "easy", "easy"]):
        if js("titleScreen.hidden"):
            menu_action("#to-title")
            if page.is_visible("#restart-confirm"):
                page.click("#restart-confirm")
        page.click(f'[data-level="{level}"]')
        js("""async () => {
          for(let i=0; i<65 && activeTiles().length; i++) {
            if (!availablePairs()) reshuffle();
            if (activeTiles().some(t=>free(t) && !t.faceUp)) throw Error('hidden legal move');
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
        assert js("$('#total-score').textContent === score.toLocaleString('ja-JP')+'点' && $('#result').textContent.endsWith($('#total-score').textContent)")
        assert js("scoresFor(level).some(row=>row.score===score)")
        assert page.is_visible("#finish-rank")
        js("complete()")
        assert js("progress.count") == index + 1
        if index % 2:
            page.click("#clear-title-button")
            assert js("!titleScreen.hidden && !started && !locked")
        else:
            page.click("#again")
            assert js("level") == level
            assert js("!started && !locked && titleScreen.hidden")
    page.reload()
    assert page.locator('[data-level="easy"] small').inner_text() == "前回"
    page.click("#album")
    assert page.locator("#pictures button:enabled").count() == 6
    page.click("#gallery form button")
    page.click('[data-level="easy"]')
    assert js("progress.hard.score > 0 && !$('#auto')")
    # Effects are decorative. They must leave the same targets clickable.
    for width, height in [(390, 844), (1280, 840)]:
        page.set_viewport_size({"width": width, "height": height})
        page.emulate_media(reduced_motion="no-preference")
        page.wait_for_function("!reduceMotion.matches")
        for count, gold, rim in [(1, False, '1'), (2, False, '2'), (3, False, '3'),
                                 (5, False, '4'), (1, True, 'gold')]:
            info = js("""([count,gold]) => {
                effectLayer.replaceChildren();
                const pair = [...board.querySelectorAll('.free')].slice(0,2);
                showMatchEffects(pair,count,gold);
                const r = pair[0].getBoundingClientRect();
                return [board.dataset.glow, !!board.querySelector('.star'),
                        !!board.querySelector('.comet'),
                        document.elementFromPoint(r.x+r.width/2,r.y+r.height/2).closest('.tile') === pair[0]];
            }""", [count,gold])
            assert info == [rim, True, gold, True]
        js("for(let i=0;i<6;i++) showMatchEffects([...board.querySelectorAll('.free')].slice(0,2),5,true)")
        assert js("effectLayer.childElementCount <= 64")
        js("newGame();showerPetals()")
        assert js("confetti.childElementCount === 28 && $('#blossoms').childElementCount === 14 && !board.dataset.glow")
        js("newGame()")
        page.emulate_media(reduced_motion="reduce")
        page.wait_for_function("reduceMotion.matches")
        js("showMatchEffects([...board.querySelectorAll('.free')].slice(0,2),5,true);showerPetals()")
        assert js("!confetti.childElementCount && !$('#blossoms').childElementCount && !effectLayer.childElementCount && !board.dataset.glow")
    # The score, selected tile and hint must fit even with large text.
    js("document.documentElement.classList.add('large');score=400000;selected=Number($('.free').dataset.id);render();setMessage('黄色の2枚を選択')")
    for width, height in [(320, 640), (390, 844), (568, 320), (844, 390), (1280, 840)]:
        page.set_viewport_size({"width": width, "height": height})
        assert page.locator("#total-score").inner_text() == "400,000点"
        assert js("""() => {
            const rect = s => $(s).getBoundingClientRect();
            const t = rect('#total-score'), sample = rect('#sample'), b = rect('#board');
            return t.right <= innerWidth && rect('#message').bottom <= rect('.actions').top &&
                (innerWidth > innerHeight ? t.left >= b.right && t.top >= sample.bottom
                                         : t.top >= b.bottom && t.left >= sample.right);
        }"""), width
    page.reload()
    assert js("['easy','normal','hard'].map(d=>scoresFor(d).length)") == [4,1,1]
    # A legacy high score has no timestamp. Separate rounds can tie.
    js("""writeSetting('mahjong-album',JSON.stringify({count:1,easy:{score:850000,time:60,peak:9}}))""")
    page.reload()
    page.click("#ranking-open")
    assert page.locator('#rank-rows td').all_text_contents() == ['1位','850,000点','―']
    page.click("#ranking-close")
    js("""async () => {
      for (const points of [850000,800000,700000,600000,500000,400000,300000,200000,100000,100000,50000]) {
        newGame(); score=points; tiles=[]; complete();
        while(clearDialog.hidden) await new Promise(r=>setTimeout(r,15));
        if(points===100000 && $('#finish-rank span').textContent!=='ランキング 10位') throw Error('cutoff');
      }
    }""")
    assert not page.is_visible('#finish-rank')
    page.reload()
    js("setLarge(true)")
    page.click('#ranking-open')
    assert page.locator('#rank-rows tr').count() == 10
    assert page.locator('#rank-rows td:first-child').all_text_contents()[:3] == ['1位','1位','3位']
    assert js("scoresFor('easy')[0].date && scoresFor('easy')[1].date===null && scoresFor('easy')[9].score===100000")
    for width, height in [(320,640), (390,844), (568,320), (844,390), (1280,840)]:
        page.set_viewport_size({"width":width,"height":height})
        assert js("ranking.scrollHeight<=ranking.clientHeight+1 && $('#rank-list').scrollWidth<=$('#rank-list').clientWidth")
        page.locator('#rank-rows tr').last.scroll_into_view_if_needed()
        assert js("$('#ranking-close').getBoundingClientRect().top>=0")
    page.click('[data-rank="normal"]')
    assert page.is_visible("#rank-empty")
    # Award type follows the displayed rank, including ties. The picture stays
    # visible when the primary action receives focus on short landscape screens.
    page.click('#ranking-close')
    for width,height,motion in [(390,844,'no-preference'),(568,320,'no-preference'),(1280,840,'reduce')]:
        page.set_viewport_size({"width":width, "height":height})
        page.emulate_media(reduced_motion=motion)
        page.wait_for_function(f"reduceMotion.matches === {str(motion=='reduce').lower()}")
        for place,award in [(1,'gold'),(2,'silver'),(3,'bronze'),(4,'none'),(10,'none'),(11,'none')]:
            js("""place => {
              newGame(); score=20000;
              progress[level]={score:30000,time:30,peak:9,top:[
                ...Array.from({length:place-1},()=>({score:30000})),{score}].slice(0,10)};
              tiles=[];complete();
            }""",place)
            page.wait_for_function('!clearDialog.hidden')
            if motion=='reduce':
                assert not page.is_visible('#rank-climb')
            else:
                page.wait_for_selector('#dialog.landed')
                assert page.locator('.current-score span').first.inner_text()==(f'{place}位' if place<=10 else '圏外')
                assert page.locator('.current-score strong').inner_text()=='20,000点'
                assert js("$('.current-score').scrollWidth <= $('.current-score').clientWidth")
                if place<=10:
                    assert js("climb.lastElementChild.previousElementSibling.firstChild.textContent")==f'{place}位'
                page.wait_for_function("climb.hidden")
            assert js("clearDialog.dataset.award") == award
            assert page.is_visible('#finish-rank svg') == (place<=3)
            assert page.is_visible('#finish-rank') == (place<=10)
            if place<=3:
                assert js("$('#reward').getBoundingClientRect().top >= 0 && $('#again').getBoundingClientRect().bottom <= innerHeight")
                assert page.is_visible('#finish-rank .crown') == (place==1)
            if motion=='reduce':
                assert js("!$('#blossoms').childElementCount && !confetti.childElementCount")
            else:
                assert page.locator('#blossoms .firework').count() == (28 if place==1 else 0)
                assert page.locator('#blossoms .award-star').count() == (16 if place in (2,3) else 0)
                assert js("$('#blossoms').childElementCount + confetti.childElementCount + effectLayer.childElementCount <= 64")
            page.click('#again')
            assert js("!$('#blossoms').childElementCount && !confetti.childElementCount")
    # A duplicate completion or a skip cannot save twice or replay a celebration.
    page.emulate_media(reduced_motion='no-preference')
    page.wait_for_function('!reduceMotion.matches')
    page.set_viewport_size({"width":390,"height":844})
    js("""newGame();progress[level]={score:10000,peak:5,time:15,
        top:Array.from({length:10},(_,i)=>({score:10000-i*1000}))};
        score=8500;tiles=[];complete();complete()""")
    page.wait_for_selector('#rank-climb')
    start_y=page.locator('.current-score').bounding_box()['y']
    page.wait_for_selector('#dialog.landed')
    assert page.locator('.current-score').bounding_box()['y'] < start_y
    assert js("$('#finish-rank span').textContent==='ランキング 3位' && JSON.parse(readSetting('mahjong-album'))[level].top.filter(r=>r.score===8500).length===1")
    page.click('#again')
    js("score=11000;tiles=[];complete()")
    page.wait_for_selector('#rank-climb')
    page.click('#clear-title-button')
    page.wait_for_timeout(3000)
    assert js("!titleScreen.hidden && clearDialog.hidden && climb.hidden && !climb.childElementCount && !confetti.childElementCount && !$('#blossoms').childElementCount")
    page.emulate_media(reduced_motion='reduce')
    # Force full-height and partial rebuilds on a stack with only one free tile.
    for difficulty in ['easy','normal','hard']:
        js("""d => {
            level=d;
            newGame();
            const {cols,rows}=CFG[d];
            const counts=()=>F.map(face=>activeTiles().filter(t=>t.face===face).length).join();
            for(const n of [totalTiles, totalTiles-2, 10, 2]){
              tiles.forEach((t,i)=>Object.assign(t,{active:i<n,x2:0,y2:0,z:i,face:F[Math.floor(i/2)%F.length]}));
              const before=counts();
              reshuffle();
              if(counts()!==before) throw Error('shuffle counts');
              const byRow=new Map();
              for(const t of activeTiles()){
                if(t.x2<0 || t.y2<0 || t.x2+2>cols*2 || t.y2+2>rows*2) throw Error('shuffle bounds');
                const key=t.z*100+t.y2;
                if(!byRow.has(key)) byRow.set(key,[]);
                byRow.get(key).push(t);
              }
              for(const row of [...byRow.values()].reverse()){
                while(row.length){
                  const a=row.shift(), b=row.pop();
                  if(!b || !free(a) || !free(b) || a.face!==b.face) throw Error('shuffle solution');
                  a.active=b.active=false;
                }
              }
            }
        }""", difficulty)
    assert not errors, errors
    browser.close()
    print("PASS")
