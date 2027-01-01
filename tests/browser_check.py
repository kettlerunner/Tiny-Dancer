"""Run after installing Playwright and Chromium. No external requests, music or account."""

import tempfile
import threading
import wave
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from local404 import moves
from local404.library import Library
from local404.server import Host


def run():
    with tempfile.TemporaryDirectory() as directory, sync_playwright() as pw:
        lib = Library(Path(directory))
        with Host(lib) as host:
            threading.Thread(target=host.serve_forever, daemon=True).start()
            browser = pw.chromium.launch(args=["--mute-audio"])
            page = browser.new_page(viewport={"width": 1260, "height": 860})
            page.set_default_timeout(5500)
            mistakes = []
            page.on("pageerror", lambda e: mistakes.append(e.message))
            page.on(
                "request",
                lambda q: (
                    mistakes.append("Unexpected remote request")
                    if not q.url.startswith(host.url)
                    else None
                ),
            )
            page.goto(host.url)
            click = page.click
            click("#try")
            page.wait_for_timeout(900)
            assert page.locator("#stage").get_attribute("data-scene")
            click('[data-tab="moves"]')
            page.select_option("#feet", "3")
            click("#approve")
            click("#coach")
            page.locator("#examples").filter(has_text="4 examples").wait_for()
            click("#keep")
            page.locator("#saved button").first.wait_for()
            code = moves.encode(dict(v=1, steps=[7, 23], name="Spin Doctor", parent=0))
            page.fill("#code", code)
            click("#import")
            page.wait_for_timeout(300)
            assert page.input_value("#moveName") == "Spin Doctor"
            click("#perform")
            click("#share")
            click("dialog button[value=cancel]")
            page.route(
                "**/community",
                lambda r: r.fulfill(
                    json=[
                        dict(
                            move=moves.decode(code),
                            number=123,
                            author="sample",
                            comments=1,
                            applause=3,
                        )
                    ]
                ),
            )
            click('[data-tab="clubhouse"]')
            click("#board")
            page.get_by_role("button", name="Follow", exact=True).click()
            page.get_by_role("button", name="Preview & remix").click()
            click("#keep")
            page.wait_for_timeout(300)
            assert lib.state()["moves"][0]["parent"] == 123
            assert lib.state()["following"] == ["sample"]
            click("#settings")
            page.fill("#venue", "The Wobble")
            page.locator("#venue").press("Tab")
            page.select_option("#palette", "blue")
            page.reload()
            page.locator("#club").filter(has_text="The Wobble").wait_for()
            # A single front point should follow horizontal motion on every pointer.
            click('[data-tab="discover"]')
            page.evaluate("""async () => {
              const {soundMap}=await import('./map.js');
              const c=document.querySelector('#map'),g=c.getContext('2d');
              const draw=g.arc.bind(g);g.arc=(...args)=>{window.point=args.slice(0,2);draw(...args)};
              soundMap(()=>{})([{id:1,sound:'Lift & swing',vec:[0,.4,0,0,.4,0,0,.47,.2,.55,.65,0]}],1);
            }""")
            canvas = page.locator("#map")
            box = canvas.bounding_box()
            for kind in ["mouse", "pen", "touch"]:
                for dx, dy in [(28, 0), (-28, 0), (0, 24), (0, -24)]:
                    canvas.press("Home")
                    x, y = page.evaluate("point")
                    a, b = box["x"] + 120, box["y"] + 85
                    page.mouse.move(a, b)
                    page.mouse.down()
                    canvas.evaluate(
                        """(c,args)=>c.dispatchEvent(new PointerEvent("pointermove",{
                        pointerId:1,isPrimary:true,pointerType:args[0],buttons:1,clientX:args[1],clientY:args[2]
                    }))""",
                        [kind, a + dx, b + dy],
                    )
                    page.mouse.up()
                    xx, yy = page.evaluate("point")
                    assert (
                        (xx - x) * dx > 0
                        if dx
                        else (yy - y) * dy * (1 if kind == "mouse" else -1) > 0
                    ), (kind, dx, dy, x, y, xx, yy)
            for width in [1260, 820, 390, 320]:
                page.set_viewport_size({"width": width, "height": 870})
                for tab in ("library", "discover", "moves", "clubhouse"):
                    click('[data-tab="' + tab + '"]')
                    bad = page.evaluate(
                        """() => [...document.querySelectorAll('.scroll,main,nav,.booth')].filter(x=>x.scrollWidth>x.clientWidth+2).map(x=>[x.tagName,x.clientWidth,x.scrollWidth])"""
                    )
                    assert not bad, (tab, width, bad)
            # Two locally generated silent files. No external music, playback or artwork.
            for name in ("Teenage Dirtbag (test)", "Unrelated song"):
                f = Path(directory) / (name + ".wav")
                with wave.open(str(f), "wb") as wav:
                    wav.setparams((1, 2, 11025, 0, "NONE", "NONE"))
                    wav.writeframes(bytes(11025 * 2 * 12))
                lib.scan([f], False)
            page.reload()
            stage = page.locator("#stage")
            expect(stage).to_have_attribute("data-venue", "gym")
            assert page.evaluate("""async () => {
              const {venueFor} = await import('./venues.js');
              return [
                {title:'Teenage Dirtbag (Live)',scene:'club'},
                {title:'Livin’ on a Prayer',artist:'Bon Jovi'},
                {title:'Comptine',artist:'Yann Tiersen',energy:.46},
                {title:'United States of Whatever',artist:'Liam Lynch'},
                {title:'Ordinary song'}, {genre:'Garage Rock'},
                {title:'Piano Rock',genre:'Rock'}, null
              ].map(venueFor);
            }""") == ["club", "arena", "park", "garage", "club", "garage", "club", "club"]
            click("#settings")
            with page.expect_response(lambda r: r.url.endswith("/save")):
                page.select_option("#songScene", "garage")
            expect(stage).to_have_attribute("data-venue", "garage")
            page.reload()
            expect(stage).to_have_attribute("data-venue", "garage")
            page.locator("#tracks .track").nth(1).click()
            expect(stage).to_have_attribute("data-venue", "club")
            expect(stage).to_have_attribute("height", "162")
            page.locator("#tracks .track").first.click()
            expect(stage).to_have_attribute("data-venue", "garage")
            click("#settings")
            page.select_option("#songScene", "")
            expect(stage).to_have_attribute("data-venue", "gym")
            expect(stage).to_have_attribute("height", "252")
            page.select_option("#scene", "park")
            expect(stage).to_have_attribute("data-venue", "park")
            page.select_option("#scene", "auto")
            expect(stage).to_have_attribute("data-venue", "gym")
            assert not mistakes, mistakes
            print(
                "Passed stage changes, per-song memory, silent stage, voting, save, import, cancel, follows, remix, preferences, 12 rotation directions and four widths"
            )
            browser.close()
            host.shutdown()


if __name__ == "__main__":
    run()
