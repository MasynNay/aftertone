#!/usr/bin/env python3
"""Browser-level smoke checks for the actual generated AFTERTONE Pages site.

Third-party Deezer requests are mocked with fictional track data. This checks
our deployed UI, not provider availability or media playback permissions.
"""
import json
import os
import base64
import re
import sys
import threading
import time
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
ARTIFACTS = ROOT / "browser-smoke-artifacts"
TIMEOUT = 20000

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

@contextmanager
def serve_build():
    if not (DIST / "index.html").is_file() or not (DIST / "demo/index.html").is_file():
        raise RuntimeError("Build dist/ using npm run check before browser smoke testing")
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=str(DIST)))
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}"
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)

def demo_tracks():
    """Test metadata only; no commercial recordings or reproduced catalog."""
    return [
        {"id": 9100000 + n, "title": f"Fixture Melody {n:02d}",
         "duration": 208, "readable": True, "rank": 900 - n,
         "artist": {"id": 9200000 + n, "name": f"Fixture Artist {n:02d}"},
         "album": {"id": 9300000 + n, "title": "Test Library"},
         "preview": f"https://cdn-preview.dzcdn.net/stream/fixture-{n:02d}"}
        for n in range(1, 26)
    ]

def mock_deezer(route):
    parsed = urlsplit(route.request.url)
    callback = parse_qs(parsed.query).get("callback", [""])[0]
    if not re.fullmatch(r"__aftertoneDeezer_\d+", callback):
        route.abort()
        return
    if parsed.path.startswith("/track/"):
        requested=parsed.path.rsplit("/",1)[-1]
        payload=next((track for track in demo_tracks()
                      if str(track["id"])==requested),
                     {"error":{"code":800,"message":"Unavailable recording"}})
    elif parsed.path.startswith("/search/artist"):
        payload = {"data": [], "total": 0}
    else:
        payload = {"data": demo_tracks(), "total": 25, "next": None}
    route.fulfill(status=200, content_type="application/javascript",
                  body=f"window[{json.dumps(callback)}]({json.dumps(payload)});")

def screenshot(page, name):
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    try:
        page.screenshot(path=str(ARTIFACTS / f"{name}.png"), full_page=True, timeout=5000)
    except Exception as error:
        print(f"Screenshot unavailable: {error}", file=sys.stderr)

def require(value, message):
    if not value:
        raise AssertionError(message)

def browser_case(browser, base, width, height):
    context = browser.new_context(viewport={"width": width, "height": height}, service_workers="block")
    page = context.new_page()
    origin = urlsplit(base).netloc
    errors = []
    page.on("pageerror", lambda error: errors.append(f"Uncaught JavaScript exception: {error}"))
    page.on("response", lambda response: errors.append(f"HTTP {response.status}: {response.url}")
            if urlsplit(response.url).netloc == origin and response.status >= 400 else None)
    # Last registered matching route wins in Playwright.
    context.route("**/*", lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc == origin else route.abort())
    context.route("https://api.deezer.com/**", mock_deezer)
    label = f"{width}x{height}"
    try:
        page.goto(base + "/", wait_until="load", timeout=TIMEOUT)
        require(page.locator("#explore-experience").count() == 1, "Launch CTA missing")
        require(page.locator("dialog, iframe").count() == 0, "Unexpected popup or app iframe")
        require(page.locator('link[rel="stylesheet"]').first.evaluate("(el) => Boolean(el.sheet)"),
                "Portfolio stylesheet failed to load")
        require(page.evaluate("getComputedStyle(document.body).backgroundColor")
                not in ("rgb(255, 255, 255)", "rgba(0, 0, 0, 0)"),
                "Homepage appears to be unstyled")
        if width < 600:
            require(page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"),
                    "Mobile homepage overflow detected")
        screenshot(page, f"portfolio-{label}")
        if os.environ.get("AFTERTONE_VISUAL_REVIEW") == "1":
            preview = page.screenshot(type="jpeg", quality=63, full_page=False)
            print("AFTERTONE_VISUAL_" + str(width) + "=" + base64.b64encode(preview).decode(), flush=True)
            print("AFTERTONE_LAYOUT_" + str(width) + "=" + json.dumps(page.evaluate(
                "() => ({scrollWidth:document.documentElement.scrollWidth,viewport:innerWidth,heading:document.querySelector('h1')?.innerText})"
            )), flush=True)

        page.locator("#explore-experience").click()
        page.wait_for_url("**/demo/", timeout=TIMEOUT)
        page.locator("#main-content .discovery-paths").wait_for(state="attached", timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="attached", timeout=TIMEOUT)
        require(page.locator("#player").count() == 1, "Original audio element missing")
        require(page.locator("#main-content [data-path]").count() >= 3,
                "Discovery path controls did not render")
        # First-time listeners get inline guidance, not an additional blocking modal.
        require(page.locator(".first-listen-guide ol li").count() == 3,
                "First-session listening steps are missing")
        require(page.locator(".first-listen-guide").is_visible(),
                "First-session guidance is not visible")
        require(page.locator(".skip-to-content").count() == 1,
                "Accessible skip-to-content link missing")
        if width < 600:
            # Check actual rendered hit areas, not just matching CSS declarations.
            targets = ["#mobile-refine-toggle", "#theme-menu-toggle",
                       "#sound-toggle", "#help-button"]
            targets += ['#main-nav button[data-view="' + mode + '"]'
                        for mode in ("discover", "collection", "taste",
                                     "quiz", "duels", "challenges")]
            for selector in targets:
                rect = page.locator(selector).bounding_box()
                require(rect and rect["width"] >= 43.5 and rect["height"] >= 43.5,
                        f"Phone tap target is smaller than 44px: {selector}: {rect}")
            require(page.locator("#main-nav button[data-view]").count() == 6,
                    "All six mobile navigation destinations must remain visible")
            app_layout = page.evaluate("""() => ({
                viewport: innerWidth,
                scrollWidth: document.documentElement.scrollWidth,
                offenders: [...document.querySelectorAll('body *')].map(el => {
                    const box = el.getBoundingClientRect();
                    return {tag:el.tagName.toLowerCase(), id:el.id,
                        className:typeof el.className === 'string' ? el.className.slice(0,70) : '',
                        left:Math.floor(box.left), right:Math.ceil(box.right),
                        width:Math.ceil(box.width)};
                }).filter(item => item.right > innerWidth+2 || item.left < -2)
                  .slice(0,24)
            })""")
            if app_layout["scrollWidth"] > width + 2:
                print("AFTERTONE_MOBILE_APP_OVERFLOW=" + json.dumps(app_layout),flush=True)
            require(app_layout["scrollWidth"] <= width + 2,
                    "Music app overflows the small mobile viewport")
        # Initial onboarding must trap Tab within its dialog, allow Escape, and
        # restore focus to the previous content (rather than the browser body).
        intro=page.locator('#modal-root [role="dialog"]')
        intro.wait_for(state="visible",timeout=TIMEOUT)
        require(page.evaluate("document.querySelector('.shell').inert"),
                "Page background was not made inert while modal is open")
        require(page.locator('#modal-root [data-modal="close"]').evaluate(
                    "(el) => document.activeElement === el"),
                "Onboarding did not initially focus its close button")
        page.keyboard.press("Shift+Tab")
        require(page.locator('#modal-root [data-modal="onboarding-playlist"]').evaluate(
                    "(el) => document.activeElement === el"),
                "Shift+Tab escaped the initial dialog instead of wrapping")
        page.keyboard.press("Tab")
        require(page.locator('#modal-root [data-modal="close"]').evaluate(
                    "(el) => document.activeElement === el"),
                "Tab did not cycle back to the dialog's first control")
        page.keyboard.press("Escape")
        intro.wait_for(state="hidden",timeout=TIMEOUT)
        require(page.evaluate("!document.querySelector('.shell').inert"),
                "Background remained inert after dialog close")
        require(page.evaluate("document.activeElement?.id === 'main-content'"),
                "Closing first-run onboarding lost keyboard focus")
        # Opening help from a real button should restore that same button.
        page.locator("#help-button").click()
        page.locator('#modal-root [role="dialog"]').wait_for(state="visible",timeout=TIMEOUT)
        page.keyboard.press("Escape")
        require(page.evaluate("document.activeElement?.id === 'help-button'"),
                "Closing help did not return focus to its opener")
        # Escape should also close the keyboard-operated palette.
        page.locator("#theme-menu-toggle").click()
        require(page.locator("#theme-menu-toggle").get_attribute("aria-expanded") == "true",
                "Palette did not open")
        page.keyboard.press("Escape")
        require(page.locator("#theme-menu-toggle").get_attribute("aria-expanded") == "false",
                "Escape did not close palette")
        require(page.evaluate("document.activeElement?.id === 'theme-menu-toggle'"),
                "Palette did not restore keyboard focus")
        # A focused navigation button must activate normally on Space.
        page.locator('#main-nav button[data-view="collection"]').focus()
        page.keyboard.press("Space")
        page.locator("#main-content .page-head h1").wait_for(state="visible",timeout=TIMEOUT)
        require("collection" in page.locator("#main-content .page-head h1").inner_text().lower(),
                "Space key was stolen from the native navigation button")
        require(page.evaluate("document.activeElement?.id === 'main-content'"),
                "Single-page navigation did not move focus to new content")
        require(page.locator('#main-nav button[data-view="collection"]').get_attribute("aria-current") == "page",
                "Active navigation section not announced to assistive technology")
        require(page.locator("#main-content").get_attribute("aria-label") == "Collection section",
                "Focused main landmark should announce the collection name")
        require(page.title() == "Collection — AFTERTONE",
                "Browser title should identify the current app section")
        require(page.locator("#main-content").get_attribute("aria-live") is None,
                "Whole-screen rerenders must not use an aria-live region")
        page.locator('#main-nav button[data-view="discover"]').click()
        page.locator("#listening-card").wait_for(state="attached",timeout=TIMEOUT)
        require(page.locator('link[rel="stylesheet"]').first.evaluate("(el) => Boolean(el.sheet)"),
                "App stylesheet failed to load")
        require(page.locator("#audio-status").get_attribute("role") == "status",
                "Preview playback state should be a screen-reader status")
        require(page.locator("#audio-status").get_attribute("aria-live") == "polite",
                "Preview state must announce changes without interrupting the listener")
        # A timeupdate fires several times per second. It must not rewrite and
        # re-announce identical statuses during every playback tick.
        status_stable = page.evaluate("""async () => {
            const player=document.querySelector('#player');
            const status=document.querySelector('#audio-status');
            player.dispatchEvent(new Event('timeupdate')); // establish baseline
            const before=status.textContent;
            let writes=0;
            const observer=new MutationObserver(records => { writes += records.length; });
            observer.observe(status,{childList:true,characterData:true,subtree:true});
            player.dispatchEvent(new Event('timeupdate'));
            player.dispatchEvent(new Event('timeupdate'));
            await Promise.resolve();
            observer.disconnect();
            return {before,after:status.textContent,writes};
        }""")
        require(status_stable["before"] == status_stable["after"] and status_stable["writes"] == 0,
                f"Preview status changed on an ordinary timeupdate: {status_stable}")
        screenshot(page, f"discover-{label}")
        if width > 600:
            # First-run onboarding is a real modal. Dismiss it like a visitor
            # before exercising playback; never force-click through overlays.
            first_run = page.locator('#modal-root button[data-modal="close"]')
            if first_run.count():
                first_run.first.click(timeout=TIMEOUT)
                page.locator('#modal-root [role="dialog"]').wait_for(state="hidden", timeout=TIMEOUT)
            # No external CDN is contacted: a blocked fixture preview must
            # expose Retry and Skip instead of trapping the listener.
            page.locator("#stage-play").click()
            page.locator("#preview-recovery").wait_for(state="visible", timeout=TIMEOUT)
            require("Deezer preview is unavailable" in page.locator("#preview-recovery p").inner_text(),
                    "Blocked Deezer audio should explain the affected provider")
            before = page.locator(".journey-metrics div:first-child strong").inner_text()
            page.locator('[data-action="skip-unavailable"]').click()
            page.locator("#listening-card").wait_for(state="attached", timeout=TIMEOUT)
            after = page.locator(".journey-metrics div:first-child strong").inner_text()
            require(before == after, "Skipping unavailable audio changed listening history")
            close = page.locator('#modal-root button[data-modal="close"]')
            if close.count():
                close.first.click(timeout=TIMEOUT)
            page.locator('#main-nav button[data-view="collection"]').click()
            heading = page.locator("#main-content .page-head h1")
            heading.wait_for(state="visible", timeout=TIMEOUT)
            require("collection" in heading.inner_text().lower(), "Collection failed to render")
            # Add an imported-playlist seed and manual lyric timing preference.
            # These previously lived outside the exported session state.
            page.evaluate("""() => {
                localStorage.setItem('aftertone:optional-playlist:v1',
                    JSON.stringify({tracks:[{artist:'Fixture Artist 01', title:'Fixture Melody 01'}]}));
                localStorage.setItem('aftertone:lyric-offsets:v1',
                    JSON.stringify({'deezer:9100001':45}));
            }""")
            # A backup must be downloadable even when no tracks are saved.
            page.locator('[data-action="backup-progress"]').wait_for(state="visible", timeout=TIMEOUT)
            with page.expect_download(timeout=TIMEOUT) as download_event:
                page.locator('[data-action="backup-progress"]').click()
            backup = download_event.value
            require(backup.suggested_filename.startswith("aftertone-progress-"), "Backup filename missing")
            payload = json.loads(Path(backup.path()).read_text(encoding="utf-8"))
            require(payload.get("format") == "aftertone-progress", "Backup file schema missing")
            require("tournaments" in payload and "session" in payload, "Backup omitted saved state")
            require(payload.get("version") == 2, "Expected current backup format version 2")
            require(payload.get("playlist", {}).get("tracks", [{}])[0].get("title")
                    == "Fixture Melody 01", "Backup omitted imported playlist")
            require(payload.get("lyricOffsets", {}).get("deezer:9100001") == 45,
                    "Backup omitted lyric timing adjustment")
            require(page.locator('[data-action="restore-progress"]').count() == 1,
                    "Restore backup control missing")
            # End-to-end restore: corrupt the existing session *after* exporting,
            # then import the good backup through the actual file input.
            page.evaluate("""() => {
                localStorage.setItem('aftertone:session:v1', 'broken-test-session');
                localStorage.setItem('aftertone:optional-playlist:v1', 'broken-test-playlist');
                localStorage.setItem('aftertone:lyric-offsets:v1', 'broken-test-offsets');
            }""")
            page.once("dialog", lambda dialog: dialog.accept())
            page.locator("#progress-backup-file").set_input_files({
                "name": backup.suggested_filename,
                "mimeType": "application/json",
                "buffer": Path(backup.path()).read_bytes(),
            })
            page.wait_for_function(
                "() => localStorage.getItem('aftertone:session:v1') !== 'broken-test-session'",
                timeout=TIMEOUT,
            )
            restored = json.loads(page.evaluate("localStorage.getItem('aftertone:session:v1')"))
            require(restored.get("version") == 1, "Restored state is not valid")
            require(restored.get("favorites") == payload["session"]["favorites"],
                    "Restore did not recover saved favorites")
            stored_playlist = json.loads(page.evaluate(
                "localStorage.getItem('aftertone:optional-playlist:v1')"))
            stored_offsets = json.loads(page.evaluate(
                "localStorage.getItem('aftertone:lyric-offsets:v1')"))
            require(stored_playlist == payload["playlist"], "Restore lost imported playlist")
            require(stored_offsets == payload["lyricOffsets"], "Restore lost lyric timing offsets")
            page.locator("#main-content .discovery-paths").wait_for(state="attached",timeout=TIMEOUT)
            page.locator('#main-nav button[data-view="duels"]').click()
            page.locator("#main-content .duels-page .duel-arena-picker").wait_for(
                state="attached", timeout=TIMEOUT)
            screenshot(page, f"duels-{label}")
            # Six cards must reflect the *chosen* size and song pool.
            require(page.locator("[data-duel-status]").count() == 6,
                    "Missing one or more tournament arena readiness labels")
            page.locator("#duel-size").select_option("16")
            page.locator("#duel-pool").select_option("favorites")
            require(page.locator('[data-duel-action="create"]').is_disabled(),
                    "Insufficient favorites must not create a bracket")
            require("0/16 eligible" in page.locator('[data-duel-theme="open"] [data-duel-status]').inner_text(),
                    "Arena badge must count favorites for selected bracket size")
            require(page.locator('[data-duel-action="discover-more"]').is_visible(),
                    "Sparse song pools need an actionable recovery path")
            page.locator("#duel-pool").select_option("all")
            page.locator("#duel-size").select_option("4")
            page.locator('[data-duel-theme="open"]').click()
            page.locator('[data-duel-action="create"]').wait_for(state="visible",timeout=TIMEOUT)
            require(page.locator('[data-duel-action="create"]').is_enabled(),
                    "Fixture catalog should support a four-song Open Stage bracket")
            page.locator('[data-duel-action="create"]').click()
            page.locator('#duel-active-event [data-duel-vote]').first.wait_for(
                state="visible",timeout=TIMEOUT)
            # Preserve genuine browser evidence of a live, in-progress bracket,
            # not just the tournament picker or a hand-composed marketing mockup.
            screenshot(page, f"music-duels-bracket-{label}")
            selected = page.evaluate("localStorage.getItem('aftertone:duels:selection:v1')")
            require(selected and selected.startswith("duel_"),"Opened bracket was not saved")
            page.locator('#duel-active-event [data-duel-vote]').first.click()
            require("1 of 4" in page.locator("#duel-active-event").inner_text(),
                    "First match vote was not recorded")
            page.reload(wait_until="load",timeout=TIMEOUT)
            close_modal = page.locator('#modal-root button[data-modal="close"]')
            if close_modal.count():
                close_modal.first.click(timeout=TIMEOUT)
            page.locator('#main-nav button[data-view="duels"]').click()
            page.locator("#duel-active-event").wait_for(state="visible",timeout=TIMEOUT)
            require("1 of 4" in page.locator("#duel-active-event").inner_text(),
                    "Partly completed bracket was not resumed after reload")
            require(page.evaluate("localStorage.getItem('aftertone:duels:selection:v1')") == selected,
                    "Selected tournament changed after reload")
            # Finish the semifinals, bronze match, and grand final in the real UI.
            for number in range(3):
                page.locator('#duel-active-event [data-duel-vote]').first.click()
            page.locator("#duel-active-event .duel-podium").wait_for(
                state="visible",timeout=TIMEOUT)
            require(page.locator("#duel-active-event .duel-podium-tile").count() == 3,
                    "Finished cup must display gold, silver and bronze")
            require("4 of 4" in page.locator("#duel-active-event").inner_text(),
                    "Match count did not reflect the completed tournament")
            require(page.locator(".duel-hall-leader").count() >= 1,
                    "Completed cup did not enter Hall of Fame")
            # Capture the verified podium BEFORE requesting the CSV: Export
            # intentionally shows a toast, which is not part of the podium UI.
            page.evaluate("""async () => {
                document.activeElement?.blur?.();
                await document.fonts.ready;
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
                // The app intentionally uses smooth scrolling. Disable it only
                // for the evidence capture so screenshots are deterministic.
                document.documentElement.style.setProperty('scroll-behavior','auto','important');
                document.documentElement.scrollTop = 0;
                document.body.scrollTop = 0;
                window.scrollTo({top:0,behavior:"instant"});
            }""")
            page.wait_for_function("() => Math.abs(window.scrollY) <= 2",timeout=TIMEOUT)
            # Winning the final also shows a toast. Wait for its CSS fade to
            # finish, rather than merely waiting for the 'show' class to clear.
            page.wait_for_function("""() => {
                const toast=document.querySelector('#toast');
                return !toast || (!toast.classList.contains('show') &&
                    Number.parseFloat(getComputedStyle(toast).opacity) <= 0.01);
            }""",timeout=TIMEOUT)
            screenshot(page,f"music-duels-complete-{label}")
            with page.expect_download(timeout=TIMEOUT) as hall_download:
                page.locator('[data-duel-action="export-hall"]').click()
            hall = Path(hall_download.value.path()).read_text(encoding="utf-8")
            require("Track Name" in hall and "Fixture Melody" in hall,
                    "Hall of Fame export must contain podium metadata")
            # Close stays closed on reload, and History can reopen the podium.
            page.locator('[data-duel-action="dismiss"]').click()
            page.reload(wait_until="load",timeout=TIMEOUT)
            close_modal = page.locator('#modal-root button[data-modal="close"]')
            if close_modal.count():
                close_modal.first.click(timeout=TIMEOUT)
            page.locator('#main-nav button[data-view="duels"]').click()
            require(page.locator("#duel-active-event").count() == 0,
                    "Explicit Close Bracket was not respected after reload")
            page.locator('[data-duel-action="open"]').first.click()
            page.locator("#duel-active-event .duel-podium").wait_for(
                state="visible",timeout=TIMEOUT)

        require(not errors, "Browser errors:\n" + "\n".join(errors))
        print(f"PASS {label}: homepage, styling, real app boot, discovery, navigation")
    except Exception:
        screenshot(page, f"FAILED-{label}")
        if errors:
            print("\n".join(errors), file=sys.stderr)
        raise
    finally:
        context.close()

def check_product_deep_links(browser, base):
    """Marketing stations must open the requested real listening mode, not just a generic app."""
    context = browser.new_context(viewport={"width": 1024, "height": 800}, service_workers="block")
    origin = urlsplit(base).netloc
    context.route("**/*", lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc == origin else route.abort())
    context.route("https://api.deezer.com/**", mock_deezer)
    try:
        for mode in ("familiar", "balanced", "explore"):
            page = context.new_page()
            page.goto(base + "/demo/?path=" + mode, wait_until="load", timeout=TIMEOUT)
            option = page.locator('.path-option[data-path="' + mode + '"]')
            option.wait_for(state="attached", timeout=TIMEOUT)
            require(option.get_attribute("aria-pressed") == "true",
                    "Station preset failed to select " + mode)
            page.close()
        page = context.new_page()
        page.goto(base + "/demo/?view=duels", wait_until="load", timeout=TIMEOUT)
        page.locator("#main-content .duels-page").wait_for(state="attached", timeout=TIMEOUT)
        require(page.locator('#modal-root [role="dialog"]').count() == 0,
                "Direct Music Duels entry should not be blocked by discovery onboarding")
        page.close()
    finally:
        context.close()
    print("PASS product station deep links and Music Duels direct entry")


def firefox_case(browser, base, width, height):
    """Real Firefox navigation/keyboard/layout checks; never contacts live providers."""
    context = browser.new_context(viewport={"width": width, "height": height},
                                  service_workers="block")
    origin = urlsplit(base).netloc
    context.route("**/*", lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc == origin else route.abort())
    context.route("https://api.deezer.com/**", mock_deezer)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(f"JavaScript exception: {error}"))
    page.on("response", lambda response: errors.append(f"HTTP {response.status}: {response.url}")
            if urlsplit(response.url).netloc == origin and response.status >= 400 else None)
    label = f"firefox-{width}x{height}"
    try:
        page.goto(base + "/", wait_until="load", timeout=TIMEOUT)
        require(page.locator("#explore-experience").is_visible(),
                "Firefox marketing page has no visible launch control")
        require(page.locator('link[rel="stylesheet"]').first.evaluate(
            "(el) => Boolean(el.sheet)"), "Firefox marketing stylesheet failed")
        page.locator("#explore-experience").click()
        page.wait_for_url("**/demo/", timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible", timeout=TIMEOUT)
        require(page.locator('.skip-to-content').get_attribute('href') == '#main-content',
                "Firefox skip link is missing")
        require(page.locator("#main-content").get_attribute("aria-live") is None,
                "The whole listening room should not be a live region")
        require(page.locator("#audio-status").get_attribute("role") == "status",
                "Firefox preview status is not accessible")

        # Dialog focus and Escape restoration need to work in real Firefox.
        dialog = page.locator('#modal-root [role="dialog"]')
        dialog.wait_for(state="visible", timeout=TIMEOUT)
        page.keyboard.press("Shift+Tab")
        require(page.locator('#modal-root [data-modal="onboarding-playlist"]').evaluate(
            "(el) => document.activeElement === el"),
            "Firefox Shift+Tab escaped the onboarding dialog")
        page.keyboard.press("Tab")
        require(page.locator('#modal-root [data-modal="close"]').evaluate(
            "(el) => document.activeElement === el"),
            "Firefox Tab failed to wrap to the dialog's first button")
        page.keyboard.press("Escape")
        dialog.wait_for(state="hidden", timeout=TIMEOUT)
        require(page.evaluate("document.activeElement?.id === 'main-content'"),
                "Firefox closing the dialog did not restore focus")

        # Native Space activation and the app's current-page landmarks.
        collection = page.locator('#main-nav button[data-view="collection"]')
        collection.focus()
        page.keyboard.press("Space")
        require(page.locator("#main-content").get_attribute("aria-label")
                == "Collection section", "Firefox native Space navigation failed")
        require(page.evaluate("document.activeElement?.id === 'main-content'"),
                "Firefox navigation did not move focus to the main landmark")

        for mode, name in (("discover", "Discover"), ("taste", "Taste Map"),
                           ("quiz", "Tune Lab"), ("duels", "Music Duels"),
                           ("challenges", "Challenges"), ("collection", "Collection")):
            nav = page.locator(f'#main-nav button[data-view="{mode}"]')
            nav.click()
            require(nav.get_attribute("aria-current") == "page",
                    f"Firefox navigation did not select {mode}")
            require(page.locator("#main-content").get_attribute("aria-label")
                    == f"{name} section", f"Firefox landmark label missing for {mode}")
            require(page.title() == f"{name} — AFTERTONE",
                    f"Firefox browser title did not update for {mode}")
            require(page.locator("#main-content").inner_text().strip(),
                    f"Firefox rendered an empty {mode} view")

        page.locator("#help-button").click()
        page.locator('#modal-root [role="dialog"]').wait_for(state="visible",timeout=TIMEOUT)
        page.keyboard.press("Escape")
        require(page.evaluate("document.activeElement?.id === 'help-button'"),
                "Firefox closing Help lost opener focus")
        if width <= 390:
            width_info = page.evaluate("""() => ({
                viewport:innerWidth,
                page:document.documentElement.scrollWidth,
                navigation:[...document.querySelectorAll('#main-nav button[data-view]')]
                    .map(el=>({width:el.getBoundingClientRect().width,
                               height:el.getBoundingClientRect().height}))
            })""")
            require(width_info["page"] <= width_info["viewport"] + 2,
                    f"Firefox phone layout overflows: {width_info}")
            require(len(width_info["navigation"]) == 6,
                    "Firefox phone layout hides a navigation destination")
            require(all(box["height"] >= 43.5 and box["width"] >= 43.5
                        for box in width_info["navigation"]),
                    "Firefox phone navigation has a touch target below 44px")

        require(not errors, "Firefox browser errors:\\n" + "\\n".join(errors))
        print(f"PASS {label}: marketing, app, dialogs, keyboard, six views, mobile fit")
    except Exception:
        screenshot(page, f"FAILED-{label}")
        if errors:
            print("\\n".join(errors), file=sys.stderr)
        raise
    finally:
        context.close()



def check_catalog_outage_recovery(browser, base):
    """Simulate a Deezer error envelope, then retry in-place after recovery."""
    context = browser.new_context(viewport={"width": 1024, "height": 800},
                                  service_workers="block")
    origin = urlsplit(base).netloc
    state = {"online": False, "failed": 0}
    errors = []
    context.route("**/*", lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc == origin else route.abort())

    def flaky_deezer(route):
        if state["online"]:
            return mock_deezer(route)
        parsed = urlsplit(route.request.url)
        callback = parse_qs(parsed.query).get("callback", [""])[0]
        if not re.fullmatch(r"__aftertoneDeezer_\d+", callback):
            route.abort()
            return
        state["failed"] += 1
        body = {"error": {"code": 429, "message": "Temporary provider outage (fictional fixture)"}}
        route.fulfill(status=200, content_type="application/javascript",
                      body=f"window[{json.dumps(callback)}]({json.dumps(body)});")

    context.route("https://api.deezer.com/**", flaky_deezer)
    page = context.new_page()
    page.on("pageerror", lambda error: errors.append(str(error)))
    try:
        page.goto(base + "/demo/", wait_until="load", timeout=TIMEOUT)
        close = page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        empty = page.locator("#main-content .discovery-empty-state")
        empty.wait_for(state="visible", timeout=TIMEOUT)
        require("Music Is Temporarily Unavailable" in empty.inner_text(),
                "A failed Deezer request must show a recoverable error, not a blank app")
        require("Requests are temporarily limited" in empty.inner_text() and
                "Wait a moment, then retry" in empty.inner_text(),
                "Quota failures must explain backoff and recovery, not a generic error")
        # Both the retry banner and the empty-state help can use load-more;
        # exercise the specifically labelled outage recovery action.
        retry = page.get_by_role("button", name="Retry Discovery", exact=True)
        require(retry.is_visible() and retry.is_enabled(),
                "Deezer outage should provide an enabled in-app retry control")
        require(state["failed"] >= 1, "The test must actually exercise a provider rejection")
        require(page.locator("#listening-card").count() == 0,
                "An unavailable provider must not invent a playable song")
        # Compare persisted progress fields, including saved metadata
        # and preferences, not just the two arrays used for voting.
        saved_before = page.evaluate("""() => {
            const state = JSON.parse(localStorage.getItem('aftertone:session:v1') || '{}');
            return {favorites: state.favorites || [], history: state.history || [],
                    savedTracks: state.savedTracks || [], volume: state.volume,
                    discoveryMix: state.discoveryMix, source: state.source};
        }""")
        page.evaluate("window.__aftertoneRecoveryProbe = 'same-document'")
        # Retry once while the provider is still unavailable. Keyboard focus
        # must come back to the new enabled Retry button after the card rerenders.
        failed_before_retry = state["failed"]
        retry.focus()
        page.keyboard.press("Enter")
        # A focus assertion alone can pass against the old button before
        # the asynchronous request completes. Observe a fresh rejection first.
        deadline = time.monotonic() + TIMEOUT / 1000
        while state["failed"] <= failed_before_retry and time.monotonic() < deadline:
            page.wait_for_timeout(50)
        require(state["failed"] > failed_before_retry,
                "Retry did not reach the unavailable provider")
        page.wait_for_function("""() => (
            document.querySelector('#main-content .discovery-empty-state') &&
            document.activeElement?.dataset?.action === 'load-more' &&
            !document.activeElement.disabled
        )""",timeout=TIMEOUT)
        require(page.locator("#listening-card").count()==0,
                "An unsuccessful retry must not manufacture a playable track")
        state["online"] = True
        page.keyboard.press("Enter")
        page.locator("#listening-card").wait_for(state="visible", timeout=TIMEOUT)
        page.wait_for_function("() => document.activeElement?.id === 'stage-play'",
                               timeout=TIMEOUT)
        require("Fixture Melody" in page.locator("#listening-card").inner_text(),
                "Retry should restore fixture discovery after provider recovery")
        require(page.evaluate("window.__aftertoneRecoveryProbe") == "same-document",
                "Recovering from Deezer outage unexpectedly reloaded the whole app")
        saved_after = page.evaluate("""() => {
            const state = JSON.parse(localStorage.getItem('aftertone:session:v1') || '{}');
            return {favorites: state.favorites || [], history: state.history || [],
                    savedTracks: state.savedTracks || [], volume: state.volume,
                    discoveryMix: state.discoveryMix, source: state.source};
        }""")
        require(saved_after == saved_before,
                "Provider outage/retry must preserve votes, saved metadata and discovery preferences")
        # Recovery must not silently start continuous playback. The user
        # explicitly retried catalog discovery, not the audio player.
        require(page.locator("#stage-play").get_attribute("aria-label")=="Play preview",
                "Catalog retry unexpectedly started playback")
        require(page.locator("#stop-session").is_hidden(),
                "Catalog retry unexpectedly started a continuous listening session")
        require(page.locator("#player").evaluate("(audio) => audio.paused"),
                "Catalog retry left the audio element playing")
        require(not errors, "Browser exceptions during outage/retry: " + "; ".join(errors))
        print(f"PASS {browser.browser_type.name} Deezer outage -> Retry Discovery -> recovered, no reload or votes")
    except Exception:
        screenshot(page, f"FAILED-provider-recovery-{browser.browser_type.name}")
        raise
    finally:
        context.close()



def check_backup_restore_cross_browser(browser, base):
    """Real export / rejected import / restore / refresh in both browser engines."""
    context = browser.new_context(
        viewport={"width": 1024, "height": 800}, accept_downloads=True,
        service_workers="block")
    origin = urlsplit(base).netloc
    context.route("**/*", lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc == origin else route.abort())
    context.route("https://api.deezer.com/**", mock_deezer)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    label = f"backup-restore-{browser.browser_type.name}"
    try:
        page.goto(base + "/demo/", wait_until="load", timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible", timeout=TIMEOUT)
        close = page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        page.locator('[data-action="backup-progress"]').wait_for(
            state="visible", timeout=TIMEOUT)

        # Seed nonempty, realistic saved progress: unlike the original Chromium
        # smoke, these checks prove a favorite and listening decision survive.
        page.evaluate("""() => {
            const key='aftertone:session:v1';
            const session=JSON.parse(localStorage.getItem(key));
            const id='deezer:9100001';
            session.favorites=[id];
            session.savedTracks=[{
                id,source:'deezer',title:'Fixture Melody 01',
                artist:'Fixture Artist 01',genre:'unknown',mood:'Fresh'
            }];
            session.history=[{
                id,action:'like',artist:'Fixture Artist 01',
                genre:'unknown',context:'discovery',route:'balanced',
                recognized:true,correct:null,mood:'Fresh',at:1730000000000
            }];
            session.volume=62;
            localStorage.setItem(key,JSON.stringify(session));
            localStorage.setItem('aftertone:tune-lab:v1',
                JSON.stringify({answered:2,correct:1}));
            localStorage.setItem('aftertone:favorite-artists:v1',
                JSON.stringify(['Fixture Artist 01']));
            localStorage.setItem('aftertone:optional-playlist:v1',
                JSON.stringify({tracks:[{artist:'Fixture Artist 01',title:'Fixture Melody 01'}]}));
            localStorage.setItem('aftertone:lyric-offsets:v1',
                JSON.stringify({'deezer:9100001':37}));
        }""")
        with page.expect_download(timeout=TIMEOUT) as exported:
            page.locator('[data-action="backup-progress"]').click()
        download=exported.value
        require(download.suggested_filename.startswith("aftertone-progress-"),
                "Backup download filename is missing")
        backup=json.loads(Path(download.path()).read_text(encoding="utf-8"))
        require(backup["format"]=="aftertone-progress" and backup["version"]==2,
                "Backup has wrong format or version")
        require(backup["session"]["favorites"]==["deezer:9100001"] and
                len(backup["session"]["history"])==1 and
                backup["session"]["volume"]==62,
                "Saved song, decision or volume missing from real browser export")
        require(backup["quiz"]["correct"]==1 and
                backup["artists"]==["Fixture Artist 01"],
                "Tune Lab or favorite artists missing from backup")
        require(backup["playlist"]["tracks"][0]["title"]=="Fixture Melody 01" and
                backup["lyricOffsets"]["deezer:9100001"]==37,
                "Imported playlist or lyric timing missing from backup")
        keys=[
            'aftertone:session:v1','aftertone:duels:v1',
            'aftertone:tune-lab:v1','aftertone:favorite-artists:v1',
            'aftertone:optional-playlist:v1','aftertone:lyric-offsets:v1',
        ]
        before=page.evaluate("(keys) => keys.map(k => localStorage.getItem(k))", keys)
        # A separate read-only file picker must not confirm, reload, or write.
        check_dialogs=[]
        def record_check_dialog(dialog):
            check_dialogs.append(dialog.message)
            dialog.dismiss()
        page.on("dialog",record_check_dialog)
        try:
            review=json.loads(json.dumps(backup))
            review["session"]["savedTracks"][0]["title"]="Different Fixture Title"
            review["artists"]=[]
            check_button=page.locator('[data-action="check-progress"]')
            check_button.focus()
            page.locator("#progress-check-file").set_input_files({
                "name":"check-only.json","mimeType":"application/json",
                "buffer":json.dumps(review).encode("utf-8"),
            })
            page.wait_for_function("""() => document.querySelector('#progress-backup-status')?.textContent?.includes(
                'nothing was restored or uploaded')""",timeout=TIMEOUT)
            report=page.locator("#progress-backup-status").inner_text()
            require("Valid AFTERTONE backup" in report and
                    "Saved songs: 1 → 1 (0)" in report and
                    "Retained favorites changing title or artist: 1" in report and
                    "Favorite artists: 1 → 0 (-1)" in report,
                    "Read-only review failed to disclose replacement and count warnings")
            require(page.evaluate("(keys) => keys.map(k => localStorage.getItem(k))",keys)==before,
                    "Check Backup unexpectedly wrote local storage")
            require(page.evaluate("document.activeElement?.dataset?.action==='check-progress'"),
                    "Check Backup did not return keyboard focus")
            page.locator("#progress-check-file").set_input_files({
                "name":"check-only.json","mimeType":"application/json",
                "buffer":b"{",
            })
            page.wait_for_function("""() => document.querySelector('#progress-backup-status')?.textContent?.includes(
                'not valid JSON')""",timeout=TIMEOUT)
            require(page.evaluate("(keys) => keys.map(k => localStorage.getItem(k))",keys)==before,
                    "Invalid read-only backup review changed progress")
            require(not check_dialogs,"Read-only backup review opened a restore dialog")
        finally:
            page.remove_listener("dialog",record_check_dialog)
        # A pending read must not open a destructive restore dialog after
        # navigating away and returning. Resolve it explicitly, not by sleep.
        stale_dialogs=[]
        def record_stale_dialog(dialog):
            stale_dialogs.append(dialog.message)
            dialog.dismiss()
        page.on("dialog",record_stale_dialog)
        try:
            page.evaluate("""() => {
                window.__backupOriginalText=File.prototype.text;
                File.prototype.text=function(){
                    const file=this;
                    return new Promise(resolve=>{
                        window.__releaseBackupRead=()=>resolve(window.__backupOriginalText.call(file));
                    });
                };
            }""")
            for picker in ["#progress-backup-file","#progress-check-file"]:
                page.locator(picker).set_input_files({
                    "name":"pending-backup.json","mimeType":"application/json",
                    "buffer":json.dumps(backup).encode("utf-8"),
                })
                page.wait_for_function("typeof window.__releaseBackupRead==='function'",timeout=TIMEOUT)
                page.locator('#main-nav [data-view="taste"]').click()
                page.locator('#main-nav [data-view="collection"]').click()
                require(page.locator('[data-action="restore-progress"]').is_disabled(),
                        "Backup operation unlocked while a stale file read was still pending")
                page.evaluate("""() => {
                    const release=window.__releaseBackupRead;
                    delete window.__releaseBackupRead;
                    release();
                }""")
                page.wait_for_function("""() => !document.querySelector(
                    '[data-action="restore-progress"]')?.disabled""",timeout=TIMEOUT)
                require(not page.locator('#progress-backup-status').is_visible(),
                        "Stale backup feedback appeared after leaving Collection")
                require(page.evaluate("(keys) => keys.map(k => localStorage.getItem(k))",keys)==before,
                        "Stale backup operation changed storage")
            require(not stale_dialogs,"Stale restore opened a confirmation after navigation")
        finally:
            page.evaluate("""() => {
                File.prototype.text=window.__backupOriginalText;
                delete window.__backupOriginalText;
                delete window.__releaseBackupRead;
            }""")
            page.remove_listener("dialog",record_stale_dialog)
        malformed=dict(backup)
        malformed["version"]=999
        page.locator("#progress-backup-file").set_input_files({
            "name":"invalid-aftertone-progress.json",
            "mimeType":"application/json",
            "buffer":json.dumps(malformed).encode("utf-8"),
        })
        page.wait_for_function("""() => document.querySelector('#progress-backup-status')?.textContent?.includes(
            'not a supported AFTERTONE progress backup')""",
            timeout=TIMEOUT)
        require(page.locator("#progress-backup-status").is_visible(),
                "Invalid restore feedback was not persistently visible")
        require(page.evaluate("document.activeElement?.dataset?.action === 'restore-progress'"),
                "Invalid restore left keyboard focus on a hidden file input")
        after_invalid=page.evaluate(
            "(keys) => keys.map(k => localStorage.getItem(k))", keys)
        require(after_invalid==before,
                "Invalid backup changed saved data before user confirmation")
        # Exercise the real visible picker action and its native chooser, not
        # only direct test injection into the hidden file input.
        with page.expect_file_chooser(timeout=TIMEOUT) as chosen:
            page.locator('[data-action="restore-progress"]').click()
        chosen.value.set_files({
            "name":"invalid-native-picker.json","mimeType":"application/json",
            "buffer":b"{",
        })
        page.wait_for_function("""() => document.querySelector('#progress-backup-status')?.textContent?.includes(
            'not valid JSON') && document.activeElement?.dataset?.action==='restore-progress'""",
            timeout=TIMEOUT)
        require(page.evaluate("(keys) => keys.map(k => localStorage.getItem(k))",keys)==before,
                "Native invalid picker changed saved progress")
        # While a check is pending, deliberate focus on a different control
        # must survive completion; stale landmark focus is not the same case.
        page.evaluate("""() => {
            window.__backupOriginalText=File.prototype.text;
            File.prototype.text=function(){
                const file=this;
                return new Promise(resolve=>{
                    window.__releaseBackupRead=()=>resolve(window.__backupOriginalText.call(file));
                });
            };
        }""")
        try:
            with page.expect_file_chooser(timeout=TIMEOUT) as chosen:
                page.locator('[data-action="check-progress"]').click()
            chosen.value.set_files({
                "name":"focus-check.json","mimeType":"application/json",
                "buffer":json.dumps(backup).encode("utf-8"),
            })
            page.wait_for_function("typeof window.__releaseBackupRead==='function'",timeout=TIMEOUT)
            page.locator('#main-nav [data-view="taste"]').focus()
            page.evaluate("window.__releaseBackupRead()")
            page.wait_for_function("""() => document.querySelector('#progress-backup-status')?.textContent?.includes(
                'nothing was restored or uploaded') && !document.querySelector('[data-action="check-progress"]').disabled""",
                timeout=TIMEOUT)
            require(page.evaluate("document.activeElement?.dataset?.view==='taste'"),
                    "Completed backup check stole deliberate navigation-control focus")
            require(page.evaluate("(keys) => keys.map(k => localStorage.getItem(k))",keys)==before,
                    "Read-only check modified storage")
        finally:
            page.evaluate("""() => {
                File.prototype.text=window.__backupOriginalText;
                delete window.__backupOriginalText;
                delete window.__releaseBackupRead;
            }""")
        # Subsequent restore tests model a user initiating the visible action.
        page.locator('[data-action="restore-progress"]').focus()
        # Same totals, different identities: a count-only preview would hide
        # the existing song and playlist entry being replaced.
        swapped=json.loads(json.dumps(backup))
        swapped["session"]["favorites"]=["deezer:9100002"]
        swapped["session"]["savedTracks"][0]["id"]="deezer:9100002"
        swapped["session"]["history"][0]["action"]="pass"
        swapped["playlist"]["tracks"][0]["title"]="Different Fixture Melody"
        identity_dialog=[]
        page.once("dialog", lambda dialog: (
            identity_dialog.append(dialog.message), dialog.dismiss()))
        page.locator("#progress-backup-file").set_input_files({
            "name":"same-count-different-songs.json",
            "mimeType":"application/json",
            "buffer":json.dumps(swapped).encode("utf-8"),
        })
        page.wait_for_function("""() => document.querySelector('#progress-backup-status')?.textContent?.includes(
            'Restore canceled. Your existing progress was not changed.')""",timeout=TIMEOUT)
        require(identity_dialog and 'Saved songs: 1 → 1 (0)' in identity_dialog[0] and
                'Saved songs absent from backup: 1' in identity_dialog[0] and
                'Listening choices changing Keep/Pass: 1' in identity_dialog[0] and
                'Imported playlist songs absent from backup: 1' in identity_dialog[0],
                "Same-size backup did not disclose identity-level changes")
        require(page.evaluate("(keys) => keys.map(k => localStorage.getItem(k))",keys)==before,
                "Canceling same-size replacement changed saved progress")
        # Replace the storage with valid but empty data. Then restore through
        # the actual HTML file input and its destructive confirmation dialog.
        page.evaluate("""() => {
            const key='aftertone:session:v1';
            const session=JSON.parse(localStorage.getItem(key));
            session.favorites=[];
            session.savedTracks=[];
            session.history=[];
            localStorage.setItem(key,JSON.stringify(session));
            localStorage.removeItem('aftertone:optional-playlist:v1');
            localStorage.setItem('aftertone:lyric-offsets:v1','{}');
            localStorage.setItem('aftertone:tune-lab:v1',
                JSON.stringify({answered:0,correct:0}));
            localStorage.setItem('aftertone:favorite-artists:v1','[]');
        }""")
        # Canceling a valid restore must leave all current data unchanged
        # and return focus to the visible Restore Backup action.
        before_cancel=page.evaluate(
            "(keys) => keys.map(k => localStorage.getItem(k))", keys)
        dialog_messages=[]
        page.once("dialog", lambda dialog: (
            dialog_messages.append(dialog.message), dialog.dismiss()))
        page.locator("#progress-backup-file").set_input_files({
            "name":download.suggested_filename,
            "mimeType":"application/json",
            "buffer":json.dumps(backup).encode("utf-8"),
        })
        page.wait_for_function("""() => document.querySelector('#progress-backup-status')?.textContent?.includes(
            'Restore canceled. Your existing progress was not changed.')""",
            timeout=TIMEOUT)
        require(dialog_messages and 'Saved songs: 0 → 1 (+1)' in dialog_messages[0],
                'Restore dialog omitted current-to-backup saved song comparison')
        require('Listening choices: 0 → 1 (+1)' in dialog_messages[0],
                'Restore dialog omitted listening-history comparison')
        require('not a merge' in dialog_messages[0],
                'Restore dialog did not explain replacement semantics')
        require(page.evaluate(
            "document.activeElement?.dataset?.action === 'restore-progress'"),
            "Canceled restore did not return focus to the restore button")
        require(page.evaluate(
            "(keys) => keys.map(k => localStorage.getItem(k))", keys)==before_cancel,
            "Canceling restore unexpectedly modified saved progress")
        # Simulate a browser storage quota failure after the session key has
        # already been written. All six actual localStorage keys must roll back.
        page.evaluate("""() => {
          const original=Storage.prototype.setItem;
          window.__originalBackupSet=original;
          let failed=false;
          Storage.prototype.setItem=function(key,value) {
            if(this===localStorage&&key==='aftertone:tune-lab:v1'&&!failed){
              failed=true;throw new DOMException('Fixture quota failure','QuotaExceededError');
            }
            return original.call(this,key,value);
          };
        }""")
        page.once("dialog",lambda dialog:dialog.accept())
        page.locator("#progress-backup-file").set_input_files({
            "name":download.suggested_filename,
            "mimeType":"application/json",
            "buffer":json.dumps(backup).encode("utf-8"),
        })
        page.wait_for_function("""() => document.querySelector('#progress-backup-status')?.textContent?.includes(
            'Your previous data was restored.')""",timeout=TIMEOUT)
        require(page.evaluate("(keys) => keys.map(k => localStorage.getItem(k))",keys)==before_cancel,
                "Rejected backup left partially replaced browser progress")
        require(page.evaluate("document.activeElement?.dataset?.action==='restore-progress'"),
                "Failed restore lost keyboard focus")
        page.evaluate("""() => {Storage.prototype.setItem=window.__originalBackupSet;
          delete window.__originalBackupSet;}""")
        # Repeat the same file after failure; the file input must be reset.
        page.once("dialog", lambda dialog: dialog.accept())
        page.locator("#progress-backup-file").set_input_files({
            "name":download.suggested_filename,
            "mimeType":"application/json",
            "buffer":json.dumps(backup).encode("utf-8"),
        })
        page.wait_for_function("""() => {
            try {
                const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
                return s?.favorites?.includes('deezer:9100001') &&
                       s?.history?.length===1;
            } catch {return false;}
        }""",timeout=TIMEOUT)
        page.locator("#main-content .discovery-paths").wait_for(
            state="attached",timeout=TIMEOUT)
        restored=page.evaluate("""() => ({
            session:JSON.parse(localStorage.getItem('aftertone:session:v1')),
            playlist:JSON.parse(localStorage.getItem('aftertone:optional-playlist:v1')),
            offsets:JSON.parse(localStorage.getItem('aftertone:lyric-offsets:v1')),
            quiz:JSON.parse(localStorage.getItem('aftertone:tune-lab:v1')),
            artists:JSON.parse(localStorage.getItem('aftertone:favorite-artists:v1'))
        })""")
        require(restored["session"]["favorites"]==backup["session"]["favorites"] and
                restored["session"]["history"]==backup["session"]["history"] and
                restored["session"]["savedTracks"]==backup["session"]["savedTracks"],
                "Restore did not preserve the user's favorite, track and history")
        require(restored["playlist"]==backup["playlist"] and
                restored["offsets"]==backup["lyricOffsets"] and
                restored["quiz"]==backup["quiz"] and
                restored["artists"]==backup["artists"],
                "Restore lost optional progress, playlist, quiz or lyric data")
        page.locator('#main-nav button[data-view="collection"]').click()
        require("Fixture Melody 01" in page.locator("#main-content").inner_text(),
                "Restored favorite is missing from the visible Collection")
        require(not errors, "Browser exceptions during backup/restore: "+"; ".join(errors))
        print(f"PASS {label}: export, reject invalid, restore favorites/history, display collection")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()




def check_backup_transfer_new_profile(browser, base):
    """Download a real backup, close the source profile, import into a fresh one.

    This simulates separate browser storage profiles, not physical devices or a
    transfer between different engines. No external provider/media is contacted.
    """
    origin=urlsplit(base).netloc
    def context_fixture(context):
        context.route("**/*",lambda route:route.continue_()
                      if urlsplit(route.request.url).netloc==origin else route.abort())
        context.route("https://api.deezer.com/**",mock_deezer)

    source=browser.new_context(viewport={"width":1024,"height":800},
                               accept_downloads=True,service_workers="block")
    context_fixture(source)
    exported_bytes=None
    source_errors=[]
    label=f"new-profile-backup-{browser.browser_type.name}"
    try:
        first=source.new_page()
        first.on("pageerror",lambda error:source_errors.append(str(error)))
        first.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        first.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=first.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        # Make an authentic Keep decision through the application, not by
        # fabricating a stored session or copying its storage to the target.
        first.locator('#listening-card [data-action="like"]').click()
        first.wait_for_function("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return s.history?.length===1 && s.favorites?.length===1 &&
                   s.savedTracks?.length===1;
        }""",timeout=TIMEOUT)
        first.evaluate("""() => {
            localStorage.setItem('aftertone:tune-lab:v1',
                JSON.stringify({answered:7,correct:5}));
            localStorage.setItem('aftertone:favorite-artists:v1',
                JSON.stringify(['Fixture Transfer Artist']));
            localStorage.setItem('aftertone:optional-playlist:v1',
                JSON.stringify({tracks:[
                    {artist:'Fixture Transfer Artist',title:'Transfer Song'}
                ]}));
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
            localStorage.setItem('aftertone:lyric-offsets:v1',
                JSON.stringify({[s.favorites[0]]:42}));
        }""")
        first.locator('#main-nav button[data-view="collection"]').click()
        note=first.locator('#collection-backup-note').inner_text()
        require("Version 2 backups include saved tracks, listening choices" in note
                and "imported playlist song names and manual lyric timing offsets" in note,
                "Collection must describe the actual v2 backup contents")
        with first.expect_download(timeout=TIMEOUT) as result:
            first.locator('[data-action="backup-progress"]').click()
        download=result.value
        require(download.suggested_filename.startswith('aftertone-progress-'),
                "Actual backup download did not have the expected filename")
        exported_bytes=Path(download.path()).read_bytes()
        backup=json.loads(exported_bytes.decode("utf-8"))
        require(backup["version"]==2 and backup["format"]=="aftertone-progress",
                "Export format must be the supported portable v2 JSON")
        require(len(backup["session"]["favorites"])==1 and
                len(backup["session"]["history"])==1 and
                len(backup["session"]["savedTracks"])==1,
                "Real Keep decision was missing from exported transfer file")
        require(backup["quiz"]=={"answered":7,"correct":5} and
                backup["artists"]==["Fixture Transfer Artist"],
                "Tune Lab or selected artist data missing from export")
        require(backup["playlist"]["tracks"][0]["title"]=="Transfer Song" and
                list(backup["lyricOffsets"].values())==[42],
                "Imported playlist or lyric offset missing from export")
        require(not source_errors,"Source browser failed: "+"; ".join(source_errors))
    finally:
        source.close()  # Source is gone BEFORE the destination is created.

    # This browser context shares no localStorage, cookies, or session state
    # with the source. The only transfer is the downloaded JSON file bytes.
    target=browser.new_context(viewport={"width":1024,"height":800},
                               service_workers="block")
    context_fixture(target)
    destination_errors=[]
    try:
        page=target.new_page()
        page.on("pageerror",lambda error:destination_errors.append(str(error)))
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        fresh=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {
                favorites:s.favorites||[],history:s.history||[],
                quiz:localStorage.getItem('aftertone:tune-lab:v1'),
                playlist:localStorage.getItem('aftertone:optional-playlist:v1')
            };
        }""")
        require(not fresh["favorites"] and not fresh["history"] and
                fresh["playlist"] is None,
                "Fresh browser context inherited the source's collection or playlist")
        page.locator('#main-nav button[data-view="collection"]').click()
        confirmation=[]
        def accept_import(dialog):
            confirmation.append(dialog.message)
            dialog.accept()
        page.once("dialog",accept_import)
        page.locator("#progress-backup-file").set_input_files({
            "name":"aftertone-transfer.json",
            "mimeType":"application/json",
            "buffer":exported_bytes,
        })
        page.wait_for_function("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return s.favorites?.length===1 && s.history?.length===1 &&
                   document.querySelector('#main-nav button[data-view="collection"]');
        }""",timeout=TIMEOUT)
        require(len(confirmation)==1 and
                "1 favorite artist and Tune Lab 5/7 correct" in confirmation[0],
                f"Restore confirmation did not disclose Tune Lab and favorite artists: {confirmation}")
        # Storage writes happen before window.location.reload(). A quick
        # localStorage assertion alone can complete on the old document.
        # Wait for the rehydrated Discover page before inspecting Collection.
        page.locator("#main-content .discovery-paths").wait_for(
            state="attached",timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        saved=backup["session"]["savedTracks"][0]
        require(saved["title"] in page.locator("#main-content").inner_text(),
                "Restored song missing from new browser profile Collection")
        # Reload again, independent of the restore-triggered refresh, and
        # verify every main backup section survived source context destruction.
        page.reload(wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        restored=page.evaluate("""() => ({
            session:JSON.parse(localStorage.getItem('aftertone:session:v1')),
            quiz:JSON.parse(localStorage.getItem('aftertone:tune-lab:v1')),
            artists:JSON.parse(localStorage.getItem('aftertone:favorite-artists:v1')),
            playlist:JSON.parse(localStorage.getItem('aftertone:optional-playlist:v1')),
            offsets:JSON.parse(localStorage.getItem('aftertone:lyric-offsets:v1'))
        })""")
        require(restored["session"]["favorites"]==backup["session"]["favorites"] and
                restored["session"]["history"]==backup["session"]["history"] and
                restored["session"]["savedTracks"]==backup["session"]["savedTracks"],
                "Isolated destination lost history, savedTracks or favorites after reload")
        require(restored["quiz"]==backup["quiz"] and
                restored["artists"]==backup["artists"] and
                restored["playlist"]==backup["playlist"] and
                restored["offsets"]==backup["lyricOffsets"],
                "Isolated destination lost Tune Lab, artist, playlist or lyric settings")
        require(not destination_errors,
                "New browser profile JS errors: "+"; ".join(destination_errors))
        print(f"PASS {label}: real download to independent profile, confirmation, full restore after reload")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        target.close()


def check_reflow_reduced_motion(browser, base, width, height):
    """Audit CSS reflow at zoom-equivalent widths with reduced motion enabled.

    Narrow CSS viewports approximate 200% zoom at a larger browser window;
    they do NOT prove literal browser zoom or assistive-technology support.
    """
    context = browser.new_context(
        viewport={"width":width,"height":height},
        reduced_motion="reduce", service_workers="block")
    origin = urlsplit(base).netloc
    context.route("**/*", lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc == origin else route.abort())
    context.route("https://api.deezer.com/**", mock_deezer)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    label = f"reflow-{browser.browser_type.name}-{width}x{height}"
    try:
        require(page.evaluate("true"), "Browser failed to initialize")
        page.goto(base + "/", wait_until="load", timeout=TIMEOUT)
        require(page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches"),
                "Browser context did not enable reduced-motion preference")
        require(page.evaluate("getComputedStyle(document.documentElement).scrollBehavior === 'auto'"),
                "Marketing page still smooth-scrolls with reduced motion")
        require(page.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"),
                f"Marketing page overflows at equivalent zoom width {width}")
        page.locator("#explore-experience").click()
        page.wait_for_url("**/demo/", timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible", timeout=TIMEOUT)
        first_dialog = page.locator('#modal-root [role="dialog"]')
        if first_dialog.count() and first_dialog.is_visible():
            page.keyboard.press("Escape")
            first_dialog.wait_for(state="hidden", timeout=TIMEOUT)
        require(page.evaluate("getComputedStyle(document.documentElement).scrollBehavior === 'auto'"),
                "App still smooth-scrolls with reduced motion")
        require(page.evaluate("""() => {
            const el=document.querySelector('#listening-card');
            const style=getComputedStyle(el);
            const durations=[...style.animationDuration.split(','),
                             ...style.transitionDuration.split(',')];
            return durations.every(value=>{
                value=value.trim();
                const amount=parseFloat(value);
                return !Number.isFinite(amount) ||
                       amount <= (value.endsWith('ms') ? 0.1 : 0.0001);
            });
        }"""),"Listening card animations still run despite reduced-motion preference")
        # CSS scroll rules do not override an explicit JS 'smooth' option.
        # Exercise the real Search for an Artist action with motion reduction.
        page.evaluate("""() => {
            window.__aftertoneScrollLog=[];
            const original=Element.prototype.scrollIntoView;
            Element.prototype.scrollIntoView=function(options) {
                window.__aftertoneScrollLog.push({
                    id:this.id, behavior:options?.behavior
                });
                return original.call(this,options);
            };
        }""")
        page.locator('[data-action="focus-music-search"]').first.click()
        scroll_requests=page.evaluate("window.__aftertoneScrollLog")
        require(any(item["id"]=="music-search" and item["behavior"]=="auto"
                    for item in scroll_requests),
                f"Search jump requested smooth scrolling despite reduced motion: {scroll_requests}")
        for mode, name in (("discover","Discover"),("collection","Collection"),
                           ("taste","Taste Map"),("quiz","Tune Lab"),
                           ("duels","Music Duels"),("challenges","Challenges")):
            nav=page.locator(f'#main-nav button[data-view="{mode}"]')
            nav.click()
            require(page.locator("#main-content").get_attribute("aria-label") == f"{name} section",
                    f"Accessible {mode} landmark missing at {width}px")
            dimensions=page.evaluate("""() => {
                const root=document.documentElement;
                const selectors=['#main-nav', '#theme-menu-toggle',
                                 '#sound-toggle','#help-button'];
                const clipped=selectors.map(selector=>{
                    const el=document.querySelector(selector);
                    if (!el || !el.getClientRects().length) return null;
                    const box=el.getBoundingClientRect();
                    return {selector,left:box.left,right:box.right};
                }).filter(v=>v && (v.left < -2 || v.right > innerWidth+2));
                return {viewport:innerWidth, page:root.scrollWidth, clipped};
            }""")
            require(dimensions["page"] <= dimensions["viewport"] + 2,
                    f"Horizontal document overflow in {mode} at {width}px: {dimensions}")
            require(not dimensions["clipped"],
                    f"Navigation/control clipped at {width}px in {mode}: {dimensions}")
            require(page.locator("#main-content").inner_text().strip(),
                    f"No content in {mode} view at {width}px")
        require(not errors, "JS exceptions in reduced-motion reflow: "+"; ".join(errors))
        print(f"PASS {label}: landing, reduced motion, six-view reflow and accessible navigation")
    except Exception:
        screenshot(page, f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_preview_recovery_keyboard(browser, base):
    """A blocked fixture preview must not strand focus or count a vote."""
    context = browser.new_context(viewport={"width":1024,"height":800},
                                  service_workers="block")
    origin=urlsplit(base).netloc
    requests={"preview":0}
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    def fixture_provider(route):
        if urlsplit(route.request.url).path.startswith("/track/"):
            requests["preview"]+=1
        return mock_deezer(route)
    context.route("https://api.deezer.com/**",fixture_provider)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"preview-focus-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        original=page.locator("#listening-card").get_attribute("aria-label")
        initial=page.evaluate("""() => {
            const state=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {favorites:state.favorites||[],history:state.history||[]};
        }""")
        # CDN is intentionally blocked by the route above. Use a real browser
        # media element to exercise the actual recovery state.
        page.locator("#stage-play").click()
        recovery=page.locator("#preview-recovery")
        recovery.wait_for(state="visible",timeout=TIMEOUT)
        first_requests=requests["preview"]
        require(first_requests>0,"Initial preview did not resolve through provider fixture")
        retry=page.get_by_role("button",name="Retry Preview",exact=True)
        retry.focus()
        page.keyboard.press("Enter")
        require(page.evaluate("document.activeElement?.id === 'stage-play'"),
                "Retry hid the focused recovery button without moving focus to Play")
        recovery.wait_for(state="visible",timeout=TIMEOUT)
        require(requests["preview"]>first_requests,
                "Retry reused a stale preview instead of resolving a fresh provider URL")
        require(page.locator("#listening-card").get_attribute("aria-label")==original,
                "Retry unexpectedly changed the listener's current song")
        skip=page.get_by_role("button",name="Skip Without Voting",exact=True)
        skip.focus()
        page.keyboard.press("Enter")
        require(page.evaluate("""() => {
            const focused=document.activeElement;
            return focused?.id==='stage-play' || focused?.id==='main-content';
        }"""),"Neutral skip removed the focused control without restoring focus")
        after=page.evaluate("""() => {
            const state=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {favorites:state.favorites||[],history:state.history||[]};
        }""")
        require(after==initial,
                "Failed preview retry/skip created an implicit Keep or Pass")
        require(not errors,"Browser JS exceptions during preview recovery: "+"; ".join(errors))
        print(f"PASS {label}: blocked CDN, fresh retry, focus, neutral skip, no votes")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_daily_mix(browser, base):
    """Play a reviewed route using fictional metadata and controlled media events."""
    context=browser.new_context(viewport={"width":320,"height":740},reduced_motion="reduce")
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    audio_requests=[]
    def provider(route):
        path=urlsplit(route.request.url).path
        if path.startswith('/track/'):
            audio_requests.append(path)
        mock_deezer(route)
    context.route("https://api.deezer.com/**",provider)
    page=context.new_page()
    page.set_default_timeout(TIMEOUT)
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"daily-mix-{browser.browser_type.name}"
    def card():
        return page.locator('#listening-card').get_attribute('aria-label')
    def saved():
        return page.evaluate("localStorage.getItem('aftertone:session:v1')")
    def play_ready():
        page.locator('#stage-play[aria-label="Pause preview"]').wait_for()
    def position(n):
        page.wait_for_function("n=>document.querySelector('.mix-label [role=status]')?.textContent.startsWith('Track '+n+' of ')",arg=n)
    def finish():
        page.evaluate("""() => {
          const p=document.querySelector('#player');
          p.currentTime=22;
          p.dispatchEvent(new Event('timeupdate'));
        }""")
    try:
        page.goto(base+'/demo/',wait_until='load')
        page.locator('#listening-card').wait_for()
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click()
        page.evaluate("""() => {
          const p=document.querySelector('#player');
          let paused=true,time=0,src='';
          Object.defineProperties(p,{
            paused:{configurable:true,get:()=>paused},
            currentTime:{configurable:true,get:()=>time,set:v=>{time=v}},
            src:{configurable:true,get:()=>src,set:v=>{src=v}}
          });
          p.load=()=>{src='';time=0};
          p.pause=()=>{paused=true;p.dispatchEvent(new Event('pause'))};
          p.play=async()=>{paused=false;p.dispatchEvent(new Event('play'))};
        }""")
        held=card()
        before=saved()
        page.locator('#mix-toggle').focus()
        page.keyboard.press('Enter')
        page.locator('#mix-start').wait_for()
        count=page.locator('.mix-list li').count()
        require(count==12 and not audio_requests and saved()==before and card()==held,
                'Review changed the card, storage, preview requests or expected size')
        require(page.evaluate("""() => {
            const panel=document.querySelector('#daily-mix');
            return panel.scrollWidth<=panel.clientWidth+2 &&
              [...panel.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=43.5)
        }"""),'Daily Mix overflow or small targets at 320px')
        blind=page.locator('#listening-card [data-action="toggle-blind"]')
        blind.click()
        require('Fixture' not in page.locator('#daily-mix').inner_html() and
                'Mystery track' in page.locator('#daily-mix').inner_text(),'Blind lineup disclosed identity')
        blind.click()
        page.locator('#mix-refresh').click()
        title=page.locator('.mix-list li strong').first.inner_text()
        page.locator('#mix-start').focus()
        page.keyboard.press('Enter')
        play_ready()
        position(1)
        require(title in card() and held!=card() and len(audio_requests)==1 and
                page.evaluate("document.activeElement.id==='stage-play'"),
                'Start did not play the reviewed song with keyboard focus')
        first=card()
        finish()
        position(2)
        play_ready()
        second=card()
        page.locator('#previous-unrated').click()
        require(card()==first,'Previous escaped the mix')
        page.locator('#next-unrated').click()
        require(card()==second,'Next lost the interrupted pick')
        page.locator('#listening-card [data-action="pass"]').click()
        position(3)
        require(len(json.loads(saved())['history'])==1,'Pass did not commit once')
        page.locator('#listening-card [data-action="undo"]').click()
        position(2)
        require(card()==second and not json.loads(saved())['history'],'Undo lost the mix position')
        for n,action in enumerate(['like','pass','like','like'],3):
            page.locator(f'#listening-card [data-action="{action}"]').click()
            position(n)
        page.locator('#stage-play').click()
        play_ready()
        # Fail just the next automatic play. A broken clip is not a neutral completion.
        page.evaluate("""() => {
          const p=document.querySelector('#player'),play=p.play;
          p.play=async()=>{p.play=play;throw Error('Fixture unavailable')};
        }""")
        finish()
        position(8)
        play_ready()
        page.locator('#mix-toggle').click()
        require(page.locator('.mix-outcome').all_inner_texts()[:8]==
                ['Skipped','Kept','Passed','Kept','Kept','Skipped','Unavailable','Current pick'],
                'Lineup did not distinguish a failed automatic preview from a skip')
        page.locator('#mix-exit').focus()
        page.keyboard.press('Enter')
        require(card()==held and page.evaluate("document.activeElement.id==='mix-toggle' && document.querySelector('#player').paused"),
                'Exit did not restore paused original and keyboard focus')
        def totals():
            return page.locator('.mix-totals div').evaluate_all("""rows=>Object.fromEntries(
              rows.map(r=>[r.querySelector('dt').textContent,Number(r.querySelector('dd').textContent)]))""")
        before_review=saved()
        requests=len(audio_requests)
        page.locator('#mix-results-toggle').focus()
        page.keyboard.press('Enter')
        require(totals()=={'Kept':3,'Passed':1,'Skipped':2,'Unavailable':1,'Unrated':1,'Not reached':4}
                and saved()==before_review and len(audio_requests)==requests,
                'Review double-counted Previous, changed storage or requested a preview')
        page.locator('#listening-card [data-action="undo"]').click()
        require(totals()['Kept']==2 and totals()['Unrated']==2 and
                page.locator('[data-mix-pick]').count()==2,'Undo did not reconcile the closed run')
        page.locator('#mix-pick-1').uncheck()
        page.locator('#mix-pick-3').uncheck()
        require(page.locator('#mix-submit').is_disabled(),'Empty playlist should be disabled')
        page.locator('#mix-pick-3').check()
        page.locator('#mix-name').fill('My <mix> & more')
        page.locator('#mix-others summary').click()
        blind.click()
        require('Fixture' not in page.locator('#mix-results').inner_html()
                and 'deezer:' not in page.locator('#mix-results').inner_html()
                and 'Mystery track 4' in page.locator('#mix-results').inner_text()
                and page.locator('#mix-name').input_value()=='My <mix> & more'
                and not page.locator('#mix-pick-1').is_checked(),'Blind recap leaked identity or reset selection')
        require(page.evaluate("""() => {
          const panel=document.querySelector('#daily-mix');
          return panel.scrollWidth<=panel.clientWidth+2 &&
            [...panel.querySelectorAll('label,button,summary')].every(b=>b.getBoundingClientRect().height>=43.5)
        }"""),'Mix recap overflow or small tap targets at 320px')
        blind.click()
        before_save=saved()
        page.evaluate("""() => {
          const set=Storage.prototype.setItem;
          window.mixWrites=0;
          Storage.prototype.setItem=function(k,v){
            if(k==='aftertone:session:v1' && ++window.mixWrites===1)return;
            return set.call(this,k,v);
          };
          window.restoreWrites=()=>{Storage.prototype.setItem=set};
        }""")
        page.locator('#mix-submit').click()
        require(saved()==before_save and 'not saved' in page.locator('#mix-save-error').inner_text()
                and page.locator('#mix-pick-3').is_checked(),'Failed save lost the draft or changed storage')
        page.locator('#mix-submit').focus()
        page.keyboard.press('Enter')
        page.locator('#mix-success').wait_for()
        require(page.evaluate("document.activeElement.id==='mix-success' && window.mixWrites===2"),
                'Retry did not write exactly once or restore keyboard focus')
        page.evaluate('restoreWrites()')
        snapshot=json.loads(saved())
        playlist=snapshot.pop('personalPlaylists')[0]
        expected=json.loads(before_save)
        expected.pop('personalPlaylists',None)
        require(snapshot==expected and playlist['trackIds']==[snapshot['favorites'][1]]
                and playlist['name']=='My <mix> & more','Playlist membership or unrelated state changed')
        page.locator('#mix-dismiss').click()
        require(not page.locator('#mix-results-toggle').count() and
                page.evaluate("document.activeElement.id==='mix-toggle'"),'Dismiss lost focus')
        held=card()
        page.set_viewport_size({"width":1280,"height":900})
        page.locator('#mix-toggle').click()
        n=page.locator('.mix-list li').count()
        require(n>1,'Expected another playable mix')
        snapshot=saved()
        page.locator('#mix-start').click()
        play_ready()
        for k in range(2,n+1):
            finish()
            position(k)
            play_ready()
        last=card()
        finish()
        require(card()==last and page.evaluate("document.querySelector('#player').paused") and
                saved()==snapshot,'Final clip crossed into regular autoplay or changed decisions')
        page.locator('#next-unrated').click()
        require(card()==held and not page.locator('#mix-exit').count() and saved()==snapshot,
                'Mix did not finish cleanly after a neutral last skip')
        page.locator('#mix-results-toggle').click()
        require(totals()=={'Kept':0,'Passed':0,'Skipped':n} and not page.locator('#mix-save').count(),
                'Neutral run retained the previous recap or offered an empty playlist')
        page.locator('#mix-toggle').click()
        page.locator('#mix-start').click()
        play_ready()
        page.locator('#listening-card [data-action="like"]').click()
        position(2)
        page.locator('#mix-exit').click()
        page.locator('#mix-results-toggle').click()
        page.locator('#mix-name').fill('my <MIX> & more')
        existing=saved()
        page.locator('#mix-submit').click()
        require(saved()==existing and 'taken' in page.locator('#mix-save-error').inner_text(),
                'Duplicate name created a playlist')
        page.locator('#mix-destination').select_option(playlist['id'])
        page.locator('#mix-submit').click()
        amended=json.loads(saved())
        require(len(amended['personalPlaylists'])==1 and
                amended['personalPlaylists'][0]['trackIds']==playlist['trackIds']+[amended['favorites'][-1]],
                'Existing playlist did not preserve its order')
        page.locator('#mix-view-playlist').click()
        require(page.locator('#personal-playlist-select').input_value()==playlist['id'] and
                page.evaluate("document.activeElement.id==='personal-playlist-status'") and
                '2 of 2' in page.locator('#personal-playlist-status').inner_text(),
                'View playlist did not open the edited playlist in Collection')
        require(not errors,'Daily Mix browser errors '+str(errors))
        print(f'PASS {label}: read-only preview, blind, focus, autoplay, Previous, Undo, exit, final boundary, recap, playlist retry and append')
    except Exception:
        screenshot(page,'FAILED-'+label)
        raise
    finally:
        context.close()

def check_discovery_atlas(browser, base):
    """Observed artist/genre evidence is readable, bounded and non-mutating."""
    context=browser.new_context(viewport={"width":320,"height":740},
                                accept_downloads=True,service_workers="block")
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        page.evaluate("""() => {
            const key='aftertone:session:v1',s=JSON.parse(localStorage.getItem(key));
            s.history=[
                {id:'deezer:991',action:'like',artist:'Atlas Artist',genre:'Rock',title:'Atlas Song A',context:'discovery',at:Date.now()},
                {id:'deezer:992',action:'pass',artist:'Atlas Artist',genre:'Rock',title:'Atlas Song B',context:'discovery',at:Date.now()-10*86400000},
                {id:'deezer:993',action:'pass',artist:'Unknown artist',genre:'unknown',context:'discovery',at:Date.now()}
            ];
            s.favorites=[];s.savedTracks=[];
            localStorage.setItem(key,JSON.stringify(s));
        }""")
        page.reload(wait_until="load",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav [data-view="taste"]').click()
        page.locator('#discovery-atlas-heading').wait_for(state="visible",timeout=TIMEOUT)
        before=page.evaluate("localStorage.getItem('aftertone:session:v1')")
        require('2 of 3 retained choices' in page.locator('#atlas-coverage').inner_text(),
                "Atlas invented missing evidence or lost known metadata")
        retrospective=page.locator('.atlas-retrospective')
        retrospective.locator('.atlas-retrospective-export summary').click()
        retro_preview=retrospective.locator('.atlas-journey-export-preview')
        default_report=json.loads(retro_preview.inner_text())
        require(default_report["choices"]["total"]==3 and default_report["choices"]["keeps"]==1 and
                default_report["choices"]["passes"]==2 and default_report["coverage"]["withBoth"]==2 and
                "highlights" not in default_report and "lifetimeMilestones" not in default_report and
                "Atlas Artist" not in retro_preview.inner_text() and "deezer:991" not in retro_preview.inner_text(),
                "Default retrospective disclosed labels or miscounted evidence")
        retro_week=retrospective.locator('[data-action="atlas-retrospective-period"][data-value="7"]')
        retro_week.focus()
        page.keyboard.press("Enter")
        week_report=json.loads(retro_preview.inner_text())
        require(week_report["choices"]["total"]==2 and week_report["scope"]["excludedChoices"]==1 and
                retro_week.get_attribute("aria-pressed")=="true" and
                page.evaluate("document.activeElement?.dataset?.action==='atlas-retrospective-period'") and
                retrospective.locator('.atlas-retrospective-export').evaluate("(el) => el.open"),
                "Retrospective date selection lost focus, preview, or scope")
        labels=retrospective.locator('[data-action="atlas-retrospective-labels"]')
        labels.click()
        milestones=retrospective.locator('[data-action="atlas-retrospective-milestones"]')
        milestones.click()
        optional=json.loads(retro_preview.inner_text())
        require(optional["highlights"]["artists"][0]["label"]=="Atlas Artist" and
                optional["highlights"]["artists"][0]["keeps"]==1 and
                "lifetimeMilestones" in optional and
                "Atlas Song A" not in retro_preview.inner_text(),
                "Optional retrospective content is incorrect or exposed track titles")
        with page.expect_download(timeout=TIMEOUT) as download_info:
            retrospective.locator('[data-action="atlas-retrospective-export"]').click()
        require(json.loads(Path(download_info.value.path()).read_text(encoding="utf-8"))==optional,
                "Downloaded retrospective diverged from reviewed snapshot")
        labels.click()
        milestones.click()
        require("highlights" not in json.loads(retro_preview.inner_text()) and
                "lifetimeMilestones" not in json.loads(retro_preview.inner_text()),
                "Opting out did not remove optional export content")
        require(page.locator('[data-action="atlas-period"][data-value="all"]').get_attribute("aria-pressed")=="true" and
                page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                "Retrospective controls changed Atlas filters or saved progress")
        require(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),
                "Retrospective introduced mobile overflow")
        retrospective.locator('.atlas-retrospective-export summary').click()
        card=page.locator('.atlas-connection')
        require(card.count()==1 and '1 Keep · 1 Pass' in card.inner_text(),
                "Atlas did not group the actual artist–genre connection")
        card.locator('summary').focus()
        page.keyboard.press("Enter")
        require(card.evaluate("(el) => el.open") and
                card.locator('.atlas-samples li').count()==2,
                "Atlas disclosure is not keyboard operable")
        # Trigger an unrelated same-view render without taking focus from
        # the native Atlas disclosure (as a catalog refresh would behave).
        page.evaluate("""() => document.querySelector('[data-action="recap-period"][data-period="all"]').click()""")
        require(card.evaluate("(el) => el.open") and
                page.evaluate("document.activeElement?.matches('.atlas-connection summary')"),
                "Atlas redraw closed evidence or lost focused summary")
        network=page.locator('.atlas-network')
        edge=page.locator('[data-action="atlas-edge"]')
        require(network.count()==1 and network.locator('.atlas-edge').count()==1 and edge.count()==1,
                "Atlas graph did not match observed artist–genre evidence")
        require(network.get_attribute("aria-hidden")=="true" and edge.get_attribute("aria-pressed")=="false",
                "Graph lacks native equivalent interaction")
        edge.focus()
        page.keyboard.press("Enter")
        require(edge.get_attribute("aria-pressed")=="true" and
                network.locator('.atlas-edge.is-selected').count()==1 and
                page.evaluate("document.activeElement?.dataset?.action==='atlas-edge'"),
                "Keyboard graph selection failed to highlight or preserve focus")
        evidence=page.locator('#atlas-edge-evidence')
        require('1 Keep · 1 Pass' in evidence.inner_text() and
                'Both labels retained in history: 2' in evidence.inner_text() and
                'Atlas Song B' in evidence.inner_text(),
                "Selected graph evidence did not match recorded choices")
        history=page.locator('.atlas-history')
        windows=history.locator('.atlas-history-window')
        require(windows.count()==2 and
                '0 Keep · 1 Pass · 0% Keep' in windows.first.inner_text() and
                '1 Keep · 0 Pass · 100% Keep' in windows.last.inner_text(),
                "Seven-day connection comparison overlapped or omitted recorded choices")
        require('0 total · +1 Keep · -1 Pass' in page.locator('#atlas-history-change').inner_text(),
                "Connection comparison delta did not match underlying votes")
        thirty=page.locator('[data-action="atlas-history-period"][data-value="30"]')
        thirty.focus()
        page.keyboard.press("Enter")
        require(thirty.get_attribute("aria-pressed")=="true" and
                page.evaluate("document.activeElement?.dataset?.action==='atlas-history-period'") and
                'No recorded choices' in windows.first.inner_text() and
                '1 Keep · 1 Pass · 50% Keep' in windows.last.inner_text(),
                "Thirty-day comparison did not preserve focus or show honest empty-window data")
        require(page.locator('[data-action="atlas-period"][data-value="all"]').get_attribute("aria-pressed")=="true" and
                page.locator('[data-action="atlas-direction"][data-value="all"]').get_attribute("aria-pressed")=="true",
                "Connection history changed independent Atlas lenses")
        page.locator('[data-action="atlas-history-period"][data-value="7"]').click()
        edge.focus()
        page.keyboard.press("Enter")
        require(edge.get_attribute("aria-pressed")=="false" and
                network.locator('.atlas-edge.is-selected').count()==0,
                "Graph selection could not be cleared by keyboard")
        require(history.count()==0,"Deselected connection retained stale comparison")
        require(card.evaluate("(el) => el.open"),
                "Graph selection destroyed an independently open disclosure")
        edge.click()
        require(edge.get_attribute("aria-pressed")=="true",
                "Graph connection could not be selected by pointer")
        period=page.locator('[data-action="atlas-period"][data-value="7"]')
        period.focus()
        page.keyboard.press("Enter")
        require(period.get_attribute("aria-pressed")=="true" and
                page.evaluate("document.activeElement?.dataset?.value==='7'"),
                "Atlas date filter lost selection or keyboard focus")
        require('1 of 2 retained choices' in page.locator('#atlas-coverage').inner_text() and
                '1 Keep · 0 Pass' in card.inner_text(),
                "Atlas week included the ten-day-old decision")
        require(edge.get_attribute("aria-pressed")=="false" and
                network.locator('.atlas-edge.is-selected').count()==0,
                "Graph selection leaked into a changed date window")
        require(history.count()==0,"Atlas lens change retained a hidden comparison")
        edge.click()
        require('0 Keep · 1 Pass · 0% Keep' in windows.first.inner_text(),
                "Comparison incorrectly inherited the seven-day browsing lens")
        edge.click()
        direction=page.locator('[data-action="atlas-direction"][data-value="pass"]')
        direction.focus()
        page.keyboard.press("Enter")
        require('0 of 1 retained choices' in page.locator('#atlas-coverage').inner_text() and
                card.count()==0 and direction.get_attribute("aria-pressed")=="true",
                "Atlas Pass filter invented a connection from unknown metadata")
        require(network.count()==0 and edge.count()==0,
                "Graph invented an edge for an empty selection")
        page.locator('[data-action="atlas-period"][data-value="30"]').click()
        require('1 of 2 retained choices' in page.locator('#atlas-coverage').inner_text() and
                '0 Keep · 1 Pass' in card.inner_text(),
                "Atlas month did not recover the actual older Pass")
        require(page.locator('[data-action="recap-period"][data-period="all"]').get_attribute("aria-pressed")=="true" and
                page.locator('[data-action="journal-filter"][data-filter="all"]').get_attribute("aria-pressed")=="true",
                "Atlas filters leaked into other Taste Map views")
        page.locator('[data-action="atlas-direction"][data-value="all"]').click()
        page.locator('[data-action="atlas-period"][data-value="all"]').click()
        require('2 of 3 retained choices' in page.locator('#atlas-coverage').inner_text(),
                "Clearing Atlas filters lost evidence")
        require(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),
                "Atlas introduced narrow-screen overflow")
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                "Atlas browsing changed retained choices")
        require(page.locator('[data-action="atlas-bridge"]').count()==0,
                "Single-artist genre incorrectly offered a bridge")
        # Add a second observed artist, then test the real bridge-to-search
        # workflow without disturbing the graph regression fixture above.
        page.evaluate("""() => {
            const key='aftertone:session:v1',s=JSON.parse(localStorage.getItem(key));
            s.history.push({id:'deezer:994',action:'pass',artist:'Atlas Bridge Artist',
                genre:'Rock',title:'Bridge Evidence',context:'discovery',at:Date.now()});
            localStorage.setItem(key,JSON.stringify(s));
        }""")
        page.reload(wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        page.locator('#main-nav [data-view="taste"]').click()
        before=page.evaluate("localStorage.getItem('aftertone:session:v1')")
        bridge=page.locator('[data-action="atlas-bridge"]')
        require(bridge.count()==1 and '2 artists · 3 choices' in bridge.inner_text(),
                "Bridge totals did not reflect the two observed artists")
        bridge.focus()
        page.keyboard.press("Enter")
        evidence=page.locator('#atlas-bridge-evidence')
        require(bridge.get_attribute("aria-pressed")=="true" and
                page.evaluate("document.activeElement?.dataset?.action==='atlas-bridge'") and
                'Bridge Evidence' in evidence.inner_text(),
                "Bridge selection lost evidence or keyboard focus")
        page.locator('[data-action="atlas-direction"][data-value="like"]').click()
        require(bridge.count()==0 and page.locator('[data-action="atlas-bridge-search"]').count()==0,
                "Bridge kept a stale artist after filtering")
        page.locator('[data-action="atlas-direction"][data-value="all"]').click()
        require(bridge.get_attribute("aria-pressed")=="false",
                "Clearing filters unexpectedly restored a hidden bridge selection")
        bridge.click()
        require(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),
                "Bridge controls overflowed on a narrow screen")
        # Build an explicitly ordered route using real bridge controls.
        add_first=page.get_by_role("button",name="Add Atlas Artist to journey",exact=True)
        add_second=page.get_by_role("button",name="Add Atlas Bridge Artist to journey",exact=True)
        add_first.focus()
        page.keyboard.press("Enter")
        require(add_first.get_attribute("aria-disabled")=="true" and
                page.evaluate("document.activeElement?.dataset?.action==='atlas-journey-add'") and
                '1 of 5 stops planned' in page.locator('#atlas-journey-status').inner_text(),
                "Journey addition failed to preserve focus or mark the existing stop")
        page.keyboard.press("Enter")
        require(page.locator('.atlas-journey-stops li').count()==1,
                "Repeated activation added a duplicate journey stop")
        add_second.click()
        stops=page.locator('.atlas-journey-stops li')
        require(stops.count()==2 and stops.first.locator('strong').inner_text()=="Atlas Artist",
                "Journey did not preserve insertion order")
        completion=page.get_by_role("button",name="Completion for Atlas Bridge Artist",exact=True)
        completion.focus()
        page.keyboard.press("Enter")
        require(completion.get_attribute("aria-pressed")=="true" and
                '1 completed' in page.locator('#atlas-journey-status').inner_text() and
                page.evaluate("document.activeElement?.dataset?.action==='atlas-journey-toggle-completed'"),
                "Explicit completion did not update progress or retain focus")
        earlier=page.get_by_role("button",name="Move Atlas Bridge Artist earlier",exact=True)
        earlier.focus()
        page.keyboard.press("Enter")
        require(stops.first.locator('strong').inner_text()=="Atlas Bridge Artist" and
                earlier.is_disabled() and
                page.evaluate("document.activeElement?.dataset?.action==='atlas-journey-search'"),
                "Reordering a stop lost its order or keyboard fallback")
        require(stops.first.locator('[data-action="atlas-journey-toggle-completed"]').get_attribute("aria-pressed")=="true",
                "Reordering lost the completed artist identity")
        page.locator('.atlas-journey-export summary').click()
        # Both exports deliberately share styling; scope by semantic panel.
        preview=page.locator('.atlas-journey-export .atlas-journey-export-preview')
        require(preview.count()==1 and retro_preview.count()==1,
                "Journey and retrospective must each expose exactly one export preview")
        expected={"format":"aftertone-journey","version":1,"stops":[
            {"artist":"Atlas Bridge Artist","genre":"Rock","completed":True},
            {"artist":"Atlas Artist","genre":"Rock","completed":False}]}
        require(json.loads(preview.inner_text())==expected,
                "Portable preview contains incorrect order or private fields")
        with page.expect_download(timeout=TIMEOUT) as download_info:
            page.locator('[data-action="atlas-journey-export"]').click()
        require(json.loads(Path(download_info.value.path()).read_text(encoding="utf-8"))==expected,
                "Downloaded journey diverged from preview")
        completion.click()
        require(completion.get_attribute("aria-pressed")=="false" and
                '0 completed' in page.locator('#atlas-journey-status').inner_text() and
                page.locator('.atlas-journey-export').evaluate("(el) => el.open") and
                not json.loads(preview.inner_text())["stops"][0]["completed"],
                "Completion undo failed or left a stale export preview")
        page.locator('[data-action="atlas-direction"][data-value="like"]').click()
        require(stops.count()==2 and page.locator('[data-action="atlas-journey-add"]').count()==0,
                "Changing Atlas lenses deleted chosen journey stops")
        # Clear is explicit, and Undo must preserve the exact selected order.
        completion.click()
        clear=page.locator('[data-action="atlas-journey-reset"]')
        clear.focus()
        page.keyboard.press("Enter")
        undo=page.locator('[data-action="atlas-journey-undo-reset"]')
        require(stops.count()==0 and undo.is_visible() and
                page.evaluate("document.activeElement?.dataset?.action==='atlas-journey-undo-reset'"),
                "Clear journey lost its undo or keyboard focus")
        page.keyboard.press("Enter")
        require(stops.count()==2 and stops.first.locator('strong').inner_text()=="Atlas Bridge Artist" and
                completion.get_attribute("aria-pressed")=="true" and
                page.evaluate("document.activeElement?.dataset?.action==='atlas-journey-reset'"),
                "Undo clear did not restore ordered route and completion")
        completion.click()
        page.locator('[data-action="atlas-direction"][data-value="all"]').click()
        bridge.click()
        page.get_by_role("button",name="Remove Atlas Artist from journey",exact=True).click()
        require(stops.count()==1 and stops.first.locator('strong').inner_text()=="Atlas Bridge Artist",
                "Journey removal changed the wrong stop")
        require(add_first.get_attribute("aria-disabled")=="false",
                "Removed artist could not be added again")
        # A replacement journey must invalidate the old clear snapshot.
        page.locator('[data-action="atlas-journey-reset"]').click()
        add_first.click()
        require(page.locator('[data-action="atlas-journey-undo-reset"]').count()==0 and
                stops.first.locator('strong').inner_text()=="Atlas Artist",
                "New route retained a stale clear undo")
        page.get_by_role("button",name="Remove Atlas Artist from journey",exact=True).click()
        add_second.click()
        require(stops.count()==1 and stops.first.locator('strong').inner_text()=="Atlas Bridge Artist",
                "Replacement route did not rebuild from explicit choices")
        require(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),
                "Journey introduced narrow-screen overflow")
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                "Journey editing changed saved progress")
        # Desktop viewport for the explicit search handoff; mobile fit was
        # tested above. Observe requests containing this unique draft.
        page.set_viewport_size({"width":1024,"height":800})
        queries=[]
        def capture_bridge_request(request):
            url=request.url.lower()
            if 'atlas%20bridge%20artist' in url or 'atlas+bridge+artist' in url:
                queries.append(request.url)
        page.on("request",capture_bridge_request)
        journey_shortcut=page.get_by_role("button",name="Prepare journey search for Atlas Bridge Artist",exact=True)
        journey_shortcut.focus()
        page.keyboard.press("Enter")
        field=page.locator('#music-search')
        require(field.input_value()=="Atlas Bridge Artist" and
                page.evaluate("document.activeElement?.id==='music-search'") and
                "You are searching manually" not in page.locator('.path-explainer').inner_text() and
                page.locator('#stage-play').get_attribute("aria-label")=="Play preview" and
                not queries,
                "Journey opened a search or started audio without explicit submission")
        page.locator('#main-nav [data-view="taste"]').click()
        require(stops.count()==1 and stops.first.locator('strong').inner_text()=="Atlas Bridge Artist",
                "Journey was lost when returning from Discover")
        require(completion.get_attribute("aria-pressed")=="false",
                "Preparing a journey search automatically completed the stop")
        shortcut=page.get_by_role("button",name="Prepare search for Atlas Bridge Artist",exact=True)
        shortcut.focus()
        page.keyboard.press("Enter")
        field=page.locator('#music-search')
        require(field.input_value()=="Atlas Bridge Artist" and
                page.evaluate("document.activeElement?.id==='music-search'"),
                "Bridge did not prepare a focused editable artist search")
        require("You are searching manually" not in page.locator('.path-explainer').inner_text() and
                page.locator('#stage-play').get_attribute("aria-label")=="Play preview" and
                not queries,
                "Preparing a bridge search submitted a query or started audio")
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                "Bridge navigation changed saved choices")
        field.press("Enter")
        page.wait_for_function("""() => document.querySelector('.path-explainer')?.textContent
            .includes('You are searching manually')""",timeout=TIMEOUT)
        require(field.input_value()=="Atlas Bridge Artist",
                "Explicit submission discarded the bridge draft")
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                "Submitting a bridge search created an unsolicited decision")
        page.reload(wait_until="load",timeout=TIMEOUT)
        page.locator('#listening-card').wait_for(state="visible",timeout=TIMEOUT)
        page.locator('#main-nav [data-view="taste"]').click()
        require('0 of 5 stops planned' in page.locator('#atlas-journey-status').inner_text(),
                "Tab-only journey unexpectedly persisted across reload")
        # Measure synchronous navigation/render + forced layout on the real
        # built page, not network loading or paint. These are synthetic local
        # fixtures at 1k and the app's supported 5k retained-history limit.
        page.set_viewport_size({"width":320,"height":740})
        for size in (1000,5000):
            page.evaluate("""size => {
                const key='aftertone:session:v1',s=JSON.parse(localStorage.getItem(key));
                const now=Date.now();
                s.history=Array.from({length:size},(_,i)=>({
                    id:'deezer:'+(8700000+i),action:i%4===0?'pass':'like',
                    artist:'Scale Artist '+(i%100),genre:'Genre '+Math.floor(i/100),
                    title:'Scale Song '+i,context:'discovery',at:now-(i%60)*86400000
                }));
                s.favorites=[];s.savedTracks=[];
                localStorage.setItem(key,JSON.stringify(s));
            }""",size)
            page.reload(wait_until="load",timeout=TIMEOUT)
            page.locator('#listening-card').wait_for(state="visible",timeout=TIMEOUT)
            close=page.locator('#modal-root button[data-modal="close"]')
            if close.count():close.first.click(timeout=TIMEOUT)
            before_scale=page.evaluate("localStorage.getItem('aftertone:session:v1')")
            measured=page.evaluate("""() => {
                const start=performance.now();
                document.querySelector('#main-nav [data-view="taste"]').click();
                const atlas=document.querySelector('.discovery-atlas');
                const height=atlas.getBoundingClientRect().height;
                return {ms:performance.now()-start,height,
                    pairs:atlas.querySelectorAll('.atlas-connection').length,
                    edges:atlas.querySelectorAll('.atlas-edge-choice').length,
                    bridges:atlas.querySelectorAll('.atlas-bridge-choice').length,
                    nodes:atlas.querySelectorAll('*').length};
            }""")
            require(measured["pairs"]==16 and measured["edges"]==8 and measured["bridges"]==6 and
                    measured["nodes"]<500 and measured["height"]>0,
                    f"Large history produced unbounded Atlas DOM: {measured}")
            require(f'{size} of {size} retained choices' in page.locator('#atlas-coverage').inner_text(),
                    f"Large history lost retained choices: {size}")
            require(measured["ms"]<10000,
                    f"Large-history navigation exceeded generous 10s CI guard: {measured}")
            require(page.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),
                    "Large history caused mobile overflow")
            require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before_scale,
                    "Large-history browsing changed saved state")
            print(f"ATLAS PERF {browser.browser_type.name} history={size}: navigation+layout={measured['ms']:.1f}ms nodes={measured['nodes']}")
        # Real theme controls apply the generated site palettes. Sample
        # rendered text, selected controls, graph labels and focus rings.
        page.emulate_media(reduced_motion="reduce")
        theme_result=page.evaluate("""() => {
            const ids=[...document.querySelectorAll('#theme-menu [data-set-theme]')].map(b=>b.dataset.setTheme);
            const original=document.body.dataset.theme,results=[];
            const rgb=s=>s.match(/[0-9.]+/g)?.slice(0,3).map(Number);
            const lum=s=>rgb(s).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
                .reduce((sum,n,i)=>sum+n*[.2126,.7152,.0722][i],0);
            const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
            const select=id=>{
                document.querySelector('#theme-menu-toggle').click();
                [...document.querySelectorAll('#theme-menu [data-set-theme]')].find(b=>b.dataset.setTheme===id).click();
            };
            try{
                for(const id of ids){
                    select(id);
                    const atlas=document.querySelector('.discovery-atlas'),panel=getComputedStyle(atlas).backgroundColor;
                    const selected=atlas.querySelector('[data-action="atlas-period"][aria-pressed="true"]');
                    const button=getComputedStyle(selected);
                    const copy=getComputedStyle(atlas.querySelector('.journal-copy'));
                    const metric=getComputedStyle(atlas.querySelector('.atlas-retrospective-metrics span'));
                    const svg=getComputedStyle(atlas.querySelector('.atlas-network text'));
                    results.push({id,applied:document.body.dataset.theme===id,
                        copy:ratio(copy.color,panel),metric:ratio(metric.color,panel),
                        selected:ratio(button.color,button.backgroundColor),
                        graph:ratio(svg.fill,panel)});
                }
            }finally{select(original);}
            return results;
        }""")
        require(len(theme_result)==20 and all(t["applied"] and
                min(t["copy"],t["metric"],t["selected"],t["graph"])>=4.5 for t in theme_result),
                f"Atlas palette contrast failed: {theme_result}")
        print(f"ATLAS CONTRAST {browser.browser_type.name}: 20 themes, minimum sampled text ratio={min(min(t['copy'],t['metric'],t['selected'],t['graph']) for t in theme_result):.2f}:1")
        # Root text enlargement is not browser zoom; test text reflow
        # separately, with all major Atlas subpanels expanded.
        page.set_viewport_size({"width":640,"height":900})
        page.locator('[data-action="atlas-edge"]').first.click()
        page.locator('[data-action="atlas-bridge"]').first.click()
        page.locator('[data-action="atlas-journey-add"]').first.click()
        page.locator('.atlas-journey-export summary').click()
        page.locator('.atlas-retrospective-export summary').click()
        page.evaluate("document.documentElement.style.fontSize='200%'")
        summary=page.locator('.atlas-retrospective-export summary')
        # Move away and back with the keyboard, rather than relying on a
        # scripted focus call to establish the browser's keyboard modality.
        summary.focus()
        page.keyboard.press("Shift+Tab")
        require(not summary.evaluate("(el) => document.activeElement===el"),
                "Enlarged-text export disclosure trapped keyboard focus")
        page.keyboard.press("Tab")
        focus=summary.evaluate("""(el) => {
            const style=getComputedStyle(el);
            const selected=getComputedStyle(document.querySelector('.discovery-atlas [data-action="atlas-period"][aria-pressed="true"]'));
            return {active:document.activeElement===el,style:style.outlineStyle,
                width:parseFloat(style.outlineWidth),color:style.outlineColor,
                expected:selected.backgroundColor,transition:style.transitionProperty};
        }""")
        require(focus["active"] and focus["style"]=="solid" and focus["width"]>=2 and
                focus["color"]==focus["expected"] and focus["transition"]=="none",
                f"Enlarged-text export disclosure has no immediate visible keyboard focus: {focus}")
        page.keyboard.press("Shift+Tab")
        unfocused=summary.evaluate("(el) => ({active:document.activeElement===el,color:getComputedStyle(el).outlineColor})")
        require(not unfocused["active"] and unfocused["color"] in ("transparent","rgba(0, 0, 0, 0)"),
                f"Unfocused disclosure retained its focus indicator: {unfocused}")
        page.keyboard.press("Tab")
        require(summary.evaluate("(el) => document.activeElement===el"),
                "Keyboard could not return to the disclosure after focus-ring check")
        was_open=summary.evaluate("(el) => el.parentElement.open")
        page.keyboard.press("Enter")
        require(summary.evaluate("(el) => el.parentElement.open")!=was_open,
                "Enlarged-text disclosure could not be toggled by keyboard")
        page.keyboard.press("Enter")
        require(summary.evaluate("(el) => el.parentElement.open")==was_open,
                "Enlarged-text disclosure could not restore its expanded state")
        enlarged=page.evaluate("""() => {
            const atlas=document.querySelector('.discovery-atlas');
            const bounds=atlas.getBoundingClientRect();
            const controls=[...atlas.querySelectorAll('button,summary')].filter(e=>e.getClientRects().length);
            return {font:parseFloat(getComputedStyle(atlas.querySelector('.journal-copy')).fontSize),
                overflow:atlas.scrollWidth>atlas.clientWidth+2,
                outside:controls.filter(e=>{const b=e.getBoundingClientRect();return b.left<bounds.left-2||b.right>bounds.right+2}).length};
        }""")
        require(enlarged["font"]>=26 and not enlarged["overflow"] and enlarged["outside"]==0,
                f"Atlas text enlargement did not reflow: {enlarged}")
        page.evaluate("document.documentElement.style.fontSize=''")
        if os.environ.get("AFTERTONE_VISUAL_REVIEW")=="1" and browser.browser_type.name=="chromium":
            ARTIFACTS.mkdir(parents=True,exist_ok=True)
            # Capture only synthetic-data feature panels rather than an
            # enormous full-page image of the maximum-history Taste view.
            for width,height,suffix in [(390,844,"mobile"),(1440,900,"desktop")]:
                page.set_viewport_size({"width":width,"height":height})
                for selector,name in [(".atlas-graph","network"),(".atlas-journey","journey"),
                                      (".atlas-retrospective","retrospective")]:
                    target=page.locator(selector)
                    require(target.is_visible(),f"Missing Atlas review panel {name}")
                    target.screenshot(path=str(ARTIFACTS/f"atlas-{name}-{suffix}.png"),timeout=TIMEOUT)
        print(f"PASS discovery-atlas-{browser.browser_type.name}: graph, filters, bridges, journey, retrospective, scale, themes and text enlargement")
    except Exception:
        screenshot(page,f"FAILED-discovery-atlas-{browser.browser_type.name}")
        raise
    finally:
        context.close()


def check_choice_keyboard_focus(browser, base):
    """Keep/Pass/Undo must not strand focus on a replaced listening card."""
    context=browser.new_context(viewport={"width":1024,"height":800},
                                service_workers="block")
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"choice-focus-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        old_id=page.locator("#listening-card").get_attribute("aria-label")
        history_len=page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).history.length""")
        require(history_len==0,"Fixture browser did not start with a clean listening history")
        page.evaluate("window.__choiceFocusDocument='no-reload'")

        # Start a decision then leave its context in the same browser task.
        # This is deterministic even on a fast CI machine: the animation
        # callback has not had an opportunity to execute between these clicks.
        page.evaluate("""() => {
          document.querySelector('#listening-card [data-action="like"]').click();
          document.querySelector('#main-nav [data-view="collection"]').click();
          document.querySelector('#main-nav [data-view="discover"]').click();
        }""")
        page.wait_for_timeout(300)
        require(page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return s.history.length===0 && s.favorites.length===0;
        }"""),"A stale Keep callback voted after leaving and returning to discovery")
        require(page.locator("#listening-card").get_attribute("aria-label")==old_id,
                "An abandoned animation replaced the current song")
        page.evaluate("""() => {
          document.querySelector('#listening-card [data-action="pass"]').click();
          document.querySelector('#help-button').click();
        }""")
        page.wait_for_timeout(300)
        require(page.locator('#modal-root [role="dialog"]').count()==1,
                "An interrupted decision displaced the Help dialog")
        require(page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).history.length===0"""),
                "A stale Pass callback voted behind a modal")
        page.keyboard.press("Escape")
        require(page.locator("#listening-card").get_attribute("aria-label")==old_id,
                "Help interruption failed to keep the same song")

        pass_button=page.locator('#listening-card [data-action="pass"]')
        pass_button.focus()
        page.keyboard.press("Enter")
        page.wait_for_function("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).history.length === 1""",
            timeout=TIMEOUT)
        page.wait_for_function("""() => document.activeElement?.dataset?.action === 'pass'""",
            timeout=TIMEOUT)
        require(page.locator("#listening-card").get_attribute("aria-label")!=old_id,
                "Passing did not advance to the next discovery")
        require(page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).favorites.length""")==0,
            "Pass must not add a favorite")

        undo=page.locator('#listening-card [data-action="undo"]')
        require(undo.is_enabled(),"Undo must become available after a choice")
        undo.focus()
        page.keyboard.press("Enter")
        page.wait_for_function("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).history.length === 0""",
            timeout=TIMEOUT)
        require(page.locator("#listening-card").get_attribute("aria-label")==old_id,
                "Undo did not restore the previous listening card")
        require(page.evaluate("document.activeElement?.id === 'main-content'"),
                "Undo returned focus to a now-disabled decision instead of named main area")

        keep=page.locator('#listening-card [data-action="like"]')
        keep.focus()
        page.keyboard.press("Enter")
        page.wait_for_function("""() => {
            const session=JSON.parse(localStorage.getItem('aftertone:session:v1'));
            return session?.history?.length===1 && session?.favorites?.length===1;
        }""",timeout=TIMEOUT)
        page.wait_for_function("""() => document.activeElement?.dataset?.action === 'like'""",
            timeout=TIMEOUT)
        require(page.evaluate("window.__choiceFocusDocument")=="no-reload",
                "Choice actions unexpectedly reloaded the application")
        # Taste Map journal is read-only and reports the same durable decision.
        page.locator('#main-nav [data-view="taste"]').click()
        require(page.locator('#journal-page-status').inner_text()=='Showing 1–1 of 1 decisions',
                "Listening journal did not show the saved decision")
        require(page.locator('.journal-entries li').count()==1 and
                'Kept' in page.locator('.journal-entries li').first.inner_text(),
                "Journal omitted the actual Keep")
        passed=page.locator('[data-action="journal-filter"][data-filter="pass"]')
        passed.focus()
        page.keyboard.press("Enter")
        require(page.locator('#journal-page-status').inner_text()=='No matching decisions yet.' and
                page.locator('.journal-entries li').count()==0,
                "Pass filter did not isolate recorded passes")
        require(page.evaluate("""() => document.activeElement?.dataset?.filter==='pass' &&
            document.activeElement.getAttribute('aria-pressed')==='true'"""),
            "Journal filter lost keyboard focus")
        page.locator('[data-action="journal-filter"][data-filter="all"]').click()
        require(page.locator('.journal-entries li').count()==1,
                "Clearing journal filter lost recorded history")
        before = page.evaluate("localStorage.getItem('aftertone:session:v1')")
        require(page.locator('#discovery-profile-heading').count()==1,
                'Discovery profile is missing')
        for target in ["sound-dna-heading","discovery-profile-heading","discovery-atlas-heading","achievement-heading","missions-heading","recap-heading",
                       "taste-evolution-heading","discovery-trails-heading","journal-heading"]:
            nav=page.locator(f'.taste-navigator [data-target="{target}"]')
            nav.focus()
            page.keyboard.press("Enter")
            require(page.evaluate("document.activeElement?.id")==target,
                    f"Taste Map navigation failed to focus {target}")
        back=page.locator('.taste-section-return button').last
        back.focus()
        page.keyboard.press("Enter")
        require(page.evaluate("document.activeElement?.id")=="taste-nav-heading" and
                page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                "Taste Map return changed history or did not focus navigation")
        page.set_viewport_size({"width":320,"height":740})
        require(page.evaluate("""() => {
            const nav=document.querySelector('.taste-navigator');
            return nav.scrollWidth<=nav.clientWidth+2 &&
                   document.documentElement.scrollWidth<=innerWidth+2 &&
                   [...nav.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44);
        }"""), "Taste Map navigator overflows or has undersized touch targets at 320px")
        page.set_viewport_size({"width":1024,"height":800})

        require(page.locator('.mission-card').count()==4 and
                'No mission selected' in page.locator('#mission-status').inner_text(),
                'Missions did not start as optional goals')
        goal=page.locator('[data-action="mission-select"][data-value="five-choices"]')
        goal.focus()
        page.keyboard.press("Enter")
        require('Five discoveries · 1/5' in page.locator('#mission-status').inner_text() and
                goal.get_attribute("aria-pressed")=="true" and
                page.evaluate("document.activeElement?.dataset?.value")=="five-choices",
                'Mission selection lost progress or focus')
        today=page.locator('[data-action="mission-period"][data-value="today"]')
        today.focus()
        page.keyboard.press("Enter")
        require(today.get_attribute("aria-pressed")=="true" and
                page.evaluate("document.activeElement?.dataset?.value")=="today",
                'Mission period did not retain focus')
        # Changing a mission period rebuilds Taste Map, but an expanded
        # explanation belongs to the same view and should stay open.
        method=page.locator('.dna-method summary')
        method.focus()
        page.keyboard.press("Enter")
        require(page.locator('.dna-method').evaluate("(element) => element.open"),
                "Sound DNA explanation did not open")
        page.evaluate("""() => document.querySelector(
          '[data-action="mission-period"][data-value="7"]').click()""")
        require(page.locator('.dna-method').evaluate("(element) => element.open"),
                "Taste Map redraw collapsed the Sound DNA explanation")
        # Explicit period selection intentionally moves focus to the period.
        require(page.evaluate("document.activeElement?.dataset?.value")=="7",
                "Mission period action lost its intended focus")
        method.focus()
        page.keyboard.press("Enter")
        require(not page.locator('.dna-method').evaluate("(element) => element.open"),
                "Sound DNA explanation did not close")
        require('1/5' in page.locator('#mission-status').inner_text(),
                'Mission period round-trip changed retained choice evidence')
        page.locator('[data-action="mission-select"][data-value="none"]').click()
        require('No mission selected' in page.locator('#mission-status').inner_text() and
                page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                'Mission opt-out changed saved data')
        require(page.locator('#sound-dna-heading').count()==1 and
                '1 distinct recorded choice.' in page.locator('#sound-dna-status').inner_text() and
                'Small sample' in page.locator('#sound-dna-status').inner_text(),
                'Sound DNA did not reflect the retained Keep with sample disclosure')
        method=page.locator('.dna-method summary')
        method.focus()
        page.keyboard.press("Enter")
        require(page.locator('.dna-method').evaluate("(element) => element.open"),
                'Sound DNA calculation explanation did not expand by keyboard')
        page.keyboard.press("Enter")
        require(not page.locator('.dna-method').evaluate("(element) => element.open") and
                page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                'Sound DNA browsing changed saved progress or lost native interaction')

        negative=page.locator('[data-action="profile-direction"][data-value="negative"]')
        negative.focus()
        page.keyboard.press("Enter")
        require(page.locator('.profile-signal').count()==0,
                'A single Keep created negative preference evidence')
        require(page.evaluate("document.activeElement?.dataset?.value")=="negative",
                'Profile filters lost keyboard focus')
        page.locator('[data-action="profile-direction"][data-value="all"]').click()
        require(page.locator('.profile-signal').count()==1,
                'Profile did not show the actual artist signal')
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                'Profile browsing changed progress')
        require(page.locator('[data-achievement-id="first-choice"]').count()==1,
                'First real decision did not unlock the milestone')
        earned=page.locator('[data-action="achievement-filter"][data-filter="earned"]')
        earned.focus()
        page.keyboard.press("Enter")
        require(page.locator('.achievement-card').count()==1 and
                page.locator('.achievement-card.is-earned').count()==1,
                'Achievement filter did not show only reached milestones')
        require(page.evaluate("document.activeElement?.dataset?.filter")=="earned",
                'Achievement filtering lost focus')
        page.locator('[data-action="achievement-filter"][data-filter="all"]').click()
        require(page.locator('.achievement-card').count()==19,
                'Achievement cabinet lost milestones')
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                'Achievement browsing changed saved progress')
        trail=page.locator('.discovery-trail')
        require(trail.count()==1 and "1 retained choice" in page.locator('#discovery-trails-status').inner_text(),
                'Discovery Trails did not reflect the retained choice')
        trail.locator('summary').focus()
        page.keyboard.press("Enter")
        require(trail.evaluate("(element) => element.open") and
                trail.locator('.discovery-trail-entries li').count()==1,
                'Discovery Trail did not expand by keyboard')
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                'Discovery Trail browsing changed saved progress')
        page.keyboard.press("Enter")
        require(not trail.evaluate("(element) => element.open"),
                'Discovery Trail did not collapse by keyboard')
        trail.locator('summary').focus()
        page.keyboard.press("Enter")
        drill=trail.locator('[data-action="trail-journal"]')
        date=drill.get_attribute("data-date")
        path=drill.get_attribute("data-path")
        drill.focus()
        page.keyboard.press("Enter")
        require(date in page.locator('#journal-date-scope').inner_text() and
                page.locator('[data-action="journal-path"][aria-pressed="true"]').get_attribute("data-path")==path and
                page.locator('.journal-entries li').count()==1 and
                page.evaluate("document.activeElement?.id")=="journal-page-status",
                "Trail drilldown did not apply UTC date and path or preserve focus")
        page.locator('[data-action="journal-date-clear"]').click()
        require(page.locator('#journal-date-scope').count()==0 and
                page.locator('[data-action="journal-path"][aria-pressed="true"]').get_attribute("data-path")==path,
                "Clear date unexpectedly reset the path filter")
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                "Trail date drilldown changed saved data")

        journal_path = page.locator('[data-action="journal-path"]:not([data-path="all"])').first
        journal_path.focus()
        page.keyboard.press("Enter")
        require(page.locator('[data-action="journal-path"][aria-pressed="true"]').get_attribute("data-path") != "all",
                "Journal path did not change its own filter")
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')") == before,
                "Journal path changed discovery preferences or history")
        week=page.locator('[data-action="recap-period"][data-period="7"]')
        week.focus()
        page.keyboard.press("Enter")
        require(page.locator('[data-action="recap-period"][data-period="7"]').get_attribute("aria-pressed")=="true",
                "Recap range did not switch")
        require(page.locator('.recap-day').count()==7 and page.locator('.listening-recap .recap-data tbody tr').count()==7,
                "Recap activity chart/table did not change together")
        require(page.evaluate("document.activeElement?.dataset?.period")=="7",
                "Recap date selection lost keyboard focus")
        require(page.locator('[aria-labelledby="taste-evolution-heading"]').get_attribute("data-days")=="7",
                "Taste Evolution did not follow the selected recap period")
        require(page.locator('.taste-evolution-table tbody tr').count()==2 and
                "Record choices in both periods" in page.locator('#taste-evolution-summary').inner_text(),
                "Taste Evolution did not disclose missing comparison evidence")
        require(page.locator('#evolution-artists-heading').count()==1 and
                "Identify artists in both periods" in page.locator('[aria-labelledby="evolution-artists-heading"]').inner_text(),
                "Taste Evolution invented artist overlap without previous evidence")
        require(page.locator('#evolution-genres-heading').count()==1 and
                "Genre details available" in page.locator('[aria-labelledby="evolution-genres-heading"]').inner_text(),
                "Taste Evolution omitted genre coverage")


        page.locator('[data-action="recap-period"][data-period="all"]').click()
        page.locator('[data-action="recap-artist"]').first.click()
        require(page.locator('#journal-search').input_value() != "" and
                page.locator('.journal-entries li').count()==1,
                "Recap artist drill-down did not find the journal decision")
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')") == before,
                "Recap interactions changed saved progress")
        require(page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
            return s.history.length===1 && s.favorites.length===1 && !!s.history[0].title;
        }"""),"Journal browsing changed decisions or failed to retain title metadata")
        # Mission progress must follow the existing reversible choice state.
        page.locator('[data-action="mission-select"][data-value="five-choices"]').click()
        page.locator('.discovery-missions [data-view="discover"]').click()
        require('1/5' in page.locator('#active-mission-status').inner_text(),
                'Selected goal did not follow the listener into discovery')
        page.locator('.mission-context [data-action="open-missions"]').focus()
        page.keyboard.press("Enter")
        require(page.evaluate("document.activeElement?.id")=="missions-heading",
                'Change goal did not focus the missions heading')
        # Change goal navigates to the same selected mission. Re-selecting
        # it must be idempotent, not an accidental clear on repeated activation.
        selected=page.locator('[data-action="mission-select"][data-value="five-choices"]')
        require(selected.get_attribute("aria-pressed")=="true",
                "Change goal unexpectedly cleared the active mission")
        selected.focus()
        page.keyboard.press("Enter")
        require(selected.get_attribute("aria-pressed")=="true",
                "Repeated selection unexpectedly deselected the active mission")
        # Retain the real pointer click regression from the Firefox failure.
        # Assert destination and selection before attempting keyboard focus.
        page.locator('.discovery-missions [data-view="discover"]').click()
        page.locator('#active-mission-status').wait_for(state="visible",timeout=TIMEOUT)
        require('1/5' in page.locator('#active-mission-status').inner_text(),
                "Returning to Discovery lost selected mission progress")
        page.locator('.mission-context [data-action="mission-dismiss"]').focus()
        page.keyboard.press("Enter")
        require(page.locator('#active-mission-status').count()==0 and
                page.evaluate("document.activeElement?.dataset?.action")=="open-missions" and
                page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                'Clear goal changed progress or failed to restore focus')
        page.locator('.mission-context [data-action="open-missions"]').click()
        page.locator('[data-action="mission-select"][data-value="five-choices"]').click()
        page.locator('.discovery-missions [data-view="discover"]').click()
        page.locator('#listening-card [data-action="undo"]').click()
        page.wait_for_function("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).history.length===0""",timeout=TIMEOUT)
        require('0/5' in page.locator('#active-mission-status').inner_text(),
                'Discovery mission context did not update after Undo')
        page.locator('#main-nav [data-view="taste"]').click()
        require('Five discoveries · 0/5' in page.locator('#mission-status').inner_text() and
                page.locator('[data-mission-id="five-choices"] progress').get_attribute("value")=="0",
                'Undo did not reverse mission progress or preserve tab-only goal')
        page.locator('[data-action="mission-select"][data-value="none"]').click()
        require(not errors, "Browser exception during keyboard decision flow: "+"; ".join(errors))
        print(f"PASS {label}: Pass/Undo/Keep preserve keyboard context without reload")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_deezer_preview_quota_recovery(browser, base):
    """A 429 metadata error needs a useful, reversible player message."""
    context=browser.new_context(viewport={"width":1024,"height":800},
                                service_workers="block")
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    state={"limited":True,"metadata":0}
    errors=[]

    def preview_quota_fixture(route):
        parsed=urlsplit(route.request.url)
        if parsed.path.startswith("/track/"):
            state["metadata"]+=1
            if state["limited"]:
                callback=parse_qs(parsed.query).get("callback",[""])[0]
                require(re.fullmatch(r"__aftertoneDeezer_\d+",callback),
                        "Blocked unexpected provider JSONP callback")
                body={"error":{"code":429,"message":"Synthetic preview quota reached"}}
                route.fulfill(status=200,content_type="application/javascript",
                              body=f"window[{json.dumps(callback)}]({json.dumps(body)});")
                return
        return mock_deezer(route)

    context.route("https://api.deezer.com/**",preview_quota_fixture)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"preview-quota-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        before=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {favorites:s.favorites||[],history:s.history||[]};
        }""")
        original=page.locator("#listening-card").get_attribute("aria-label")
        page.locator("#stage-play").click()
        recovery=page.locator("#preview-recovery")
        recovery.wait_for(state="visible",timeout=TIMEOUT)
        require("temporarily limiting requests" in recovery.inner_text() and
                "Wait a moment before Retry Preview" in recovery.inner_text(),
                "Rate-limited Deezer preview lost its actionable recovery explanation")
        require("Deezer requests limited" in page.locator("#audio-status").inner_text(),
                "The playback status must distinguish quota errors from broken audio")
        require(state["metadata"]>=1,"Provider was never asked for preview metadata")

        state["limited"]=False
        prev=state["metadata"]
        page.get_by_role("button",name="Retry Preview",exact=True).click()
        recovery.wait_for(state="visible",timeout=TIMEOUT)
        require(state["metadata"]>prev,
                "Retry did not request a fresh preview link after provider recovery")
        require("temporarily limiting requests" not in recovery.inner_text(),
                "An older rate limit warning persisted after the retry failed for a CDN issue")
        require("This Deezer preview is unavailable" in recovery.inner_text(),
                "Ordinary CDN failure did not restore normal recovery help")
        require(page.locator("#listening-card").get_attribute("aria-label")==original,
                "Retry unexpectedly advanced the listening card")
        after=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {favorites:s.favorites||[],history:s.history||[]};
        }""")
        require(before==after,"Quota/retry silently added a favorite or listening vote")
        require(not errors,"Browser exceptions during preview quota recovery: "+"; ".join(errors))
        print(f"PASS {label}: quota help, retry, ordinary CDN error, no false votes")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_deezer_preview_on_demand(browser, base):
    """Viewing tracks or browsing sections must not spend short-lived Deezer links."""
    context=browser.new_context(viewport={"width":1024,"height":800},
                                service_workers="block")
    origin=urlsplit(base).netloc
    counts={"preview":0}
    errors=[]
    context.route("**/*",lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    def track_metadata(route):
        if urlsplit(route.request.url).path.startswith("/track/"):
            counts["preview"]+=1
        return mock_deezer(route)
    context.route("https://api.deezer.com/**",track_metadata)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"on-demand-preview-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        require(counts["preview"]==0,
                "Merely loading the discovery card fetched Deezer preview metadata")
        for section in ("collection","duels","discover"):
            page.locator(f'#main-nav button[data-view="{section}"]').click()
            require(counts["preview"]==0,
                    f"Navigating to {section} triggered unrequested Deezer preview metadata")
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        saved_before=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {favorites:s.favorites||[],history:s.history||[]};
        }""")
        page.locator("#stage-play").click()
        page.locator("#preview-recovery").wait_for(state="visible",timeout=TIMEOUT)
        require(counts["preview"]>=1,
                "Explicit Play did not request the current track's Deezer preview metadata")
        saved_after=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {favorites:s.favorites||[],history:s.history||[]};
        }""")
        require(saved_after==saved_before,
                "Playing a blocked preview must not alter favorites or choice history")
        require(not errors,"Browser exceptions during on-demand preview: "+"; ".join(errors))
        print(f"PASS {label}: no speculative metadata, Play resolves on demand, no votes")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_safe_music_shortcuts(browser, base):
    """Modified/repeated key presses must never create a Keep/Pass or start audio."""
    context=browser.new_context(viewport={"width":1024,"height":800},
                                service_workers="block")
    origin=urlsplit(base).netloc
    requests={"track":0}
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    def counted_deezer(route):
        if urlsplit(route.request.url).path.startswith("/track/"):
            requests["track"]+=1
        return mock_deezer(route)
    context.route("https://api.deezer.com/**",counted_deezer)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"safe-shortcuts-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        page.locator("#main-content").focus()
        initial=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
            return {blind:s.blind,history:s.history,favorites:s.favorites};
        }""")
        # Use real DOM keyboard events so this checks AFTERTONE's window
        # handler, not whether a browser/OS happens to intercept Ctrl+B.
        page.evaluate("""() => {
            const guarded=[
                {key:'b',code:'KeyB',ctrlKey:true},
                {key:'b',code:'KeyB',metaKey:true},
                {key:'b',code:'KeyB',altKey:true},
                {key:'B',code:'KeyB',shiftKey:true},
                {key:'b',code:'KeyB',repeat:true},
                {key:'ArrowLeft',code:'ArrowLeft',shiftKey:true},
                {key:'ArrowRight',code:'ArrowRight',ctrlKey:true},
                {key:'ArrowRight',code:'ArrowRight',repeat:true},
                {key:' ',code:'Space',repeat:true},
                {key:' ',code:'Space',ctrlKey:true},
                {key:'b',code:'KeyB',isComposing:true}
            ];
            for (const item of guarded)
                window.dispatchEvent(new KeyboardEvent('keydown',
                    {bubbles:true,cancelable:true,...item}));
            const prevented=new KeyboardEvent('keydown',
                {key:'b',code:'KeyB',bubbles:true,cancelable:true});
            prevented.preventDefault();
            window.dispatchEvent(prevented);
        }""")
        page.wait_for_timeout(150)
        after=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
            return {blind:s.blind,history:s.history,favorites:s.favorites};
        }""")
        require(after==initial,"Modified/repeated shortcuts changed listening history or blind mode")
        require(requests["track"]==0,
                "A held/modified Space shortcut unexpectedly requested preview playback")

        # Ordinary unmodified shortcuts must still behave normally.
        page.keyboard.press("b")
        require(page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).blind""")!=initial["blind"],
            "Plain B no longer toggles blind mode")
        page.keyboard.press("b")
        require(page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).blind""")==initial["blind"],
            "Plain B did not toggle blind mode back")
        page.keyboard.press("ArrowLeft")
        page.wait_for_function("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).history.length === 1""",
            timeout=TIMEOUT)
        require(page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).history[0].action""")=="pass",
            "Plain left arrow no longer Passes a track")
        page.locator("#main-content").focus()
        page.evaluate("""() => window.dispatchEvent(new KeyboardEvent(
            'keydown',{key:'ArrowLeft',code:'ArrowLeft',repeat:true,
                      bubbles:true,cancelable:true}))""")
        page.wait_for_timeout(260)
        require(page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).history.length""")==1,
            "Holding an arrow rated a second song without another deliberate press")
        require(not errors,"Browser exceptions during shortcut test: "+"; ".join(errors))
        print(f"PASS {label}: modified and held keys ignored, normal B/Pass still work")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_search_draft_survives_rerenders(browser, base):
    """Keep an unfinished search, input focus and caret through app rerenders."""
    context=browser.new_context(viewport={"width":1024,"height":800},
                                service_workers="block")
    origin=urlsplit(base).netloc
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"search-draft-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        field=page.locator("#music-search")
        require(field.is_visible(),"Music search was not available")
        original=page.locator("#listening-card").get_attribute("aria-label")
        draft='An & "Unsubmitted" Artist'
        field.fill(draft)
        field.evaluate("(el) => el.setSelectionRange(3,9,'forward')")
        # A user is still editing search when a separate app event rerenders
        # the listening room. Programmatic click deliberately leaves the input
        # focused, just as a background catalog refresh does.
        page.evaluate("""() => document.querySelector(
            '#main-content [data-action="toggle-blind"]').click()""")
        result=page.evaluate("""() => {
            const el=document.querySelector('#music-search');
            return {value:el?.value,focused:document.activeElement===el,
                    start:el?.selectionStart,end:el?.selectionEnd,
                    direction:el?.selectionDirection,
                    path:document.querySelector('.path-explainer')?.textContent};
        }""")
        require(result["value"]==draft,
                "An app rerender erased an unsubmitted artist search")
        require(result["focused"] and result["start"]==3 and result["end"]==9 and
                result["direction"]=="forward",
                "Rerender lost focused search's caret/selection")
        require("You are searching manually" not in result["path"],
                "The unsubmitted draft unexpectedly changed the active discovery query")
        require(page.locator("#listening-card").get_attribute("aria-label")==original or
                page.locator("#listening-card").get_attribute("aria-label").startswith("Blind listening."),
                "Typing into search unexpectedly changed the discovery card")

        # Navigation may intentionally move focus, but must retain the draft.
        page.locator('#main-nav button[data-view="collection"]').click()
        page.locator('#main-nav button[data-view="discover"]').click()
        field=page.locator("#music-search")
        require(field.input_value()==draft,
                "Switching away and back erased an unsubmitted search")
        field.press("Enter")
        page.wait_for_function("""() =>
            document.querySelector('.path-explainer')?.textContent
                .includes('You are searching manually')""",timeout=TIMEOUT)
        require(field.input_value()==draft,
                "Submitting the preserved search discarded its query")
        require(not errors,"Search draft browser exception: "+"; ".join(errors))
        print(f"PASS {label}: draft, caret, focus, navigation and submit")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()


def check_collection_search_recovery(browser, base):
    """Collection filters must give keyboard users a direct and safe way back."""
    context=browser.new_context(viewport={"width":1024,"height":800},
                                service_workers="block")
    origin=urlsplit(base).netloc
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"collection-search-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        page.locator('#listening-card [data-action="like"]').click()
        page.wait_for_function("""() => {
            const data=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return data.favorites?.length===1;
        }""",timeout=TIMEOUT)
        page.evaluate("window.__collectionFilterProbe='same-document'")
        page.locator('#main-nav button[data-view="collection"]').click()
        field=page.locator("#collection-search")
        field.wait_for(state="visible",timeout=TIMEOUT)
        field.fill("NoSuchSavedArtistXYZ")
        page.get_by_role("heading",name="No Matches.").wait_for(state="visible",timeout=TIMEOUT)
        require("Showing 0 of 1 saved song" in page.locator(".collection-match-count").inner_text(),
                "Empty collection filtering did not show an accurate match count")
        clear=page.get_by_role("button",name="Show All Saved Songs",exact=True)
        clear.focus()
        page.keyboard.press("Enter")
        require(page.evaluate("document.activeElement?.id === 'collection-search'"),
                "Clearing an empty collection filter failed to return focus to search")
        require(page.locator("#collection-search").input_value()=="",
                "Clear Search did not reset the saved-music filter")
        require(page.locator(".collection-grid .track-tile").count()==1,
                "Clearing an empty filter did not restore the saved song")

        field=page.locator("#collection-search")
        field.fill("Fixture")
        require("Showing 1 of 1 saved song" in page.locator(".collection-match-count").inner_text(),
                "Filtered collection count was incorrect")
        sort=page.locator("#sort-select")
        sort.focus()
        sort.select_option("artist")
        require(page.evaluate("document.activeElement?.id === 'sort-select'"),
                "Changing Collection sort stranded keyboard focus on the old dropdown")
        require(page.locator("#sort-select").input_value()=="artist",
                "Collection sort choice was not preserved after rerender")
        require(page.locator(".collection-grid .track-tile").count()==1,
                "Sorting unexpectedly removed a saved song")
        require(page.evaluate("window.__collectionFilterProbe")=="same-document",
                "Collection search or sorting triggered an unexpected page reload")
        require(page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).favorites.length""")==1,
            "Collection search changed the user's saved favorites")
        before=page.evaluate("localStorage.getItem('aftertone:session:v1')")
        artist=page.locator('.track-tile .tile-body > p').first.inner_text()
        link=page.locator('.track-tile [data-action="saved-artist-search"]').first
        link.focus()
        page.keyboard.press("Enter")
        require(page.locator('#music-search').input_value()==artist and
                page.evaluate("document.activeElement?.id")=="music-search",
                "Saved artist shortcut did not prepare an editable focused search")
        require(page.locator('#stage-play').get_attribute("aria-label")=="Play preview" and
                page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                "Saved artist shortcut started audio or changed saved state")
        page.locator('#music-search').fill("Fixture")
        page.locator('#music-search').press("Enter")
        page.wait_for_function("""() => document.querySelector('#music-search')?.value==='Fixture'""",timeout=TIMEOUT)
        page.locator('#main-nav [data-view="collection"]').click()
        require(page.locator('#collection-search').input_value()=="Fixture" and
                page.locator('#sort-select').input_value()=="artist" and
                page.locator('.collection-grid .track-tile').count()==1,
                "Artist search shortcut lost collection browsing state")
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                "Artist search navigation changed saved progress")
        require(not errors,"Collection filter browser exception: "+"; ".join(errors))
        print(f"PASS {label}: empty search recovery, counts, sort focus, no lost favorites")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()




def check_large_collection_pagination(browser, base):
    """123 fictional saved songs render in bounded, navigable pages on phones.

    Verify full-data exports and Undo remain intact across pages. No real
    music/provider endpoints or commercial audio are involved.
    """
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                accept_downloads=True,service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"large-collection-pagination-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.evaluate("""() => {
          const key='aftertone:session:v1';
          const state=JSON.parse(localStorage.getItem(key));
          const tracks=Array.from({length:123},(_,i)=>({
            id:'deezer:'+(8100001+i),source:'deezer',
            title:'Fixture Melody '+String(i+1).padStart(3,'0'),
            artist:'Fixture Artist '+String(i%5+1),
            genre:i%2?'rock':'pop',artwork:null,mood:'Warm',
          }));
          state.favorites=tracks.map(t=>t.id);
          state.savedTracks=tracks;
          localStorage.setItem(key,JSON.stringify(state));
        }""")
        page.reload(wait_until="load",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        grid=page.locator('.collection-grid .track-tile')
        require(grid.count()==40,'Collection rendered more than one 40-song page')
        require('Songs 1–40 of 123' in page.locator('#collection-page-status').inner_text(),
                'Page 1 count is incorrect')
        require(page.evaluate("document.documentElement.scrollWidth <= innerWidth+2"),
                'Collection paging introduced horizontal overflow on a phone')
        before=page.evaluate("""() => {
          const saved=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return {favorites:saved.favorites,history:saved.history,
            savedTracks:saved.savedTracks};
        }""")
        top=page.locator('.collection-paging').first
        top.locator('[data-action="collection-page"][data-page="2"]').focus()
        page.keyboard.press("Enter")
        require(grid.count()==40,'Second page rendered an unbounded grid')
        require('Songs 41–80 of 123' in page.locator('#collection-page-status').inner_text(),
                'Next-page navigation lost the page range')
        require(page.evaluate("document.activeElement?.id==='collection-page-status'"),
                'Page navigation did not move keyboard focus to new results')
        page.locator('#collection-page-select').select_option('4')
        require(grid.count()==3,'Last page should contain the remaining three tracks')
        require('Songs 121–123 of 123' in page.locator('#collection-page-status').inner_text(),
                'Direct page selection did not jump to final page')
        require(page.locator('[data-preview="deezer:8100001"]').count()==1,
                'Last page lost the oldest saved track')
        require(page.evaluate("document.activeElement?.id==='collection-page-status'"),
                'Page select did not announce new page results')

        # Export must include all 123 songs, not just the three visible ones.
        with page.expect_download(timeout=TIMEOUT) as download_info:
            page.locator('[data-action="export-csv"]').click()
        exported=Path(download_info.value.path()).read_text(encoding='utf-8')
        require(exported.count('Fixture Melody')==123,
                'CSV export incorrectly limited saved songs to current page')
        require(page.evaluate("""() => {
          const saved=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return saved.favorites.length;
        }""")==123,'Paging/export dropped saved favorites')

        page.locator('#collection-search').fill('Fixture Melody 001')
        require(grid.count()==1,'Global search omitted song on an older page')
        require('Showing 1 of 123' in page.locator('.collection-match-count').inner_text(),
                'Search count was scoped to the current page')
        require(page.locator('#collection-page-select').count()==0,
                'A one-result search left an invalid page selector')
        page.locator('[data-action="clear-collection-search"]').click()
        require(grid.count()==40,'Clear Search failed to reset paging')
        page.locator('#collection-page-select').select_option('4')
        # Removing a song preserves Undo and does not impact unrelated votes.
        page.locator('[data-action="remove-favorite"]').first.click()
        require(grid.count()==2,'Removing a saved song did not refresh page length')
        undo=page.locator('[data-action="undo-remove-favorite"]')
        require(undo.count()==1,'Undo was lost on paginated Collection')
        undo.click()
        require(grid.count()==3,'Undo did not restore the removed saved song')
        after=page.evaluate("""() => {
          const saved=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return {favorites:saved.favorites,history:saved.history,
            savedTracks:saved.savedTracks};
        }""")
        require(after['favorites']==before['favorites'],
                'Remove and Undo changed the original saved order')
        require(after['history']==before['history'],
                'Paging or Undo inserted an unrequested listening choice')
        # Personal playlist edits are independent of the saved Collection.
        page.locator('#personal-playlist-name').fill('Road Trip')
        page.locator('#personal-playlist-create button[type="submit"]').click()
        require(page.locator('#personal-playlist-select').input_value().startswith('pl-'),
                'New playlist was not selected')
        page.locator('[data-action="personal-playlist-toggle"]').first.click()
        page.locator('[data-action="personal-playlist-toggle"]').nth(1).click()
        require(page.locator('.personal-playlist-rows li').count()==2,
                'Playlist did not retain both songs')
        original_ids=page.evaluate("JSON.parse(localStorage.getItem('aftertone:session:v1')).personalPlaylists[0].trackIds")
        page.locator('[data-action="personal-playlist-move"][data-direction="-1"]').nth(1).click()
        require(page.evaluate("JSON.parse(localStorage.getItem('aftertone:session:v1')).personalPlaylists[0].trackIds")==original_ids[::-1],
                'Playlist order was not saved')
        page.locator('#personal-playlist-rename-name').fill('Night Drive')
        page.locator('#personal-playlist-rename button[type="submit"]').click()
        require(page.locator('#personal-playlist-rename-name').input_value()=='Night Drive',
                'Playlist rename failed')
        require(page.evaluate("document.documentElement.scrollWidth <= innerWidth+2"),
                'Playlist editor introduced horizontal overflow')
        page.reload(wait_until="load",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        page.locator('#personal-playlist-select').select_option(index=1)
        require(page.locator('#personal-playlist-rename-name').input_value()=='Night Drive' and
                page.locator('.personal-playlist-rows li').count()==2,
                'Playlist did not survive reload')
        require(page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return {favorites:s.favorites,history:s.history};
        }""")=={'favorites':before['favorites'],'history':before['history']},
                'Playlist editing changed saved songs or votes')
        page.locator('[data-action="personal-playlist-copy"]').click()
        require(page.locator('#personal-playlist-rename-name').input_value()=='Night Drive (copy)',
                'Playlist duplication failed')
        page.locator('#collection-search').fill('')
        page.on("dialog",lambda dialog:dialog.accept())
        page.locator('[data-action="personal-playlist-bulk"]').click()
        require(page.locator('.personal-playlist-rows li').count()==20,
                'Bulk addition did not fill the bounded playlist page')
        copied=page.evaluate("JSON.parse(localStorage.getItem('aftertone:session:v1')).personalPlaylists[1].trackIds")
        require(len(copied)==123,'Bulk addition did not include all Collection pages')
        page.locator('[data-action="personal-playlist-reorder"][data-order="reverse"]').click()
        require(page.evaluate("JSON.parse(localStorage.getItem('aftertone:session:v1')).personalPlaylists[1].trackIds")==copied[::-1],
                'Whole-playlist reverse did not persist')
        require(page.evaluate("JSON.parse(localStorage.getItem('aftertone:session:v1')).personalPlaylists[0].trackIds")==original_ids[::-1],
                'Duplicate editing changed the original playlist')
        require(not errors,'Paginated Collection browser errors: '+'; '.join(errors))
        print(f"PASS {label}: 123 saved songs, 40-card pages, full export, focus, search, Undo")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_session_write_failure_rollbacks(browser, base):
    """Silent and throwing session writes must not create false Keep/Pass or Undo."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"session-write-durability-{browser.browser_type.name}"
    def snapshot():
        return page.evaluate("""() => {
          const value=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return {history:value.history, favorites:value.favorites,
            savedTracks:value.savedTracks};
        }""")
    def set_block(mode):
        page.evaluate("(mode)=>{window.__blockSessionWrites=mode;}",mode)
    def assert_blocked():
        page.wait_for_function("""() =>
          document.querySelector('#toast')?.textContent
            ?.includes('NOT saved')
        """,timeout=TIMEOUT)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.evaluate("""() => {
          const original=Storage.prototype.setItem;
          window.__blockSessionWrites=null;
          Storage.prototype.setItem=function(key,value){
            if(key==='aftertone:session:v1' && window.__blockSessionWrites){
              if(window.__blockSessionWrites==='throw')
                throw new DOMException('Fixture quota exhausted','QuotaExceededError');
              return; // Simulate a storage wrapper silently discarding writes.
            }
            return original.call(this,key,value);
          };
        }""")
        initial=snapshot()
        original_track=page.locator('#listening-card').get_attribute('aria-label')
        set_block('ignore')
        page.locator('#listening-card [data-action="like"]').click()
        assert_blocked()
        require(snapshot()==initial,'A silently ignored Keep altered persisted choices')
        require(page.locator('#listening-card').get_attribute('aria-label')==original_track,
                'A failed Keep advanced to an unheard track')
        require(page.locator('#listening-card [data-action="like"]').count()==1,
                'Failed Keep lost the retry control')
        set_block(None)
        page.locator('#listening-card [data-action="like"]').click()
        page.wait_for_function("""() =>
          JSON.parse(localStorage.getItem('aftertone:session:v1')).favorites.length===1
        """,timeout=TIMEOUT)
        liked=snapshot()
        require(len(liked["history"])==1,'Retry Keep did not record exactly one decision')

        page.locator('#main-nav button[data-view="collection"]').click()
        require(page.locator('.collection-grid .track-tile').count()==1,
                'Successfully saved favorite was missing from Collection')
        set_block('throw')
        page.locator('.collection-grid [data-action="remove-favorite"]').first.click()
        assert_blocked()
        require(snapshot()==liked,'Thrown browser quota error removed saved data')
        require(page.locator('.collection-grid .track-tile').count()==1,
                'Failed removal still changed the visible Collection')
        require(page.locator('[data-action="undo-remove-favorite"]').count()==0,
                'Failed removal created a misleading Undo action')

        set_block(None)
        page.locator('.collection-grid [data-action="remove-favorite"]').first.click()
        page.wait_for_function("""() =>
          JSON.parse(localStorage.getItem('aftertone:session:v1')).favorites.length===0
        """,timeout=TIMEOUT)
        require(page.locator('[data-action="undo-remove-favorite"]').count()==1,
                'Successful remove did not offer Undo')
        set_block('ignore')
        page.locator('[data-action="undo-remove-favorite"]').click()
        assert_blocked()
        require(snapshot()["favorites"]==[],'Silent storage failure performed a false Undo')
        require(page.locator('[data-action="undo-remove-favorite"]').count()==1,
                'Failed Undo cannot be retried')
        set_block(None)
        page.locator('[data-action="undo-remove-favorite"]').click()
        page.wait_for_function("""() =>
          JSON.parse(localStorage.getItem('aftertone:session:v1')).favorites.length===1
        """,timeout=TIMEOUT)
        require(snapshot()==liked,'Remove and Undo failed to restore original data')

        page.locator('#main-nav button[data-view="discover"]').click()
        set_block('ignore')
        page.locator('#listening-card [data-action="undo"]').click()
        assert_blocked()
        require(snapshot()==liked,'Failed listening Undo corrupted the last decision')
        set_block(None)
        page.locator('#listening-card [data-action="undo"]').click()
        page.wait_for_function("""() =>
          JSON.parse(localStorage.getItem('aftertone:session:v1')).history.length===0
        """,timeout=TIMEOUT)
        require(snapshot()["favorites"]==[],'Successful listening Undo retained a phantom favorite')
        require(not errors,'Session persistence browser errors: '+'; '.join(errors))
        print(f"PASS {label}: silent Keep, thrown Remove, failed Undo, recovery, no false votes")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_collection_genre_mood_filters(browser, base):
    """Saved-song facets operate globally and never change the actual collection."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                accept_downloads=True,service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"collection-facets-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator('#listening-card').wait_for(state='visible',timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.evaluate("""() => {
          const key='aftertone:session:v1';
          const state=JSON.parse(localStorage.getItem(key));
          const tracks=Array.from({length:123},(_,i)=>({
            id:'deezer:'+(8600001+i),source:'deezer',
            title:'Fixture Song '+String(i+1).padStart(3,'0'),
            artist:'Fixture Artist '+(i%7+1),
            genre:i%2?'rock':'pop',
            mood:['Warm','Dreamy','Reflective'][i%3],
            artwork:null,
          }));
          state.favorites=tracks.map(t=>t.id);
          state.savedTracks=tracks;
          state.history=[{id:tracks[0].id,action:'like',
            artist:tracks[0].artist,genre:'pop',mood:'Bright',
            recognized:true,at:1720000000000}];
          localStorage.setItem(key,JSON.stringify(state));
        }""")
        page.reload(wait_until="load",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        grid=page.locator('.collection-grid .track-tile')
        require(grid.count()==40,'Initial Collection grid exceeded 40 songs')
        require(page.locator('.collection-insights-metrics > div').count()==4,
                'Missing saved-library overview metrics')
        require('123' in page.locator('.collection-insights-metrics').inner_text(),
                'Overview totals must include all 123 saved songs')
        quick=page.locator('[data-action="collection-quick-filter"][data-filter-kind="genre"][data-filter-value="rock"]')
        quick.focus()
        quick.click()
        require(page.locator('#collection-genre').input_value()=='rock',
                'Quick genre shortcut failed to filter the full library')
        require(page.locator('.collection-grid .track-tile').count()==40,
                'Quick facet filter exceeded bounded Collection page size')
        require(page.locator('[data-action="collection-quick-filter"][data-filter-kind="genre"][data-filter-value="rock"]').get_attribute('aria-pressed')=='true',
                'Quick shortcut did not announce its active state')
        require(page.evaluate("document.activeElement?.dataset?.filterValue==='rock'"),
                'Keyboard focus was lost when the quick filter rebuilt')
        quick.click()
        require(page.locator('#collection-genre').input_value()=='all',
                'Clicking the active quick shortcut did not clear its facet')
        require(page.evaluate("document.activeElement?.dataset?.filterValue==='rock'"),
                'Keyboard focus was lost when unselecting the quick filter')
        # Repeated real pointer toggles exercise the original regression.
        for expected in ('rock','all','rock','all'):
            quick.click()
            require(page.locator('#collection-genre').input_value()==expected and
                    quick.get_attribute('aria-pressed')==str(expected=='rock').lower(),
                    'Repeated pointer shortcut activation did not toggle its facet')
        quick.focus()
        page.keyboard.press("Enter")
        require(page.locator('#collection-genre').input_value()=='rock',
                'Keyboard quick filter did not activate')
        page.keyboard.press("Enter")
        require(page.locator('#collection-genre').input_value()=='all',
                'Keyboard quick filter did not clear')
        require(page.locator('.collection-grid .track-tile').count()==40,
                'Quick filter reset did not return to full-library browsing')
        genre=page.locator('#collection-genre')
        mood=page.locator('#collection-mood')
        # Firefox reports innerText for <select> differently from Chromium.
        # Inspect actual option text to assert the entire selectable menu.
        genre_options=genre.locator('option').all_text_contents()
        mood_options=mood.locator('option').all_text_contents()
        require('rock (61)' in genre_options,
                f'Facet counts did not include older pages: {genre_options!r}')
        require('Dreamy (41)' in mood_options,
                f'Mood menu did not use the full library: {mood_options!r}')
        require('Bright (1)' in mood_options,
                f'Tune Lab mood was not reflected: {mood_options!r}')
        before=page.evaluate("localStorage.getItem('aftertone:session:v1')")
        genre.focus()
        genre.select_option('rock')
        require(page.evaluate("document.activeElement?.id==='collection-genre'"),
                'Genre selection did not return keyboard focus to the rebuilt menu')
        require(grid.count()==40,'Genre filtering did not retain bounded pages')
        require('Showing 61 of 123' in page.locator('.collection-match-count').inner_text(),
                'Genre result count was limited to current page')
        mood=page.locator('#collection-mood')
        mood.focus()
        mood.select_option('Dreamy')
        require(page.evaluate("document.activeElement?.id==='collection-mood'"),
                'Mood selection did not return keyboard focus to the rebuilt menu')
        require(grid.count()==21,'Combined genre and mood facets returned wrong songs')
        require('Showing 21 of 123' in page.locator('.collection-match-count').inner_text(),
                'Combined filter count was incorrect')
        require(page.locator('#collection-page-select').count()==0,
                'Narrowing to 21 songs retained an invalid paging select')
        require(page.evaluate("document.documentElement.scrollWidth <= innerWidth+2"),
                'Mobile Collection facets caused horizontal overflow')
        page.locator('#sort-select').select_option('title')
        require(grid.count()==21,'Sorting a filtered Collection lost its match set')
        require(page.locator('#collection-genre').input_value()=='rock' and
                page.locator('#collection-mood').input_value()=='Dreamy',
                'Sorting silently cleared the selected facets')
        # Export applies to the complete saved library, never just the filter.
        with page.expect_download(timeout=TIMEOUT) as download_info:
            page.locator('[data-action="export-csv"]').click()
        csv=Path(download_info.value.path()).read_text(encoding='utf-8')
        require(csv.count('Fixture Song')==123,
                'Filtered CSV incorrectly exported only visible songs')
        page.locator('#collection-genre').select_option('pop')
        page.locator('#collection-mood').select_option('Bright')
        require(grid.count()==1 and
                page.locator('[data-preview="deezer:8600001"]').count()==1,
                'Explicit Tune Lab mood did not override the track source mood')
        page.locator('#collection-genre').select_option('rock')
        require(page.get_by_role('heading',name='No Matches.').is_visible(),
                'Empty facet intersection did not show recovery guidance')
        page.get_by_role('button',name='Show All Saved Songs').click()
        require(page.locator('#collection-genre').input_value()=='all' and
                page.locator('#collection-mood').input_value()=='all',
                'Empty-state recovery did not reset all active facets')
        require(grid.count()==40,'Clear filters did not recover the full saved library')
        require(page.evaluate("document.activeElement?.id==='collection-search'"),
                'Filter recovery did not restore keyboard focus to Collection search')
        page.locator('#collection-search').fill('Fixture Song 002')
        require(grid.count()==1,'Search after facet reset found incorrect entries')
        page.locator('[data-action="clear-collection-search"]').click()
        require(grid.count()==40,'Search-only Clear action regressed after adding facets')
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                'Browse-only facets or exports unexpectedly rewrote saved progress')
        # Metadata from sources can vary only by case, whitespace or accents.
        # This second fixture checks cross-browser search/facets after a reload.
        page.evaluate("""() => {
          const key='aftertone:session:v1';
          const session=JSON.parse(localStorage.getItem(key));
          const tracks=[
            {id:'deezer:9700001',source:'deezer',title:'Fjörd Song',
              artist:'Björk',genre:' Rock ',mood:' Dreamy '},
            {id:'deezer:9700002',source:'deezer',title:'Second Song',
              artist:'Bjork',genre:'rock',mood:'dreamy'},
            {id:'deezer:9700003',source:'deezer',title:'Third Song',
              artist:'Other',genre:'ROCK',mood:'DREAMY'},
            {id:'deezer:9700004',source:'deezer',title:'Fourth Song',
              artist:'Other',genre:'pop',mood:'Fresh'},
            {id:'deezer:9700005',source:'deezer',title:'Fifth Song',
              artist:'Other',genre:'unknown',mood:'Warm'},
          ];
          session.favorites=tracks.map(t=>t.id);
          session.savedTracks=tracks;
          session.history=[
            {id:tracks[1].id,action:'like',mood:'  '},
            {id:tracks[2].id,action:'like',mood:'Fresh'},
          ];
          localStorage.setItem(key,JSON.stringify(session));
        }""")
        page.reload(wait_until="load",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        genre=page.locator('#collection-genre')
        mood=page.locator('#collection-mood')
        require('Rock (3)' in genre.locator('option').all_text_contents(),
                'Case and whitespace variants split the same genre')
        require('Dreamy (3)' in mood.locator('option').all_text_contents(),
                'Mismatched saved moods did not fall back to known catalog moods')
        snapshot=page.evaluate("localStorage.getItem('aftertone:session:v1')")
        genre.select_option('Rock')
        mood.select_option('Dreamy')
        require(page.locator('.collection-grid .track-tile').count()==3,
                'Case-insensitive genre/mood intersection lost saved songs')
        page.locator('#collection-search').fill('bjork')
        require(page.locator('.collection-grid .track-tile').count()==2,
                'Unaccented artist search failed to match accented spelling')
        page.locator('#collection-search').fill('FJORD')
        require(page.locator('.collection-grid .track-tile').count()==1,
                'Unaccented title search did not match an accented title')
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==snapshot,
                'Normalized browsing unexpectedly changed saved data')
        require(not errors,'Collection facet browser errors: '+'; '.join(errors))
        print(f"PASS {label}: full-library facets, mood overrides, responsive keyboard recovery and full CSV")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()


def check_collection_undo_remove(browser, base):
    """Removing the last favorite can be undone without creating a listening vote."""
    context=browser.new_context(viewport={"width":1024,"height":800},
                                service_workers="block")
    origin=urlsplit(base).netloc
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"collection-undo-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        page.locator('#listening-card [data-action="like"]').click()
        page.wait_for_function("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')||'{}').favorites?.length===1""",
            timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        first=page.locator('.collection-grid [data-action="remove-favorite"]').first
        first.wait_for(state="visible",timeout=TIMEOUT)
        original=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
            return {favorites:s.favorites,history:s.history,savedTracks:s.savedTracks};
        }""")
        page.evaluate("window.__collectionUndoDocument='same-document'")
        first.focus()
        page.keyboard.press("Enter")
        undo=page.get_by_role("button",name="Undo Remove",exact=True)
        undo.wait_for(state="visible",timeout=TIMEOUT)
        require(page.locator(".collection-removal-notice [role='status']").count()==1,
                "Removing a favorite did not present lasting, announced recovery guidance")
        require(page.evaluate("""() =>
            document.activeElement?.dataset?.action==='undo-remove-favorite'"""),
            "Removing a focused song stranded keyboard users on a detached control")
        require(page.get_by_role("heading",name="Nothing Saved Yet.").count()==1,
                "The removed final favorite remained in Collection")
        removed=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
            return {favorites:s.favorites,history:s.history,savedTracks:s.savedTracks};
        }""")
        require(removed["favorites"]==[],"Removing a favorite did not persist")
        require(removed["history"]==original["history"] and
                removed["savedTracks"]==original["savedTracks"],
                "Remove deleted listening choices or metadata needed for an undo")

        page.keyboard.press("Enter")
        require(page.locator("#collection-search").count()==1 and
                page.evaluate("document.activeElement?.id === 'collection-search'"),
                "Undo did not return focus to a safe Collection input")
        require(page.locator('.collection-grid .track-tile').count()==1,
                "Undo did not restore the saved song to Collection")
        require(undo.count()==0,"Undo did not clear the pending removal")
        recovered=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
            return {favorites:s.favorites,history:s.history,savedTracks:s.savedTracks};
        }""")
        require(recovered==original,
                "Undo changed listening decisions or restored an incomplete favorite")
        require(page.evaluate("window.__collectionUndoDocument")=="same-document",
                "Removing or restoring a saved song reloaded the page")
        page.reload(wait_until="load",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        require(page.locator('.collection-grid .track-tile').count()==1,
                "Restored favorite was lost after a browser reload")
        require(page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).favorites.length""")==1,
            "Restored favorite did not persist in local storage")
        require(not errors,"Collection Undo browser exception: "+"; ".join(errors))
        print(f"PASS {label}: remove final favorite, Undo, focus, history, reload")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_cancel_stale_discovery(browser, base):
    """Changing a search invalidates the old JSONP script and its callback."""
    context=browser.new_context(viewport={"width":1024,"height":800},
                                service_workers="block")
    origin=urlsplit(base).netloc
    delayed=[]
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())

    def hold_obsolete_artist_lookup(route):
        url=urlsplit(route.request.url)
        query=parse_qs(url.query)
        if url.path=="/search/artist" and query.get("q")==["Canceled Artist"]:
            # Deliberately leave the provider request unresolved. The browser
            # must remove its JSONP script without needing a provider response.
            delayed.append(route)
            return
        mock_deezer(route)

    context.route("https://api.deezer.com/**",hold_obsolete_artist_lookup)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"stale-discovery-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        page.evaluate("window.__staleDiscoveryDocument='same-document'")
        field=page.locator("#music-search")
        field.fill("Canceled Artist")
        field.press("Enter")
        page.wait_for_function("""() => [...document.querySelectorAll('script[src]')]
            .some(script=>script.src.includes('/search/artist') &&
                          script.src.includes('Canceled'))""",timeout=TIMEOUT)
        for _ in range(30):
            if delayed:
                break
            page.wait_for_timeout(30)
        require(len(delayed)==1,"The first artist query did not remain pending")
        callback=parse_qs(urlsplit(delayed[0].request.url).query).get("callback",[""])[0]
        require(re.fullmatch(r"__aftertoneDeezer_\d+",callback),
                "Provider callback was not the generated JSONP name")
        require(page.evaluate("(cb) => typeof window[cb]==='function'",callback),
                "The first request was not waiting on an active callback")

        # Submit another query while the old provider is still unresponsive.
        # The latest query should finish and remain the only active discovery.
        field=page.locator("#music-search")
        field.fill("Fixture Melody")
        field.press("Enter")
        page.locator("#stage-play").wait_for(state="visible",timeout=TIMEOUT)
        require(page.evaluate("(cb) => typeof window[cb]==='function'",callback),
                "Canceled JSONP must retain a short-lived inert callback for late scripts")
        page.evaluate("(cb) => window[cb]({data:[{id:99999999,title:'Late stale result'}]})",callback)
        require(page.locator("#music-search").input_value()=="Fixture Melody",
                "Late JSONP unexpectedly replaced the current search")
        require(page.evaluate("""(cb) => ![...document.querySelectorAll('script[src]')]
            .some(script=>script.src.includes(cb))""",callback),
                "Obsolete JSONP script remained in the document after cancellation")
        require(page.locator("#music-search").input_value()=="Fixture Melody",
                "A stale artist request replaced the listener's newer search")
        require(page.evaluate("""() => document.querySelector('.path-explainer')
            ?.textContent.includes('You are searching manually')"""),
                "The new search lost its committed query")
        require(page.evaluate("""() => {
            const data=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return (data.history||[]).length===0 && (data.favorites||[]).length===0;
        }"""),"An obsolete search created listening votes or favorites")

        page.locator('.discovery-paths [data-path="explore"]').click()
        require(page.locator('.discovery-paths [data-path="explore"]').get_attribute("aria-pressed")=="true",
                "Switching away from the search did not select Wild Card")
        require(page.locator("#music-search").input_value()=="",
                "A new listening path failed to close the temporary artist search")
        require(page.evaluate("(cb) => typeof window[cb]==='function'",callback),
                "Canceled JSONP tombstone expired before late script protection was checked")
        require(page.evaluate("window.__staleDiscoveryDocument")=="same-document",
                "Switching searches or listening paths unexpectedly reloaded the page")
        require(not errors,"Stale discovery browser exception: "+"; ".join(errors))
        print(f"PASS {label}: old provider request canceled, new search and path intact")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_artist_outage_without_fallback(browser, base):
    """A broken artist index must not trigger a second provider search."""
    context=browser.new_context(viewport={"width":1024,"height":800},
                                service_workers="block")
    origin=urlsplit(base).netloc
    state={"online":False,"failed_lookup":0,"ranked_fallback":0}
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())

    def artist_index_outage(route):
        url=urlsplit(route.request.url)
        query=parse_qs(url.query)
        if not state["online"] and query.get("q")==["Unavailable Artist"]:
            if url.path=="/search/artist":
                callback=query.get("callback",[""])[0]
                require(re.fullmatch(r"__aftertoneDeezer_\d+",callback),
                        "The failing lookup did not use safe generated JSONP")
                state["failed_lookup"]+=1
                body={"error":{"code":503,"message":"Catalog fixture temporarily unavailable"}}
                return route.fulfill(status=200,content_type="application/javascript",
                    body=f"window[{json.dumps(callback)}]({json.dumps(body)});")
            if url.path=="/search":
                state["ranked_fallback"]+=1
        mock_deezer(route)

    context.route("https://api.deezer.com/**",artist_index_outage)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"artist-outage-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        page.evaluate("window.__artistOutageDocument='same-document'")
        field=page.locator("#music-search")
        field.fill("Unavailable Artist")
        field.press("Enter")
        page.get_by_role("heading",name="Music Is Temporarily Unavailable").wait_for(
            state="visible",timeout=TIMEOUT)
        empty=page.locator(".discovery-empty-state")
        require("Catalog fixture temporarily unavailable" in empty.inner_text(),
                "A provider error was obscured by a fallback response")
        require(state["failed_lookup"]==1 and state["ranked_fallback"]==0,
                "Artist lookup outage incorrectly launched a second ranked search")
        require(page.locator("#listening-card").count()==0,
                "Failed lookup fabricated a playable recommendation")
        before=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {favorites:s.favorites||[],history:s.history||[]};
        }""")
        state["online"]=True
        retry=page.get_by_role("button",name="Retry Discovery",exact=True)
        retry.focus()
        page.keyboard.press("Enter")
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        require("Fixture Melody" in page.locator("#listening-card").inner_text(),
                "Retry after provider recovery did not present fixture songs")
        require(page.evaluate("window.__artistOutageDocument")=="same-document",
                "Retrying after artist index outage reloaded the entire app")
        after=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {favorites:s.favorites||[],history:s.history||[]};
        }""")
        require(after==before,"Artist outage/recovery modified favorites or listening votes")
        require(not errors,"Artist outage browser exceptions: "+"; ".join(errors))
        print(f"PASS {label}: no amplified lookup, honest retry, no lost user progress")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_mobile_filters_keyboard(browser, base, width):
    """The mobile filter drawer is closable, focus-safe, and never hides results."""
    context=browser.new_context(viewport={"width":width,"height":740},
                                service_workers="block")
    origin=urlsplit(base).netloc
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"mobile-filters-{browser.browser_type.name}-{width}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        page.evaluate("window.__mobileFiltersDocument='same-document'")
        toggle=page.locator("#mobile-refine-toggle")
        require(toggle.get_attribute("aria-controls")=="sidebar-preferences",
                "Mobile Filters toggle does not name its controlled region")
        toggle.focus()
        page.keyboard.press("Enter")
        panel=page.locator("#sidebar-preferences")
        close_filters=page.get_by_role("button",name="Close discovery filters")
        require(panel.is_visible() and toggle.get_attribute("aria-expanded")=="true",
                "Mobile Filters button did not open the visible settings region")
        require(page.evaluate("""() => document.activeElement?.dataset?.action ===
            'close-mobile-filters'"""),
                "Opening Filters did not focus a visible keyboard-safe close action")
        rect=close_filters.bounding_box()
        require(rect is not None and rect["width"]>=43.5 and rect["height"]>=43.5,
                "Phone Filters close control is not a 44px touch target")
        require(panel.get_attribute("role")=="dialog" and
                panel.get_attribute("aria-modal")=="true",
                "Mobile Filters drawer lacks dialog semantics while open")

        # First and last Tab stops wrap within the visible drawer rather than
        # exposing background listening or navigation while it covers them.
        page.evaluate("""() => {
          const side=document.querySelector('#sidebar-preferences');
          const controls=[...side.querySelectorAll(
            'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
          )].filter(el=>el.getClientRects().length &&
            !el.closest('[hidden], [inert]') && !el.disabled);
          controls.at(-1).focus();
        }""")
        page.keyboard.press("Tab")
        require(page.evaluate("""() =>
            document.activeElement?.dataset?.action==='close-mobile-filters'"""),
                "Forward Tab escaped the open mobile Filters dialog")
        page.keyboard.press("Shift+Tab")
        require(page.evaluate("""() => {
          const side=document.querySelector('#sidebar-preferences');
          const focus=document.activeElement;
          return side.contains(focus) &&
            focus?.dataset?.action!=='close-mobile-filters';
        }"""),"Reverse Tab escaped the open mobile Filters dialog")

        # A provider rerender can replace the sidebar while Done is focused.
        # It must restore focus to the new Done element, not document.body.
        page.evaluate("""() => {
          document.querySelector('[data-action="close-mobile-filters"]').focus();
          document.querySelector('[data-action="toggle-side-filters"]').click();
        }""")
        require(page.evaluate("""() =>
          document.activeElement?.dataset?.action==='close-mobile-filters'"""),
          "Sidebar redraw lost focused Done control")
        page.evaluate("""() =>
          document.querySelector('[data-action="toggle-side-filters"]').click()""")
        require(page.evaluate("""() =>
          document.activeElement?.dataset?.action==='close-mobile-filters'"""),
          "Expanding the sidebar again lost Done focus")

        # Even a focus script or background pointer change cannot make arrow
        # shortcuts vote on the hidden listening card behind this drawer.
        page.locator("#main-content").focus()
        page.keyboard.press("ArrowRight")
        require(page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
          return (s.history||[]).length===0 && (s.favorites||[]).length===0;
        }"""),"Background shortcut rated music while Filters covered the card")
        page.keyboard.press("Tab")
        require(page.evaluate("""() =>
          document.activeElement?.dataset?.action==='close-mobile-filters'"""),
          "Tab from background did not return to the Filters dialog")

        page.keyboard.press("Escape")
        require(not panel.is_visible() and toggle.get_attribute("aria-expanded")=="false",
                "Escape failed to close mobile Filters or reset aria-expanded")
        require(panel.get_attribute("role") is None and
                panel.get_attribute("aria-modal") is None,
                "Closed mobile Filters panel kept its dialog semantics")
        require(page.evaluate("document.activeElement?.id==='mobile-refine-toggle'"),
                "Escape failed to restore focus to the Filters opener")

        toggle.click()
        selected=page.locator("#genre-select")
        selected.focus()
        selected.select_option("pop")
        require(page.evaluate("document.activeElement?.id==='genre-select'"),
                "Rerendering a mobile filter stranded focus on a removed select")
        require(page.locator("#genre-select").input_value()=="pop",
                "Changing the mobile genre was not retained after rerender")
        # The fictional chart and search fixtures reuse song IDs. Reset to
        # All genres before searching so an already cached chart track's
        # original unknown genre isn't incorrectly treated as a pop result.
        page.locator("#genre-select").select_option("all")
        require(page.evaluate("document.activeElement?.id==='genre-select'"),
                "Restoring All genres lost focus on the selected filter")

        close_filters=page.get_by_role("button",name="Close discovery filters")
        close_filters.click()
        require(not panel.is_visible() and toggle.get_attribute("aria-expanded")=="false",
                "Done failed to close the Filters panel")
        require(page.evaluate("document.activeElement?.id==='mobile-refine-toggle'"),
                "Done did not return keyboard focus to Filters opener")

        toggle.click()
        field=page.locator("#music-search")
        field.fill("Fixture Melody")
        field.press("Enter")
        require(not panel.is_visible() and toggle.get_attribute("aria-expanded")=="false",
                "Search submission left mobile Filters covering the results")
        require(page.evaluate("document.activeElement?.id==='main-content'"),
                "Submitting a mobile search failed to dismiss keyboard focus from the drawer")
        page.locator("#stage-play").wait_for(state="visible",timeout=TIMEOUT)
        require("Fixture Melody" in page.locator("#listening-card").inner_text(),
                "After closing Filters the new music search was not displayed")
        require(page.locator("#music-search").input_value()=="Fixture Melody",
                "Search submission lost its committed text")

        toggle.click()
        # A desktop breakpoint must dismiss the fixed mobile dialog so its
        # role, focus containment and aria-expanded do not remain stale.
        page.set_viewport_size({"width":1024,"height":740})
        page.wait_for_function("""() =>
          document.querySelector('#mobile-refine-toggle')
            ?.getAttribute('aria-expanded')==='false'""",timeout=TIMEOUT)
        require(panel.get_attribute("role") is None and
                panel.get_attribute("aria-modal") is None,
                "Desktop resize kept modal semantics on normal sidebar")
        page.set_viewport_size({"width":width,"height":740})
        toggle.click()
        page.locator('#main-nav button[data-view="collection"]').click()
        require(not panel.is_visible() and toggle.get_attribute("aria-expanded")=="false",
                "Navigation away left a hidden Filters drawer marked expanded")
        require(page.evaluate("document.activeElement?.id==='main-content'"),
                "Navigation away from the mobile drawer lost main section focus")
        require(page.evaluate("window.__mobileFiltersDocument")=="same-document",
                "Mobile filter actions unexpectedly reloaded the page")
        require(page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return (s.favorites||[]).length===0 && (s.history||[]).length===0;
        }"""),"Mobile filter interactions fabricated listening votes or favorites")
        require(page.evaluate("document.documentElement.scrollWidth <= innerWidth+2"),
                "Mobile Filters caused horizontal document overflow")
        require(not errors,"Mobile Filters JavaScript exception: "+"; ".join(errors))
        print(f"PASS {label}: dialog Tab loop, focus after redraw, no background votes, Escape, Done, resize, search, navigation")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_swipe_pointer_safety(browser, base, width):
    """Primary swipes count once; vertical, canceled and secondary drags never vote."""
    context=browser.new_context(viewport={"width":width,"height":740},
                                service_workers="block")
    origin=urlsplit(base).netloc
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"swipe-pointer-{browser.browser_type.name}-{width}"

    def progress():
        return page.evaluate("""() => {
            const state=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {history:state.history||[],favorites:state.favorites||[]};
        }""")

    def anchor(from_right=False):
        card=page.locator("#listening-card")
        # A neutral drag removes its inline transform, then CSS transitions the
        # card back to rest. Wait for that transition before sampling a point;
        # otherwise a point found under the moving card can be stale by the
        # time Playwright sends pointerdown.
        page.wait_for_function("""() => {
          const card=document.querySelector('#listening-card');
          if(!card || card.classList.contains('dragging')) return false;
          const value=getComputedStyle(card).transform;
          if(value==='none') return true;
          const m=new DOMMatrixReadOnly(value);
          return Math.abs(m.m41)<.5 && Math.abs(m.m42)<.5 &&
            Math.abs(m.a-1)<.01 && Math.abs(m.d-1)<.01 &&
            Math.abs(m.b)<.01 && Math.abs(m.c)<.01;
        }""",timeout=TIMEOUT)
        card.scroll_into_view_if_needed(timeout=TIMEOUT)
        # Optional session controls can make the card taller than a short
        # phone viewport, so sample the visible card area instead of assuming
        # a handful of fixed offsets from its top will include safe text.
        found=page.evaluate("""(fromRight) => {
          const card=document.querySelector('#listening-card');
          const r=card.getBoundingClientRect();
          // Prefer the non-interactive side margin of the record visual. On a
          // short phone viewport, arbitrary card sampling can land on the
          // title and select text instead of exercising the swipe gesture.
          const visual=card.querySelector('.record-visual');
          const visualRect=visual?.getBoundingClientRect();
          if(visualRect && visualRect.width>48 && visualRect.height>48) {
            const x=fromRight?visualRect.right-18:visualRect.left+18;
            for(const fraction of [.5,.35,.65]) {
              const y=visualRect.top+visualRect.height*fraction;
              if(x<5 || x>innerWidth-5 || y<35 || y>innerHeight-35)continue;
              const hit=document.elementFromPoint(x,y);
              if(card.contains(hit) &&
                 !hit?.closest('button,input,select,textarea,a,label,img,[draggable],[data-volume-slider]'))
                return {x,y,box:{x:r.left,y:r.top,width:r.width,height:r.height}};
            }
          }
          const xs=fromRight
            ? [r.right-45,r.right-65,r.right-30,r.left+r.width*.68,r.left+r.width*.5]
            : [r.left+45,r.left+65,r.left+30,r.left+r.width*.32,r.left+r.width*.5];
          const ys=[];
          const top=Math.max(r.top+18,35);
          const bottom=Math.min(r.bottom-18,innerHeight-35);
          if(bottom>=top) {
            for(const fraction of [.12,.22,.32,.42,.52,.62,.72,.82,.92])
              ys.push(top+(bottom-top)*fraction);
          }
          const identity=card.querySelector('.track-identity p');
          const identityRect=identity?.getBoundingClientRect();
          if(identityRect && identityRect.width && identityRect.height &&
             identityRect.bottom>=35 && identityRect.top<=innerHeight-35)
            ys.push(identityRect.top+identityRect.height/2);
          // Keep the original probes as a fallback for alternate card layouts.
          ys.push(r.top+85,r.top+115,r.top+180,r.top+240,r.top+45);
          for(const y of [...new Set(ys.map(Math.round))]) {
            if(y<35 || y>innerHeight-35)continue;
            for(const x of xs) {
              if(x<5 || x>innerWidth-5)continue;
              const hit=document.elementFromPoint(x,y);
              if(card.contains(hit) &&
                 !hit?.closest('button,input,select,textarea,a,label,img,[draggable],[data-volume-slider]'))
                return {x,y,box:{x:r.left,y:r.top,width:r.width,height:r.height}};
            }
          }
          return null;
        }""",from_right)
        require(found is not None,
                "Could not locate an unobstructed card swipe origin at phone width")
        return found["x"],found["y"],found["box"]

    def drag(dx,dy,button="left",release_outside=False):
        if release_outside:
            # Some phone layouts place the listening card almost flush with
            # the viewport edge. Reserve an inset in THIS isolated fixture so
            # the test can release outside the card but inside the browser.
            # Otherwise the test asserts its own impossible coordinates before
            # exercising the actual browser pointer-capture behavior.
            page.evaluate("""() => {
              const card=document.querySelector('#listening-card');
              card.style.maxWidth='calc(100% - 40px)';
            }""")
        x,y,box=anchor(from_right=dx<0)
        page.mouse.move(x,y)
        page.mouse.down(button=button)
        if release_outside:
            endx=box["x"]+box["width"]+6
            require(endx<width,"Outside-card pointer release must remain inside the phone viewport")
            page.mouse.move(endx,y,steps=8)
        else:
            page.mouse.move(x+dx,y+dy,steps=8)
        page.mouse.up(button=button)

    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():
            close.first.click(timeout=TIMEOUT)
        page.evaluate("window.__swipePointerDocument='same-document'")
        before=progress()
        require(not before["history"] and not before["favorites"],
                "New swipe test profile must not contain saved votes")

        drag(135,0,button="right")
        page.keyboard.press("Escape")
        require(progress()==before,"Right-button drag recorded a listening vote")
        require(not page.locator("#listening-card").evaluate(
            "(card)=>card.classList.contains('dragging')"),
            "Right-button drag left the listening card in a drag state")

        page.evaluate("""() => {
            const target=document.querySelector('#listening-card .record-visual');
            for(const [type,x] of [['pointerdown',100],['pointermove',280],['pointerup',280]]) {
              target.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:86,
                pointerType:'touch',button:0,isPrimary:false,clientX:x,clientY:185}));
            }
        }""")
        require(progress()==before,"Secondary touch pointer recorded a vote")

        # A second finger outside the card must invalidate a drag already
        # captured by the first pointer, even if the first pointer later lifts.
        x,y,_=anchor()
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+105,y,steps=6)
        require(page.locator("#listening-card").evaluate(
            "(card)=>card.classList.contains('dragging')"),
            "Primary swipe was not active before a second touch")
        page.evaluate("""() => {
            document.body.dispatchEvent(new PointerEvent('pointerdown',{
              bubbles:true,pointerId:87,pointerType:'touch',button:0,
              isPrimary:false,clientX:8,clientY:8
            }));
        }""")
        require(page.locator("#listening-card").evaluate(
            "(card)=>!card.classList.contains('dragging') && !card.style.transform"),
            "Second contact failed to cancel the active swipe")
        page.mouse.up()
        require(progress()==before,"Original pointer voted after a second finger arrived")

        drag(44,162)
        require(progress()==before,"Mostly vertical motion was counted as a swipe")
        require(not page.locator("#listening-card").evaluate(
            "(card)=>card.classList.contains('dragging') || Boolean(card.style.transform)"),
            "Vertical scroll gesture left stale swipe animation")
        page.evaluate("window.getSelection()?.removeAllRanges()")
        drag(59,0)
        require(progress()==before,"Below-threshold horizontal drag rated a song")
        require(page.evaluate("() => !window.getSelection() || window.getSelection().isCollapsed"),
                "Horizontal card movement selected track text")

        # Cancel a genuine, primary mouse drag by simulating a browser pointer
        # cancellation (as happens when the OS takes over touch scrolling).
        x,y,_=anchor()
        page.evaluate("""() => {
            document.addEventListener('pointerdown',event=>{
              window.__swipePointerId=event.pointerId;
            },{capture:true,once:true});
        }""")
        page.mouse.move(x,y)
        page.mouse.down()
        require(page.locator("#listening-card").evaluate(
            "(card)=>card.classList.contains('swipe-pending')"),
            "Primary pointerdown did not activate the swipe selection guard")
        page.mouse.move(x+105,y,steps=6)
        require(page.locator("#listening-card").evaluate(
            "(card)=>card.classList.contains('dragging')"),
            "A deliberate horizontal drag did not show feedback")
        page.evaluate("""() => {
            const card=document.querySelector('#listening-card');
            card.dispatchEvent(new PointerEvent('pointercancel',{
                bubbles:true,pointerId:window.__swipePointerId,isPrimary:true,button:0}));
        }""")
        page.mouse.up()
        require(progress()==before,"Canceled drag recorded a listening vote")
        require(page.locator("#listening-card").evaluate(
            "(card)=>!card.classList.contains('dragging') && !card.classList.contains('swipe-pending') && !card.style.transform"),
            "Pointer cancellation left a transformed card or selection guard")

        # Pointer capture keeps the release reliable even just outside the
        # card's right edge, while still counting exactly one intentional Keep.
        drag(0,0,release_outside=True)
        page.wait_for_function("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return (s.history||[]).length===1;
        }""",timeout=TIMEOUT)
        liked=progress()
        require(liked["history"][0]["action"]=="like" and len(liked["favorites"])==1,
                "A deliberate right swipe did not keep exactly one song")
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)

        drag(-140,0)
        page.wait_for_function("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return (s.history||[]).length===2;
        }""",timeout=TIMEOUT)
        passed=progress()
        require(passed["history"][-1]["action"]=="pass" and
                passed["favorites"]==liked["favorites"],
                "Left swipe did not Pass exactly once without deleting a favorite")

        # A view transition during an active drag removes its original card.
        # The later pointerup must not vote for the now-current/previous track.
        x,y,_=anchor()
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+120,y,steps=6)
        page.evaluate("""() => document.querySelector(
            '#main-nav button[data-view="collection"]').click()""")
        page.mouse.up()
        require(progress()==passed,"Replaced card's delayed pointerup recorded a vote")
        require(page.locator("#main-content").get_attribute("aria-label")=="Collection section",
                "Navigation during drag failed to show Collection")
        require(page.evaluate("window.__swipePointerDocument")=="same-document",
                "Swipe gesture or view change reloaded the document")
        require(not errors,"Swipe browser exception: "+"; ".join(errors))
        print(f"PASS {label}: primary pointer capture, neutral cancels and exact Keep/Pass")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()


def check_playlist_dialog_cancellation(browser, base):
    """An abandoned import must not affect a later reopened playlist dialog."""
    context=browser.new_context(viewport={"width":1440,"height":900},service_workers="block")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error: errors.append(str(error)))
    origin=urlsplit(base).netloc
    pending=[]
    context.route("**/*",lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())

    def fixture(route):
        parsed=urlsplit(route.request.url)
        path=parsed.path
        cb=parse_qs(parsed.query).get("callback",[""])[0]
        if path=="/playlist/54321":
            # Leave this request unanswered. Closing its dialog must abort the
            # corresponding JSONP callback and remove the script tag.
            pending.append(route)
            return
        if path=="/playlist/67890":
            payload={"title":"New fixture playlist","nb_tracks":1}
        elif path=="/playlist/67890/tracks":
            payload={"data":[{"title":"Fixture Quiet Song",
                               "artist":{"name":"Fixture New Artist"}}]}
        else:
            return mock_deezer(route)
        route.fulfill(status=200,content_type="application/javascript",
                      body=f"window[{json.dumps(cb)}]({json.dumps(payload)});")

    context.route("https://api.deezer.com/**",fixture)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        intro=page.locator('#modal-root button[data-modal="close"]')
        if intro.count(): intro.first.click()
        page.locator('[data-action="import-playlist"]').click()
        page.locator('#playlist-link').fill('https://www.deezer.com/playlist/54321')
        page.locator('[data-modal="playlist-link-import"]').click()
        page.wait_for_function("""() => [...document.scripts].some(script =>
            script.src.includes('/playlist/54321?'))""",timeout=TIMEOUT)
        old_callback=page.evaluate("""() => {
            const script=[...document.scripts].find(s=>s.src.includes('/playlist/54321?'));
            return new URL(script.src).searchParams.get('callback');
        }""")
        require(len(pending)==1,"First metadata request did not reach the fixture")
        page.keyboard.press("Escape")
        page.locator('#modal-root [role="dialog"]').wait_for(state="hidden",timeout=TIMEOUT)
        require(page.evaluate("""() => ![...document.scripts].some(
            script=>script.src.includes('/playlist/54321?'))"""),
            "Closing the playlist dialog did not remove its pending JSONP script")
        require(page.evaluate("(cb) => typeof window[cb] === 'function'",old_callback),
                "Canceled JSONP callback lost its bounded late-response tombstone")
        page.evaluate("""(cb) => window[cb]({
            title:'Old fixture playlist',nb_tracks:1
        })""",old_callback)
        require(page.evaluate("""() => !localStorage.getItem(
            'aftertone:optional-playlist:v1')"""),
            "Abandoned playlist unexpectedly wrote saved songs")

        # Opening the same *kind* of dialog is not permission for the earlier
        # async request to update or close this new instance.
        page.locator('[data-action="import-playlist"]').click()
        page.locator('#playlist-link').fill('https://www.deezer.com/playlist/67890')
        page.locator('[data-modal="playlist-link-import"]').click()
        page.wait_for_function("""() => {
            const p=JSON.parse(localStorage.getItem('aftertone:optional-playlist:v1')||'null');
            return (p?.tracks||[]).some(t=>t.title==='Fixture Quiet Song');
        }""",timeout=TIMEOUT)
        saved=page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:optional-playlist:v1')||'null')""")
        require(len(saved["tracks"])==1 and
                saved["tracks"][0]["artist"]=="Fixture New Artist",
                "Fresh playlist was overwritten or mixed with stale metadata")
        require(page.locator('#modal-root [role="dialog"]').count()==0,
                "Successful import should close its own dialog")
        # A silently dropped replacement or deletion must not report success,
        # close the dialog, or change the previously saved playlist.
        page.locator('[data-action="import-playlist"]').click()
        page.evaluate("""() => {
          const set=Storage.prototype.setItem,remove=Storage.prototype.removeItem;
          window.__restorePersonalizationStorage=()=>{Storage.prototype.setItem=set;Storage.prototype.removeItem=remove;};
          Storage.prototype.setItem=function(key,value){
            if(['aftertone:optional-playlist:v1','aftertone:favorite-artists:v1'].includes(key))return;
            return set.call(this,key,value);
          };
          Storage.prototype.removeItem=function(key){
            if(key==='aftertone:optional-playlist:v1')return;
            return remove.call(this,key);
          };
        }""")
        page.locator('#playlist-paste').fill('Other Fixture Artist - Replacement Song')
        page.locator('[data-modal="playlist-import"]').click()
        require(page.locator('#playlist-file-status').is_visible() and
                'could not be confirmed as saved' in page.locator('#playlist-file-status').inner_text(),
                "Dropped playlist write falsely reported success")
        require(page.locator('#playlist-paste').input_value()=='Other Fixture Artist - Replacement Song',
                "Failed import discarded retry inputs")
        require(page.evaluate("""() => JSON.parse(localStorage.getItem(
            'aftertone:optional-playlist:v1'))""")==saved,
                "Failed replacement changed the saved playlist")
        page.locator('[data-modal="playlist-clear"]').click()
        require('deletion could not be confirmed' in page.locator('#playlist-file-status').inner_text(),
                "Dropped playlist removal falsely reported success")
        require(page.evaluate("""() => JSON.parse(localStorage.getItem(
            'aftertone:optional-playlist:v1'))""")==saved,
                "Failed deletion changed the saved playlist")
        page.evaluate("window.__restorePersonalizationStorage()")
        page.locator('[data-modal="playlist-import"]').click()
        page.locator('#modal-root [role="dialog"]').wait_for(state="hidden",timeout=TIMEOUT)
        require(page.evaluate("""() => JSON.parse(localStorage.getItem(
            'aftertone:optional-playlist:v1')).tracks[0].title==='Replacement Song'"""),
                "Retry did not persist replacement")
        page.locator('[data-action="open-intro"]').click()
        page.locator('#intro-artist-0').fill('Fixture Saved Artist')
        page.evaluate("""() => {
          const set=Storage.prototype.setItem;
          window.__restoreArtistStorage=()=>{Storage.prototype.setItem=set;};
          Storage.prototype.setItem=function(key,value){
            if(key==='aftertone:favorite-artists:v1')return;
            return set.call(this,key,value);
          };
        }""")
        page.locator('[data-modal="onboarding-artists"]').click()
        require(page.locator('#intro-save-status').is_visible() and
                'could not be confirmed as saved' in page.locator('#intro-save-status').inner_text(),
                "Failed artist preference write closed the dialog or hid error")
        require(page.locator('#intro-artist-0').input_value()=='Fixture Saved Artist',
                "Failed artist preference write discarded the entered artist")
        page.evaluate("window.__restoreArtistStorage()")
        page.locator('[data-modal="onboarding-artists"]').click()
        page.locator('#modal-root [role="dialog"]').wait_for(state="hidden",timeout=TIMEOUT)
        require(page.evaluate("""() => JSON.parse(localStorage.getItem(
            'aftertone:favorite-artists:v1'))[0]==='Fixture Saved Artist'"""),
                "Artist retry did not persist choices")
        page.locator('[data-action="import-playlist"]').click()
        require('Not active until you choose it' in page.locator('.playlist-loaded-note').inner_text(),
                "Artist discovery was incorrectly labeled as playlist tailoring")
        page.locator('[data-modal="playlist-clear"]').click()
        page.locator('#modal-root [role="dialog"]').wait_for(state="hidden",timeout=TIMEOUT)
        require(page.evaluate("""() => localStorage.getItem('aftertone:optional-playlist:v1')===null"""),
                "Verified deletion did not remove saved playlist")
        require(page.locator('[data-action="fresh-discovery"]').count()>0,
                "Deleting an inactive playlist stopped active artist personalization")
        require(not errors,"Playlist cancellation caused browser errors: "+"; ".join(errors))
        print("PASS playlist dialog cancellation, stale JSONP isolation and reimport")
    except Exception:
        screenshot(page,"FAILED-playlist-dialog-cancellation")
        raise
    finally:
        context.close()


def check_stale_related_profile_cancellation(browser, base):
    """Changing artist personalization must abort old related-graph JSONP."""
    context=browser.new_context(viewport={"width":1440,"height":900},service_workers="block")
    page=context.new_page()
    errors=[]
    pending=[]
    artist="Fixture Stale Seed Artist"
    page.on("pageerror",lambda error: errors.append(str(error)))
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())

    def provider(route):
        parsed=urlsplit(route.request.url)
        if parsed.path=="/search/artist" and parse_qs(parsed.query).get("q",[""])[0]==artist:
            pending.append(route)
            return
        return mock_deezer(route)

    context.route("https://api.deezer.com/**",provider)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        page.locator('#intro-artist-0').fill(artist)
        page.locator('#modal-root [data-modal="onboarding-artists"]').click()
        page.wait_for_function("""(artist) => [...document.scripts].some(script => {
            const url=new URL(script.src);
            return url.pathname==='/search/artist' &&
                url.searchParams.get('q')===artist;
        })""",arg=artist,timeout=TIMEOUT)
        callbacks=page.evaluate("""(artist) => [...document.scripts].filter(script => {
            const url=new URL(script.src);
            return url.pathname==='/search/artist' &&
                url.searchParams.get('q')===artist;
        }).map(script=>new URL(script.src).searchParams.get('callback'))""",artist)
        require(callbacks,"Seeded lookup was not pending before exiting personalization")
        page.locator('[data-action="fresh-discovery"]').first.click()
        page.wait_for_function("""(artist) => ![...document.scripts].some(script=>{
            const url=new URL(script.src);
            return url.pathname==='/search/artist' &&
                url.searchParams.get('q')===artist;
        })""",arg=artist,timeout=TIMEOUT)
        for callback in callbacks:
            require(page.evaluate("(name) => typeof window[name] === 'function'",callback),
                    "Canceled related lookup lost its bounded inert callback")
            page.evaluate("""(name) => window[name]({
                data:[{id:99999,name:'Obsolete Fixture Neighbor'}]
            })""",callback)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        require(page.locator('[data-action="fresh-discovery"]').count()==0,
                "A stale seed was still active after returning to fresh discovery")
        state=page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')||'{}')""")
        require(not state.get("history") and not state.get("favorites"),
                "Canceled background artist lookup recorded a listening decision")
        require(not errors,"Related-profile cancellation caused JS errors: "+"; ".join(errors))
        print("PASS related graph seed switch aborts old lookups without votes")
    except Exception:
        screenshot(page,"FAILED-related-profile-cancellation")
        raise
    finally:
        context.close()


def check_theme_dialog_focus(browser, base):
    """Theme changes must preserve modal focus, unlike the header palette."""
    context=browser.new_context(viewport={"width":390,"height":844},service_workers="block")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error: errors.append(str(error)))
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        first=page.locator('#modal-root button[data-modal="close"]')
        if first.count(): first.first.click()

        # This dialog is opened from Help, not from the header palette. The
        # original Help button should regain focus only when the dialog closes.
        page.locator("#help-button").click()
        page.locator('#modal-root button[data-modal="themes"]').click()
        dialog=page.locator('#modal-root [role="dialog"]')
        dialog.wait_for(state="visible",timeout=TIMEOUT)
        for theme in ["aurora","plum"]:
            tile=page.locator(f'#modal-root [data-set-theme="{theme}"]')
            tile.focus()
            page.keyboard.press("Enter")
            require(page.evaluate("""(name) => {
                const active=document.activeElement;
                const dialog=document.querySelector('#modal-root [role="dialog"]');
                return dialog?.contains(active) &&
                    active?.dataset.setTheme===name &&
                    active.getAttribute('aria-pressed')==='true' &&
                    document.body.dataset.theme===name;
            }""",theme),
                f"Choosing {theme} moved focus outside the appearance dialog")
            require(dialog.is_visible(),"Changing a theme unexpectedly closed its dialog")
        page.keyboard.press("Tab")
        require(page.evaluate("""() => document.querySelector(
            '#modal-root [role="dialog"]')?.contains(document.activeElement)"""),
            "Tab escaped the still-open theme dialog after changing colors")
        page.keyboard.press("Escape")
        dialog.wait_for(state="hidden",timeout=TIMEOUT)
        require(page.evaluate("document.activeElement?.id==='help-button'"),
                "Closing appearance dialog failed to restore its Help opener")

        # The header palette is not modal: choosing its swatch should close it
        # and put focus back on the header toggle, preserving old behavior.
        page.locator("#theme-menu-toggle").click()
        page.locator('#theme-menu [data-set-theme="forest"]').click()
        require(page.locator("#theme-menu-toggle").get_attribute("aria-expanded")=="false",
                "Header palette did not collapse after selecting its color")
        require(page.evaluate("document.activeElement?.id==='theme-menu-toggle'"),
                "Header palette did not restore focus after changing its color")
        require(page.evaluate("document.body.dataset.theme==='forest'"),
                "Header palette theme choice was not applied")
        require(not errors,"Theme focus browser exceptions: "+"; ".join(errors))
        print("PASS theme-dialog focus, Escape restoration and header palette behavior")
    except Exception:
        screenshot(page,"FAILED-theme-dialog-focus")
        raise
    finally:
        context.close()


def check_optional_lyrics_request_cancellation(browser, base):
    """Canceled LRCLIB lookups must stop without poisoning fresh fixture results."""
    context=browser.new_context(viewport={"width":390,"height":844},service_workers="block")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error: errors.append(str(error)))
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        onboarding=page.locator('#modal-root button[data-modal="close"]')
        if onboarding.count(): onboarding.first.click()
        # Fixture intercepts only the optional external lyric lookup; no real
        # third-party words, recordings, or provider calls are requested.
        page.evaluate("""() => {
            window.__fixtureLyricFetches=[];
            const actual=window.fetch.bind(window);
            window.fetch=(input,options={})=>{
                const href=typeof input==='string'?input:input.url;
                if(!String(href).startsWith('https://lrclib.net/api/get'))
                    return actual(input,options);
                const request={href,aborted:false};
                window.__fixtureLyricFetches.push(request);
                return new Promise((resolve,reject)=>{
                    const onAbort=()=>{
                        request.aborted=true;
                        reject(new DOMException('Fixture request aborted','AbortError'));
                    };
                    request.complete=()=>{
                        options.signal?.removeEventListener('abort',onAbort);
                        const url=new URL(href);
                        resolve(new Response(JSON.stringify({
                            artistName:url.searchParams.get('artist_name'),
                            trackName:url.searchParams.get('track_name'),
                            duration:205,
                            syncedLyrics:'[00:01.00] Entirely fictional test words'
                        }),{status:200,headers:{'content-type':'application/json'}}));
                    };
                    if(options.signal?.aborted) onAbort();
                    else options.signal?.addEventListener('abort',onAbort,{once:true});
                });
            };
        }""")
        page.locator('[data-action="lyrics-toggle"]').click()
        page.wait_for_function("() => window.__fixtureLyricFetches.length>=1",timeout=TIMEOUT)
        page.locator('#listening-card [data-action="pass"]').click()
        page.wait_for_function("() => window.__fixtureLyricFetches.length>=2",timeout=TIMEOUT)
        require(page.evaluate("() => window.__fixtureLyricFetches[0].aborted"),
                "Changing tracks left the old external lyrics fetch running")
        # Lyrics Off must stop the second request without publishing its error.
        page.locator('[data-action="lyrics-toggle"]').click()
        require(page.evaluate("() => window.__fixtureLyricFetches[1].aborted"),
                "Disabling lyrics failed to abort the current lookup")
        require(page.locator('#live-lyrics').is_hidden(),
                "Turning off optional lyrics left the panel visible")
        page.locator('[data-action="lyrics-toggle"]').click()
        page.wait_for_function("() => window.__fixtureLyricFetches.length>=3",timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        require(page.evaluate("() => window.__fixtureLyricFetches[2].aborted"),
                "Leaving Discover left a lyrics fetch active")
        page.locator('#main-nav button[data-view="discover"]').click()
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        page.wait_for_function("() => window.__fixtureLyricFetches.length>=4",timeout=TIMEOUT)
        page.evaluate("() => window.__fixtureLyricFetches[3].complete()")
        page.wait_for_function("""() =>
            document.querySelector('#lyric-align')?.hidden===false &&
            document.querySelector('#live-lyrics')?.hidden===false
        """,timeout=TIMEOUT)
        require(page.evaluate("() => window.__fixtureLyricFetches.length===4"),
                "Fresh lyric recovery started unexpected extra requests")
        state=page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')||'{}')""")
        require(len(state.get("history",[]))==1 and
                state["history"][0]["action"]=="pass",
                "Background lyrics created a false listening vote")
        require(not errors,"Lyrics cancellation browser exceptions: "+"; ".join(errors))
        print("PASS timed lyrics cancellation on song, toggle and view changes")
    except Exception:
        screenshot(page,"FAILED-lyrics-cancellation")
        raise
    finally:
        context.close()


def check_listening_control_focus_on_rerender(browser, base):
    """Keep keyboard focus on the same recording, never on a changed page."""
    context=browser.new_context(viewport={"width":390,"height":844},service_workers="block")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error: errors.append(str(error)))
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    def fake_lyrics(route):
        cors={"Access-Control-Allow-Origin":"*",
              "Access-Control-Allow-Methods":"GET, OPTIONS",
              "Access-Control-Allow-Headers":"Accept, Lrclib-Client"}
        if route.request.method=="OPTIONS":
            route.fulfill(status=204,headers=cors)
            return
        params=parse_qs(urlsplit(route.request.url).query)
        route.fulfill(status=200,content_type="application/json",headers=cors,
                      body=json.dumps({
            "artistName":params.get("artist_name",[""])[0],
            "trackName":params.get("track_name",[""])[0],
            "duration":208,
            "syncedLyrics":"[00:01.00] Entirely fictional words for a browser test"
        }))
    context.route("https://lrclib.net/**",fake_lyrics)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        card=page.locator("#listening-card")
        # Only inspect already-visible, non-blind metadata. Never add the
        # current recording ID to DOM attributes: it may expose the answer.
        original_title=card.locator(".track-identity h2").inner_text()
        require(original_title,"No visible song title for focus test")
        require(card.get_attribute("data-track-id") is None,
                "Private song identity leaked into the HTML")
        page.evaluate("window.__focusProbe='same-document'")
        def redraw():
            # Programmatic selection triggers a normal render without moving
            # browser focus, like a background catalog-refresh callback.
            page.evaluate("""() => document.querySelector(
                '#listening-card [data-action="toggle-blind"]').click()""")
        volume=page.locator("#preview-volume")
        volume.focus()
        initial=int(volume.input_value())
        redraw()
        require(page.evaluate("document.activeElement?.id==='preview-volume'"),
                "A same-track refresh stranded focus on the volume slider")
        require(card.get_attribute("data-track-id") is None,
                "Blind-mode rerender exposed the current recording ID")
        page.keyboard.press("ArrowUp")
        after=int(page.locator("#preview-volume").input_value())
        require(after==initial+1,
                "Slider ArrowUp stopped adjusting volume after a card refresh")
        require(page.evaluate("() => JSON.parse(localStorage.getItem('aftertone:session:v1')).volume")==after,
                "Rerendered volume did not persist to the listener's preferences")

        page.locator("#stage-play").focus()
        redraw()
        require(page.evaluate("document.activeElement?.id==='stage-play'"),
                "Play lost its focused control during a same-track refresh")
        require(card.locator(".track-identity h2").inner_text()==original_title,
                "A same-track redraw unexpectedly changed the visible song")

        page.locator('#listening-card [data-action="lyrics-toggle"]').focus()
        redraw()
        require(page.evaluate("document.activeElement?.dataset.action==='lyrics-toggle'"),
                "Lyrics toggle lost focus on a same-track refresh")
        page.locator('#listening-card [data-action="lyrics-toggle"]').click()
        page.locator("#lyrics-offset").wait_for(state="visible",timeout=TIMEOUT)
        offset=page.locator("#lyrics-offset")
        offset.focus()
        page.keyboard.press("ArrowRight")
        new_offset=int(offset.input_value())
        redraw()
        require(page.evaluate("document.activeElement?.id==='lyrics-offset'"),
                "Visible lyric offset slider lost focus during a refresh")
        require(int(page.locator("#lyrics-offset").input_value())==new_offset,
                "A same-track refresh reset the preview's calibrated timing")

        page.locator('#main-nav button[data-view="collection"]').click()
        require(page.evaluate("document.activeElement?.id==='main-content'"),
                "Deliberate navigation failed to focus the new named main area")
        require(page.evaluate("window.__focusProbe")=="same-document",
                "Control refresh triggered a page navigation/reload")
        state=page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')||'{}')""")
        require(not state.get("history") and not state.get("favorites"),
                "Keyboard arrows on sliders accidentally recorded a listening vote")
        require(not errors,"Listening focus browser errors: "+"; ".join(errors))
        print("PASS listening card same-track focus and slider keyboard continuity")
    except Exception:
        screenshot(page,"FAILED-listening-control-focus")
        raise
    finally:
        context.close()


def check_collection_csv_formula_safety(browser, base):
    """Real Collection downloads must render untrusted metadata as inert CSV text."""
    context=browser.new_context(viewport={"width":390,"height":844},
                                accept_downloads=True,service_workers="block")
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        first=page.locator('#modal-root button[data-modal="close"]')
        if first.count():first.first.click(timeout=TIMEOUT)
        # Insert hostile-looking *fictional* metadata through normal browser
        # persistence. These strings are never evaluated or opened by a sheet.
        title='=HYPERLINK("https://fixture.invalid","Listen")'
        artist='\t+Pretend Artist'
        page.evaluate("""(unsafe) => {
            const current=JSON.parse(localStorage.getItem('aftertone:session:v1'));
            current.favorites=['deezer:91239991'];
            current.savedTracks=[{
                id:'deezer:91239991',title:unsafe.title,artist:unsafe.artist,
                genre:'jazz',mood:'Fresh',source:'deezer',link:'https://fixture.invalid/song'
            }];
            current.history=[];
            localStorage.setItem('aftertone:session:v1',JSON.stringify(current));
        }""",{"title":title,"artist":artist})
        page.reload(wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        page.locator(".collection-grid .track-tile").wait_for(state="visible",timeout=TIMEOUT)
        require(title in page.locator(".collection-grid").inner_text(),
                "Collection changed the original untrusted song metadata")
        page.evaluate("window.__csvExportProbe='same-document'")
        with page.expect_download(timeout=TIMEOUT) as exported:
            page.locator('[data-action="export-csv"]').click()
        download=exported.value
        require(download.suggested_filename=="aftertone-collection.csv",
                "Collection CSV filename changed unexpectedly")
        csv=Path(download.path()).read_text(encoding="utf-8")
        require("\"'=HYPERLINK(\"\"https://fixture.invalid\"\",\"\"Listen\"\")\"" in csv,
                "Exported song title was not neutralized as spreadsheet text")
        require("\"\u0027\t+Pretend Artist\"" in csv,
                "Tab-prefixed formula-like artist was not neutralized")
        require('"Title","Artist","Genre","Mood","Source URL"' in csv,
                "Collection CSV headers were lost or malformatted")
        require(page.evaluate("window.__csvExportProbe")=="same-document",
                "Export navigation unexpectedly reloaded the app")
        saved=page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')).savedTracks[0]""")
        require(saved["title"]==title and saved["artist"]==artist,
                "CSV hardening changed the user's saved metadata")
        with page.expect_download(timeout=TIMEOUT) as json_exported:
            page.locator('[data-action="export-json"]').click()
        json_copy=json.loads(Path(json_exported.value.path()).read_text(encoding="utf-8"))
        require(json_copy["tracks"][0]["title"]==title and
                json_copy["tracks"][0]["artist"]==artist,
                "JSON library export must retain the exact metadata")
        require(not errors,"Collection CSV browser errors: "+"; ".join(errors))
        print("PASS inert Collection CSV download and unmodified JSON metadata")
    except Exception:
        screenshot(page,"FAILED-collection-csv-safety")
        raise
    finally:
        context.close()


def check_abandoned_preview_metadata_cancellation(browser, base):
    """Stop and navigation must abort old on-demand Deezer JSONP immediately."""
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        first=page.locator('#modal-root button[data-modal="close"]')
        if first.count():first.first.click(timeout=TIMEOUT)
        # Hold a fictional /track/ JSONP by not attaching its script to the
        # document. The script's remove() instrumentation verifies the real
        # browser adapter's AbortSignal cleanup, without requesting media.
        page.evaluate("""() => {
            const oldAppend=document.head.append.bind(document.head);
            window.__heldPreviewFlights=[];
            document.head.append=(...nodes)=>{
                for(const node of nodes) {
                    const url=node?.src ? new URL(node.src,location.href) : null;
                    if(url?.hostname==='api.deezer.com' &&
                       url.pathname.startsWith('/track/')) {
                        const flight={
                            callback:url.searchParams.get('callback'),
                            path:url.pathname,removed:false
                        };
                        const remove=node.remove.bind(node);
                        node.remove=()=>{
                            flight.removed=true;
                            return remove();
                        };
                        window.__heldPreviewFlights.push(flight);
                    } else oldAppend(node);
                }
            };
        }""")
        page.locator("#stage-play").click()
        page.wait_for_function("() => window.__heldPreviewFlights.length===1",
                               timeout=TIMEOUT)
        require(page.evaluate("""() => !window.__heldPreviewFlights[0].removed"""),
                "The mocked Play metadata lookup was unexpectedly finished")
        page.locator("#stop-session").click()
        page.wait_for_function("() => window.__heldPreviewFlights[0].removed",
                               timeout=TIMEOUT)
        # Late JSONP must be an inert tombstone; never accidentally wake up
        # playback, set a false provider error or count a listening vote.
        page.evaluate("""() => {
            const cb=window.__heldPreviewFlights[0].callback;
            window[cb]?.({id:9100001,preview:'https://fixture.invalid/obsolete.mp3'});
        }""")
        require(page.locator("#preview-recovery").is_hidden(),
                "An intentionally stopped metadata request showed an error")
        page.locator("#stage-play").click()
        page.wait_for_function("() => window.__heldPreviewFlights.length===2",
                               timeout=TIMEOUT)
        require(page.evaluate("""() =>
            window.__heldPreviewFlights[1].callback!==
            window.__heldPreviewFlights[0].callback"""),
            "A new Play joined the canceled provider callback")
        page.locator('#main-nav button[data-view="collection"]').click()
        page.wait_for_function("() => window.__heldPreviewFlights[1].removed",
                               timeout=TIMEOUT)
        state=page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')||'{}')""")
        require(not state.get("history") and not state.get("favorites"),
                "Stopping or leaving a pending preview recorded a false vote")
        page.locator('#main-nav button[data-view="discover"]').click()
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        page.locator("#stage-play").click()
        page.wait_for_function("() => window.__heldPreviewFlights.length===3",
                               timeout=TIMEOUT)
        require(not page.evaluate("() => window.__heldPreviewFlights[2].removed"),
                "Fresh preview retry inherited an aborted request")
        page.locator("#stop-session").click()
        page.wait_for_function("() => window.__heldPreviewFlights[2].removed",
                               timeout=TIMEOUT)
        require(not errors,"Canceled preview metadata browser errors: "+"; ".join(errors))
        print("PASS preview JSONP cancellation on Stop/navigation and fresh Play retry")
    except Exception:
        screenshot(page,"FAILED-preview-metadata-cancellation")
        raise
    finally:
        context.close()


def check_discovery_path_keyboard_continuity(browser, base):
    """Changing a discovery path must not jump focus to Play or the main landmark."""
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        require(page.locator('.discovery-paths .path-option').count()==3,
                "Three discovery paths must be keyboard accessible")
        page.evaluate("window.__pathFocusProbe='same-document'")
        # Starting on a different mode ensures these are real setting changes.
        for mode in ('explore','familiar','balanced'):
            button=page.locator(f'.discovery-paths .path-option[data-path="{mode}"]')
            button.focus()
            page.keyboard.press('Enter')
            page.wait_for_function("""(name) => {
                const active=document.activeElement;
                const chosen=document.querySelector(
                    '.discovery-paths .path-option[aria-pressed="true"]');
                return active?.dataset.path===name &&
                    chosen?.dataset.path===name &&
                    active.getAttribute('aria-pressed')==='true';
            }""",arg=mode,timeout=TIMEOUT)
            require(page.locator('.discovery-paths .path-option[aria-pressed="true"]').count()==1,
                    "Exactly one discovery path should be selected")
            # Network completion may replace the placeholder card after mode
            # selection; the focused option must survive that later redraw.
            page.wait_for_timeout(350)
            require(page.evaluate("document.activeElement?.dataset.path") == mode,
                    f"Delayed {mode} loading discarded keyboard focus")
        # Another path can still be selected with ordinary Tab and Enter.
        chosen=page.locator('.discovery-paths .path-option[data-path="balanced"]')
        chosen.focus()
        page.keyboard.press("Shift+Tab")
        require(page.evaluate("document.activeElement?.dataset.path")=="familiar",
                "Path focus could not move between adjacent buttons")
        page.keyboard.press("Enter")
        require(page.evaluate("""() =>
            document.activeElement?.dataset.path==='familiar' &&
            document.activeElement?.getAttribute('aria-pressed')==='true'"""),
            "Selecting the adjacent path jumped focus away")
        state=page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')||'{}')""")
        require(not state.get('history') and not state.get('favorites'),
                "Changing path settings unexpectedly recorded a listening choice")
        page.locator('#main-nav button[data-view="collection"]').click()
        require(page.evaluate("document.activeElement?.id==='main-content'"),
                "Deliberate navigation should focus the new main landmark")
        require(page.evaluate("window.__pathFocusProbe")=="same-document",
                "Changing discovery paths unexpectedly reloaded the page")
        require(not errors,"Discovery path browser errors: "+"; ".join(errors))
        print("PASS discovery paths retain keyboard focus across mode and provider redraws")
    except Exception:
        screenshot(page,"FAILED-discovery-path-focus")
        raise
    finally:
        context.close()


def check_modal_interrupts_pending_preview(browser, base):
    """Opening Help while Play is resolving must cancel metadata and end autoplay."""
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        onboarding=page.locator('#modal-root button[data-modal="close"]')
        if onboarding.count():onboarding.first.click(timeout=TIMEOUT)
        # The callback is registered by the production JSONP adapter, but
        # never deliver metadata. Record removal as AbortSignal evidence.
        page.evaluate("""() => {
            const append=document.head.append.bind(document.head);
            window.__dialogPreviewFlights=[];
            document.head.append=(...nodes)=>{
                for(const node of nodes){
                    const url=node?.src ? new URL(node.src,location.href) : null;
                    if(url?.hostname==='api.deezer.com' &&
                       url.pathname.startsWith('/track/')){
                        const pending={
                            callback:url.searchParams.get('callback'),
                            path:url.pathname,removed:false
                        };
                        const remove=node.remove.bind(node);
                        node.remove=()=>{pending.removed=true;return remove();};
                        window.__dialogPreviewFlights.push(pending);
                    } else append(node);
                }
            };
        }""")
        page.locator("#stage-play").click()
        page.wait_for_function("() => window.__dialogPreviewFlights.length===1",
                               timeout=TIMEOUT)
        require(not page.evaluate("window.__dialogPreviewFlights[0].removed"),
                "Preview metadata finished before opening Help")
        page.locator("#help-button").click()
        page.locator('#modal-root [role="dialog"]').wait_for(
            state="visible",timeout=TIMEOUT)
        page.wait_for_function("() => window.__dialogPreviewFlights[0].removed",
                               timeout=TIMEOUT)
        require(page.evaluate("""() => {
            const player=document.querySelector('#player');
            return player.paused && !player.getAttribute('src');
        }"""),"Help dialog left pending audio loaded or playing behind its overlay")
        page.evaluate("""() => {
            const cb=window.__dialogPreviewFlights[0].callback;
            window[cb]?.({id:9100001,
                preview:'https://fixture.invalid/too-late-preview.mp3'});
        }""")
        page.keyboard.press("Escape")
        page.locator('#modal-root [role="dialog"]').wait_for(
            state="hidden",timeout=TIMEOUT)
        require(page.evaluate("document.activeElement?.id==='help-button'"),
                "Closing Help did not restore focus to its button")
        require(page.locator("#stop-session").is_hidden(),
                "Opening Help did not end automatic playback")
        require(page.locator("#preview-recovery").is_hidden(),
                "Canceled preview metadata created a false preview error")
        require(page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return !s.history?.length && !s.favorites?.length &&
                document.querySelector('#player').paused;
        }"""),"Dialog interruption played audio or changed Keep/Pass history")
        # A later explicit Play must request fresh metadata, not share the
        # abandoned request or instantly start audio from its stale callback.
        page.locator("#stage-play").click()
        page.wait_for_function("() => window.__dialogPreviewFlights.length===2",
                               timeout=TIMEOUT)
        require(page.evaluate("""() =>
            window.__dialogPreviewFlights[0].callback !==
            window.__dialogPreviewFlights[1].callback &&
            !window.__dialogPreviewFlights[1].removed"""),
            "Fresh Play reused the canceled metadata request")
        page.locator("#stop-session").click()
        page.wait_for_function("() => window.__dialogPreviewFlights[1].removed",
                               timeout=TIMEOUT)
        require(not errors,"Dialog interruption browser errors: "+"; ".join(errors))
        print("PASS modal cancels pending preview, prevents hidden autoplay, and permits retry")
    except Exception:
        screenshot(page,"FAILED-modal-preview-interruption")
        raise
    finally:
        context.close()


def check_play_cancels_pending_preview(browser, base):
    """Second manual Play must abort a held lookup without voting or a false error."""
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        before=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {history:s.history||[],favorites:s.favorites||[]};
        }""")
        page.evaluate("""() => {
            const append=document.head.append.bind(document.head);
            window.__heldCancelPreview=[];
            document.head.append=(...nodes)=>{
                for(const node of nodes){
                    const url=node?.src ? new URL(node.src,location.href) : null;
                    if(url?.hostname==='api.deezer.com' &&
                       url.pathname.startsWith('/track/')){
                        const flight={
                            callback:url.searchParams.get('callback'),
                            removed:false
                        };
                        const remove=node.remove.bind(node);
                        node.remove=()=>{flight.removed=true;return remove();};
                        window.__heldCancelPreview.push(flight);
                    } else append(node);
                }
            };
        }""")
        play=page.locator("#stage-play")
        play.click()
        page.wait_for_function("() => window.__heldCancelPreview.length===1",
                               timeout=TIMEOUT)
        page.wait_for_function("""() => document.querySelector('#stage-play')
            ?.getAttribute('aria-label')==='Cancel loading preview'""",
            timeout=TIMEOUT)
        require(play.get_attribute('title')=="Cancel loading preview",
                "Loading button has no visible cancellation tooltip")
        require("Cancel loading preview" in page.locator("#audio-status").inner_text(),
                "Loading status does not explain the cancel action")
        require(not page.evaluate("window.__heldCancelPreview[0].removed"),
                "Provider callback completed before cancellation")
        play.click()
        page.wait_for_function("() => window.__heldCancelPreview[0].removed",
                               timeout=TIMEOUT)
        require(play.get_attribute("aria-label")=="Play preview",
                "Cancel did not return the button to Play")
        require(page.evaluate("document.activeElement?.id==='stage-play'"),
                "Cancel moved focus away from the Play control")
        require(page.locator("#stop-session").is_hidden(),
                "Cancel did not end the automatic listening session")
        page.evaluate("""() => {
            const cb=window.__heldCancelPreview[0].callback;
            window[cb]?.({id:9100001,
                preview:'https://fixture.invalid/late-preview.mp3'});
        }""")
        require(page.locator("#preview-recovery").is_hidden(),
                "Canceled metadata produced a false failure or retry state")
        require(page.evaluate("""() => {
            const player=document.querySelector('#player');
            return player.paused && !player.getAttribute('src');
        }"""),"Canceled preview kept a live media source")
        play.click()
        page.wait_for_function("() => window.__heldCancelPreview.length===2",
                               timeout=TIMEOUT)
        require(page.evaluate("""() =>
            window.__heldCancelPreview[1].callback!==
            window.__heldCancelPreview[0].callback"""),
            "Fresh Play reused the aborted provider callback")
        # Cancel again with the keyboard to cover the native focused control.
        play.focus()
        page.keyboard.press("Space")
        page.wait_for_function("() => window.__heldCancelPreview[1].removed",
                               timeout=TIMEOUT)
        after=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {history:s.history||[],favorites:s.favorites||[]};
        }""")
        require(before==after,"Canceling a preview changed Keeps or Passes")
        require(not errors,"Cancel loading browser errors: "+"; ".join(errors))
        print(f"PASS {browser.browser_type.name}: loading Play cancels without voting; fresh retry works")
    except Exception:
        screenshot(page,"FAILED-loading-preview-cancel")
        raise
    finally:
        context.close()


def check_manual_play_permission_denial_is_retryable(browser, base):
    """A rejected manual Play must not blacklist, vote on or skip the song."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"manual-permission-retry-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        # Isolate browser playback permission from media codec support, while
        # keeping real provider resolution, buttons and asynchronous UI logic.
        page.evaluate("""() => {
          const search=document.querySelector('#music-search');
          search.value='Fixture';
          search.dispatchEvent(new Event('input',{bubbles:true}));
          document.querySelector('#music-search-form').dispatchEvent(
            new Event('submit',{bubbles:true,cancelable:true}));
        }""")
        page.wait_for_function("""() =>
          Boolean(document.querySelector('#stage-play')) &&
          Number(document.querySelector('#queue-count')?.textContent||0)>=3
        """,timeout=TIMEOUT)
        page.evaluate("""() => {
          const player=document.querySelector('#player');
          let paused=true,src='',position=0;
          Object.defineProperty(player,'paused',{configurable:true,get:()=>paused});
          Object.defineProperty(player,'src',{configurable:true,
            get:()=>src,set:value=>{src=String(value||'');}});
          Object.defineProperty(player,'currentTime',{configurable:true,
            get:()=>position,set:value=>{position=Number(value)||0;}});
          const remove=player.removeAttribute.bind(player);
          player.removeAttribute=function(name) {
            if(name==='src'){src='';return;}
            return remove(name);
          };
          player.load=function(){};
          player.pause=function(){
            paused=true;
            player.dispatchEvent(new Event('pause'));
          };
          window.__manualPolicyAttempts=0;
          player.play=function(){
            window.__manualPolicyAttempts++;
            if(window.__manualPolicyAttempts<=2)
              return Promise.reject(new DOMException(
                'User media playback is restricted','NotAllowedError'));
            paused=false;
            player.dispatchEvent(new Event('play'));
            return Promise.resolve();
          };
        }""")
        def snapshot():
            return page.evaluate("""() => {
              const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
              return {history:s.history||[],favorites:s.favorites||[]};
            }""")
        before=snapshot()
        song=page.locator("#listening-card").get_attribute("aria-label")
        play=page.locator("#stage-play")
        play.focus()
        for attempt in (1,2):
            page.keyboard.press("Enter")
            page.wait_for_function("""count =>
              window.__manualPolicyAttempts===count &&
              document.querySelector('#audio-status')?.textContent
                ?.includes('Browser blocked playback')
            """,arg=attempt,timeout=TIMEOUT)
            require(page.locator("#stage-play").get_attribute("aria-label")=="Play preview",
                    "Manual permission denial did not restore Play")
            require("Check media permissions" in page.locator("#continuity-hint").inner_text(),
                    "Manual browser permission denial lacks helpful instructions")
            require(page.locator("#preview-recovery").is_hidden(),
                    "Browser permission denial was mislabeled as a failed provider stream")
            require(page.locator("#stop-session").is_hidden(),
                    "Permission denial failed to stop continuous listening")
            require(page.locator("#listening-card").get_attribute("aria-label")==song,
                    "Permission denial skipped an unheard recording")
            require(page.evaluate("""() => {
              const player=document.querySelector('#player');
              return player.paused && !player.getAttribute('src');
            }"""),"Permission-denied audio was left loaded")
            require(snapshot()==before,"Manual denied playback recorded a Keep or Pass")
        page.keyboard.press("Enter")
        page.wait_for_function("""() =>
          window.__manualPolicyAttempts===3 &&
          document.querySelector('#stage-play')
            ?.getAttribute('aria-label')==='Pause preview'
        """,timeout=TIMEOUT)
        require(page.locator("#stop-session").is_hidden(),
                "Permission retry immediately restarted denied continuous listening")
        require(page.locator("#listening-card").get_attribute("aria-label")==song,
                "Successful manual retry replaced the unheard song")
        require("Browser blocked playback" not in page.locator("#audio-status").inner_text(),
                "Successful retry retained permission-denial status")
        require(page.evaluate("document.activeElement?.id==='stage-play'"),
                "Manual permission retry lost keyboard focus")
        require(snapshot()==before,"Successful permission retry created a phantom vote")
        require(not errors,"Manual permission denial exceptions: "+"; ".join(errors))
        print(f"PASS {label}: two browser denials, neutral same-song keyboard retry")
    except Exception:
        try:
            info=page.evaluate("""() => ({
              attempts:window.__manualPolicyAttempts,
              status:document.querySelector('#audio-status')?.textContent,
              hint:document.querySelector('#continuity-hint')?.textContent,
              play:document.querySelector('#stage-play')?.getAttribute('aria-label'),
              song:document.querySelector('#listening-card')?.getAttribute('aria-label')
            })""")
            print(f"DEBUG {label}: "+json.dumps(info),flush=True)
        except Exception:
            pass
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()


def check_autoplay_permission_block_keeps_song(browser, base):
    """Autoplay permission denial must hold the next song without creating a vote.

    Use a controlled media element, not a codec/decoder-dependent WAV. Native
    decoding and HTTP media recovery are exercised by the separate tests.
    """
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"autoplay-policy-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        # A named search provides many deterministic fictional recordings.
        page.evaluate("""() => {
          const search=document.querySelector('#music-search');
          search.value='Fixture';
          search.dispatchEvent(new Event('input',{bubbles:true}));
          document.querySelector('#music-search-form').dispatchEvent(
            new Event('submit',{bubbles:true,cancelable:true}));
        }""")
        page.wait_for_function("""() =>
          Boolean(document.querySelector('#stage-play')) &&
          Number(document.querySelector('#queue-count')?.textContent||0)>=3
        """,timeout=TIMEOUT)
        # Isolate browser permission logic from third-party codecs. The mock
        # implements only the media operations the app actually uses, retaining
        # native button clicks, async provider lookups and DOM redraws.
        page.evaluate("""() => {
          const player=document.querySelector('#player');
          let paused=true,src='',position=0;
          Object.defineProperty(player,'paused',{configurable:true,get:()=>paused});
          Object.defineProperty(player,'src',{configurable:true,
            get:()=>src,set:value=>{src=String(value||'');}});
          Object.defineProperty(player,'currentTime',{configurable:true,
            get:()=>position,set:value=>{position=Number(value)||0;}});
          const remove=player.removeAttribute.bind(player);
          player.removeAttribute=function(name) {
            if(name==='src'){src='';return;}
            return remove(name);
          };
          player.load=function(){};
          player.pause=function(){
            paused=true;
            player.dispatchEvent(new Event('pause'));
          };
          player.play=function(){
            paused=false;
            player.dispatchEvent(new Event('play'));
            return Promise.resolve();
          };
          window.__autoplayPolicyEvents=[];
          window.__autoPolicyCalls=0;
        }""")
        def choices():
            return page.evaluate("""() => {
              const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
              return {history:s.history||[],favorites:s.favorites||[]};
            }""")
        before=choices()
        page.locator("#stage-play").click()
        page.wait_for_function("""() => document.querySelector('#stage-play')
          ?.getAttribute('aria-label')==='Pause preview'""",timeout=TIMEOUT)
        first_song=page.locator("#listening-card").get_attribute("aria-label")
        require(page.locator("#stop-session").is_visible(),
                "Manual Play did not start continuous listening")
        page.evaluate("""() => {
          const player=document.querySelector('#player');
          const permittedPlay=player.play.bind(player);
          const requiredHistoryLength=
            (JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}').history||[]).length+1;
          window.__blockAutomaticOnce=true;
          player.play=function(){
            const history=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}').history||[];
            if(window.__blockAutomaticOnce && history.length>=requiredHistoryLength){
              window.__blockAutomaticOnce=false;
              window.__autoPolicyCalls++;
              window.__autoplayPolicyEvents.push('automatic play denied');
              player.play=permittedPlay; // Subsequent actual user activation works.
              return Promise.reject(new DOMException(
                'Playback requires user activation','NotAllowedError'));
            }
            return permittedPlay();
          };
        }""")
        # Only the intentional Pass may change listening choices.
        page.locator('#listening-card [data-action="pass"]').click(timeout=TIMEOUT)
        page.wait_for_function("""() =>
          (JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}').history||[]).length>=1
        """,timeout=TIMEOUT)
        page.wait_for_function("""() =>
          window.__autoPolicyCalls===1 &&
          document.querySelector('#audio-status')?.textContent
            ?.includes('Autoplay blocked')""",timeout=TIMEOUT)
        blocked_song=page.locator("#listening-card").get_attribute("aria-label")
        require(blocked_song!=first_song,"Pass did not select another song")
        require(page.locator("#stage-play").get_attribute("aria-label")=="Play preview",
                "Blocked autoplay did not restore main Play")
        require("Press Play" in page.locator("#continuity-hint").inner_text(),
                "Autoplay denial has no persistent manual Play instruction")
        require(page.locator("#stop-session").is_hidden(),
                "Autoplay denial did not stop continuous listening")
        require(page.locator("#preview-recovery").is_hidden(),
                "Browser permission denial was mislabeled as a broken stream")
        require(page.evaluate("""() => {
          const player=document.querySelector('#player');
          return player.paused && !player.getAttribute('src');
        }"""),"Automatic playback denial did not clear active media")
        mid=choices()
        require(len(mid["history"])==len(before["history"])+1 and
                mid["history"][-1]["action"]=="pass" and
                mid["favorites"]==before["favorites"],
                "Autoplay denial created votes beyond the deliberate Pass")
        require(page.locator("#listening-card").get_attribute("aria-label")==blocked_song,
                "Autoplay denial skipped the next unheard recording")
        play=page.locator("#stage-play")
        play.focus()
        page.keyboard.press("Enter")
        page.wait_for_function("""() => document.querySelector('#stage-play')
          ?.getAttribute('aria-label')==='Pause preview'""",timeout=TIMEOUT)
        require(page.locator("#stop-session").is_hidden(),
                "Manual permission recovery restarted the blocked auto session")
        require(page.locator("#listening-card").get_attribute("aria-label")==blocked_song,
                "Manual permission recovery changed the unheard recording")
        # Late ended events must never advance a currently playing different
        # recording just because an earlier source was disposed.
        page.evaluate("""() => document.querySelector('#player')
          .dispatchEvent(new Event('ended'))""")
        require(page.locator("#listening-card").get_attribute("aria-label")==blocked_song,
                "Stale ended event skipped the resumed recording")
        require("Autoplay blocked" not in page.locator("#audio-status").inner_text(),
                "Manual Play did not clear the stale permission warning")
        require(page.evaluate("document.activeElement?.id==='stage-play'"),
                "Manual permission recovery lost keyboard focus")
        require(choices()==mid,"Manual recovery changed Keep/Pass history")
        require(not errors,"Autoplay denial page exceptions: "+"; ".join(errors))
        print(f"PASS {label}: intentional Pass, blocked next autoplay, same-song manual recovery")
    except Exception:
        try:
            info=page.evaluate("""() => ({
              attempts:window.__autoPolicyCalls,
              events:window.__autoplayPolicyEvents,
              status:document.querySelector('#audio-status')?.textContent,
              hint:document.querySelector('#continuity-hint')?.textContent,
              play:document.querySelector('#stage-play')?.getAttribute('aria-label'),
              song:document.querySelector('#listening-card')?.getAttribute('aria-label'),
              history:JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}').history?.length
            })""")
            print(f"DEBUG {label}: "+json.dumps(info),flush=True)
        except Exception:
            pass
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()


def check_main_play_retries_terminal_media_error(browser, base):
    """The primary Play button must not reuse a failed cached preview URL."""
    import io
    import wave
    sample=io.BytesIO()
    with wave.open(sample,"wb") as writer:
        writer.setnchannels(1)
        writer.setsampwidth(2)
        writer.setframerate(44100)
        writer.writeframes(bytes(2*44100*12))
    silence=sample.getvalue()
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    origin=urlsplit(base).netloc
    requests={"metadata":0}
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    def counted_deezer(route):
        if urlsplit(route.request.url).path.startswith("/track/"):
            requests["metadata"]+=1
        return mock_deezer(route)
    context.route("https://api.deezer.com/**",counted_deezer)
    context.route("https://cdn-preview.dzcdn.net/**",lambda route:
        route.fulfill(status=200,content_type="audio/wav",body=silence,
                      headers={"access-control-allow-origin":"*"}))
    label=f"main-play-terminal-retry-{browser.browser_type.name}"
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        before=page.evaluate("""() => {
          const state=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
          return {favorites:state.favorites||[],history:state.history||[]};
        }""")
        play=page.locator("#stage-play")
        play.click()
        page.wait_for_function("""() => {
          const button=document.querySelector('#stage-play');
          const status=document.querySelector('#audio-status')?.textContent||'';
          return button?.getAttribute('aria-label')==='Pause preview' &&
            !status.includes('Finding the recording');
        }""",timeout=TIMEOUT)
        require(requests["metadata"]>=1,"First Play did not request preview metadata")

        # A mid-stream media error gets a single transparent URL refresh.
        # After recovery succeeds, a second error is terminal for that attempt.
        page.evaluate("""() =>
          document.querySelector('#player').dispatchEvent(new Event('error'))""")
        page.wait_for_function("""() => {
          const button=document.querySelector('#stage-play');
          const status=document.querySelector('#audio-status')?.textContent||'';
          return button?.getAttribute('aria-label')==='Pause preview' &&
            !status.includes('Finding the recording');
        }""",timeout=TIMEOUT)
        require(requests["metadata"]>=2,
                "A media error did not request its allowed fresh URL")
        # Firefox may rerender the listening card while provider results
        # arrive; activate the current live Pause control synchronously instead
        # of using a pointer click on an element repeatedly detached mid-scroll.
        page.evaluate("""() => {
          const button=document.querySelector('#stage-play');
          if(button?.getAttribute('aria-label')!=='Pause preview')
            throw new Error('Recovered preview is not ready to pause');
          button.click();
        }""")
        require(page.evaluate("document.querySelector('#player').paused"),
                "Pausing preview did not end playback")
        page.evaluate("""() =>
          document.querySelector('#player').dispatchEvent(new Event('error'))""")
        recovery=page.locator("#preview-recovery")
        recovery.wait_for(state="visible",timeout=TIMEOUT)
        require(play.get_attribute("aria-label")=="Play preview",
                "Terminal failure did not restore main Play")
        # Compare against the song actually in failure state. Discovery can
        # legitimately refresh its opening card before manual playback settles.
        song=page.locator("#listening-card").get_attribute("aria-label")
        failed_count=requests["metadata"]
        play.focus()
        page.keyboard.press("Enter")
        page.wait_for_function("""() => {
          const button=document.querySelector('#stage-play');
          const status=document.querySelector('#audio-status')?.textContent||'';
          return button?.getAttribute('aria-label')==='Pause preview' &&
            !status.includes('Finding the recording');
        }""",timeout=TIMEOUT)
        require(requests["metadata"]>failed_count,
                "Main Play reused the cached failed URL instead of refreshing Deezer metadata")
        require(recovery.is_hidden(),
                "Successful Play did not clear the previous preview failure")
        require(page.evaluate("document.activeElement?.id==='stage-play'"),
                "Retrying via main Play lost keyboard focus")
        require(page.locator("#listening-card").get_attribute("aria-label")==song,
                "Replay changed the current song unexpectedly")
        after=page.evaluate("""() => {
          const state=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
          return {favorites:state.favorites||[],history:state.history||[]};
        }""")
        require(after==before,"Main Play recovery created a phantom Keep or Pass")
        require(not errors,"Terminal retry browser errors: "+"; ".join(errors))
        print(f"PASS {label}: terminal failure, fresh Play metadata, same song, no votes")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()


def check_media_error_refresh_cancellation(browser, base):
    """A recoverable media error must expose Cancel and abort an obsolete retry."""
    import io
    import wave
    sample=io.BytesIO()
    with wave.open(sample,"wb") as writer:
        writer.setnchannels(1)
        writer.setsampwidth(2)
        writer.setframerate(44100)
        writer.writeframes(bytes(2*44100*12))
    silence=sample.getvalue()
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    context.route("https://cdn-preview.dzcdn.net/**",lambda route:
        route.fulfill(status=200,content_type="audio/wav",body=silence,
                      headers={"access-control-allow-origin":"*"}))
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        before=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {history:s.history||[],favorites:s.favorites||[]};
        }""")
        page.locator("#stage-play").click()
        page.wait_for_function("""() => {
          const button=document.querySelector('#stage-play');
          const status=document.querySelector('#audio-status')?.textContent||'';
          return button?.getAttribute('aria-label')==='Pause preview' &&
            !status.includes('Finding the recording');
        }""",timeout=TIMEOUT)
        # Only the recovery request is held. The initial Play used a playable
        # 30-second original silence fixture, no third-party audio.
        page.evaluate("""() => {
            const append=document.head.append.bind(document.head);
            window.__mediaErrorFlights=[];
            document.head.append=(...nodes)=>{
                for(const node of nodes){
                    const url=node?.src ? new URL(node.src,location.href) : null;
                    if(url?.hostname==='api.deezer.com' &&
                       url.pathname.startsWith('/track/')){
                        const flight={
                            callback:url.searchParams.get('callback'),
                            removed:false
                        };
                        const remove=node.remove.bind(node);
                        node.remove=()=>{flight.removed=true;return remove();};
                        window.__mediaErrorFlights.push(flight);
                    } else append(node);
                }
            };
            document.querySelector('#player').dispatchEvent(new Event('error'));
        }""")
        page.wait_for_function("() => window.__mediaErrorFlights.length===1",
                               timeout=TIMEOUT)
        require(page.locator("#stage-play").get_attribute("aria-label")==
                "Cancel loading preview",
                "Media-error recovery was left looking idle instead of cancelable")
        page.locator("#stage-play").click()
        page.wait_for_function("() => window.__mediaErrorFlights[0].removed",
                               timeout=TIMEOUT)
        require(page.locator("#stage-play").get_attribute("aria-label")=="Play preview",
                "Canceling an error recovery did not restore Play")
        require(page.locator("#stop-session").is_hidden(),
                "Canceling an error recovery kept continuous playback active")
        page.evaluate("""() => {
            const cb=window.__mediaErrorFlights[0].callback;
            window[cb]?.({id:9100001,
                preview:'https://fixture.invalid/stale-recovery.mp3'});
        }""")
        require(page.locator("#preview-recovery").is_hidden(),
                "Canceled media error recovery showed a stale failure")
        require(page.evaluate("""() => {
            const audio=document.querySelector('#player');
            return audio.paused && !audio.getAttribute('src');
        }"""),"An obsolete error recovery retained or restarted audio")
        page.locator("#stage-play").click()
        page.wait_for_function("() => window.__mediaErrorFlights.length===2",
                               timeout=TIMEOUT)
        require(page.evaluate("""() =>
            window.__mediaErrorFlights[1].callback !==
            window.__mediaErrorFlights[0].callback"""),
            "Fresh Play reused the canceled recovery callback")
        page.locator("#stage-play").click()
        page.wait_for_function("() => window.__mediaErrorFlights[1].removed",
                               timeout=TIMEOUT)
        after=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return {history:s.history||[],favorites:s.favorites||[]};
        }""")
        require(after==before,"Retry/cancel changed Keep/Pass history")
        require(not errors,"Media error recovery page errors: "+"; ".join(errors))
        print(f"PASS {browser.browser_type.name}: canceled media error refresh cannot restart sound")
    except Exception:
        screenshot(page,"FAILED-media-error-refresh-cancel")
        raise
    finally:
        context.close()


def check_tune_lab_keyboard_continuity(browser, base):
    """Start, answer, mood and Next must preserve a usable keyboard position."""
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.locator('#listening-card [data-action="like"]').click()
        page.wait_for_function("""() => {
            const state=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return state.favorites?.length===1 && state.history?.length===1;
        }""",timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="quiz"]').click()
        start=page.locator('[data-action="quiz-start"]')
        start.focus()
        page.keyboard.press("Enter")
        page.locator('[data-quiz-answer]').first.wait_for(state="visible",timeout=TIMEOUT)
        require(page.evaluate("""() => document.activeElement?.hasAttribute(
            'data-quiz-answer')"""),"Tune Lab Start abandoned keyboard focus")
        # The browser can silently drop storage writes. The same question must
        # remain retryable, with no score or answer revealed until verified.
        page.evaluate("""() => {
          const original=Storage.prototype.setItem;
          window.__restoreQuizStorage=()=>{Storage.prototype.setItem=original;};
          Storage.prototype.setItem=function(key,value) {
            if(key==='aftertone:tune-lab:v1')return;
            return original.call(this,key,value);
          };
        }""")
        page.keyboard.press("Enter")
        require(page.get_by_text("Your answer was not confirmed as saved",exact=False).is_visible(),
                "Silent quiz write failure did not expose a retry message")
        require(page.locator("#quiz-feedback").count()==0 and
                page.locator("[data-quiz-answer]:not([disabled])").count()>0,
                "Failed quiz write revealed a result or disabled retries")
        require(page.evaluate("""() => {
          const stats=JSON.parse(localStorage.getItem('aftertone:tune-lab:v1')||'{}');
          return !stats.answered && document.activeElement?.hasAttribute('data-quiz-answer');
        }"""),"Failed quiz write changed the score or lost focus")
        page.evaluate("window.__restoreQuizStorage()")
        page.keyboard.press("Enter")
        feedback=page.locator("#quiz-feedback")
        feedback.wait_for(state="visible",timeout=TIMEOUT)
        require(page.evaluate("document.activeElement?.id==='quiz-feedback'"),
                "Disabled answer button stranded focus instead of announcing feedback")
        require(feedback.get_attribute("role")=="status",
                "Answer feedback has no concise accessible status")
        require(page.locator("[data-quiz-answer]:not([disabled])").count()==0,
                "A completed quiz retained active answer buttons")
        require(page.locator(".quiz-moods [data-quiz-mood]").count()==6,
                "Tune Lab moods disappeared after answer")
        page.keyboard.press("Tab")
        require(page.evaluate("document.activeElement?.dataset.quizMood==='Bright'"),
                "Tab from answer feedback did not enter the mood group")
        page.keyboard.press("Enter")
        require(page.evaluate("""() =>
            document.activeElement?.dataset.quizMood==='Bright' &&
            document.activeElement?.getAttribute('aria-pressed')==='true'"""),
            "Selecting a mood failed to retain focus and pressed state")
        page.keyboard.press("Tab")
        require(page.evaluate("document.activeElement?.dataset.quizMood==='Warm'"),
                "Keyboard navigation could not move to a neighboring mood")
        page.keyboard.press("Enter")
        require(page.evaluate("""() => {
            const selected=[...document.querySelectorAll('.quiz-moods [aria-pressed="true"]')];
            return selected.length===1 && selected[0].dataset.quizMood==='Warm' &&
                document.activeElement===selected[0];
        }"""),"Switching moods did not update pressed state or retain focus")
        stats=page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:tune-lab:v1')||'{}')""")
        require(stats.get("answered")==1,
                "Changing moods recorded duplicate quiz answers")
        next_button=page.locator('[data-action="quiz-next"]')
        next_button.focus()
        page.keyboard.press("Enter")
        page.locator('[data-quiz-answer]').first.wait_for(state="visible",timeout=TIMEOUT)
        require(page.evaluate("""() =>
            document.activeElement?.hasAttribute('data-quiz-answer')"""),
            "Next question removed the focused button without moving into new answers")
        require(page.locator("#quiz-feedback").count()==0,
                "Next question retained the previous answer's feedback")
        final=page.evaluate("""() => JSON.parse(
            localStorage.getItem('aftertone:session:v1')||'{}')""")
        require(len(final.get("history",[]))==1 and
                len(final.get("favorites",[]))==1,
                "Tune Lab keyboard interactions created an extra Keep/Pass")
        require(final["savedTracks"][0]["mood"]=="Warm",
                "Mood was not persisted on the saved track")
        # Simulate a saved song whose original history was cleared or which
        # was saved from a tournament instead of a discovery vote.
        page.evaluate("""() => {
          const key='aftertone:session:v1';
          const s=JSON.parse(localStorage.getItem(key));
          s.history=[];
          localStorage.setItem(key,JSON.stringify(s));
        }""")
        page.reload(wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="quiz"]').click()
        page.locator('[data-action="quiz-start"]').click()
        page.locator('[data-quiz-answer]').first.click()
        page.locator("#quiz-feedback").wait_for(state="visible",timeout=TIMEOUT)
        require(page.locator('[data-quiz-mood="Warm"]').get_attribute("aria-pressed")=="true",
                "Saved mood disappeared after reload with no listening history")
        page.locator('[data-quiz-mood="Dreamy"]').click()
        repaired=page.evaluate("""() => JSON.parse(localStorage.getItem('aftertone:session:v1'))""")
        require(repaired["history"]==[] and repaired["favorites"]==final["favorites"] and
                repaired["savedTracks"][0]["mood"]=="Dreamy",
                "Mood-only update fabricated a vote or failed to persist")
        page.locator('#main-nav button[data-view="collection"]').click()
        require(page.locator('#collection-mood option').get_by_text('Dreamy (1)',exact=True).count()==1 or
                "Dreamy (1)" in page.locator('#collection-mood').inner_text(),
                "Saved-only mood was not available in Collection filters")
        require(not errors,"Tune Lab browser errors: "+"; ".join(errors))
        print(f"PASS {browser.browser_type.name}: Tune Lab keyboard question, feedback, moods and next")
    except Exception:
        screenshot(page,"FAILED-tune-lab-focus")
        raise
    finally:
        context.close()




def check_duel_preview_failure_retry(browser, base):
    """Failed mystery previews must retain a private, accessible retry message.

    No live provider music or rights are asserted; all metadata is fictional.
    """
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    state={"limited":False,"requests":0}
    def provider(route):
        parsed=urlsplit(route.request.url)
        if parsed.path.startswith("/track/"):
            state["requests"]+=1
            if state["limited"]:
                callback=parse_qs(parsed.query).get("callback",[""])[0]
                require(re.fullmatch(r"__aftertoneDeezer_\d+",callback),
                        "Unexpected synthetic provider callback")
                payload={"error":{"code":429,"message":"Fixture preview rate limit"}}
                route.fulfill(status=200,content_type="application/javascript",
                              body=f"window[{json.dumps(callback)}]({json.dumps(payload)});")
                return
        return mock_deezer(route)
    context.route("https://api.deezer.com/**",provider)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"duels-preview-retry-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count(): close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="duels"]').click()
        page.locator('#duel-size').select_option('4')
        page.locator('[data-duel-theme="mystery"]').click()
        page.locator('[data-duel-action="create"]').click()
        page.locator('#duel-active-event [data-duel-play]').first.wait_for(
            state='visible',timeout=TIMEOUT)
        # Prevent browser decoder and CDN behavior from interfering with
        # provider quota and permission regression checks.
        page.evaluate("""() => {
          const player=document.querySelector('#player');
          let paused=true,src='',position=0;
          Object.defineProperty(player,'paused',{configurable:true,get:()=>paused});
          Object.defineProperty(player,'src',{configurable:true,
            get:()=>src,set:v=>{src=String(v||'');}});
          Object.defineProperty(player,'currentTime',{configurable:true,
            get:()=>position,set:v=>{position=Number(v)||0;}});
          const remove=player.removeAttribute.bind(player);
          player.removeAttribute=function(name){
            if(name==='src'){src='';return;}
            return remove(name);
          };
          player.load=function(){};
          player.pause=function(){paused=true;player.dispatchEvent(new Event('pause'));};
          player.play=function(){
            paused=false;player.dispatchEvent(new Event('play'));
            return Promise.resolve();
          };
        }""")
        def snapshot():
            return page.evaluate("""() => ({
              session:localStorage.getItem('aftertone:session:v1'),
              duels:localStorage.getItem('aftertone:duels:v1'),
            })""")
        before=snapshot()
        first=page.locator('#duel-active-event [data-duel-play]').first
        second=page.locator('#duel-active-event [data-duel-play]').nth(1)
        state["limited"]=True
        first.focus()
        page.keyboard.press('Enter')
        feedback=page.locator('#duel-preview-feedback')
        page.wait_for_function("""() =>
          document.querySelector('#duel-preview-feedback')?.textContent
            ?.includes('temporarily limiting previews')
        """,timeout=TIMEOUT)
        require('no vote was recorded' in feedback.inner_text().lower(),
                'Quota warning failed to reassure a neutral retry')
        require(first.get_attribute('aria-label')=='Retry contender A preview',
                'Failed first contender did not expose keyboard-accessible Retry')
        require('Deezer requests limited' in page.locator('#duel-now-playing').inner_text(),
                'Quota failure incorrectly displayed as Paused or untouched')
        require('Fixture Artist' not in feedback.inner_text() and
                'Fixture Melody' not in feedback.inner_text(),
                'Mystery preview failure revealed track identity')
        require(before==snapshot(), 'Preview failure unexpectedly changed saved votes')

        state["limited"]=False
        prev=state["requests"]
        page.keyboard.press('Enter')
        page.wait_for_function("""() =>
          document.querySelector('#duel-active-event [data-duel-play]')
            ?.getAttribute('aria-label')==='Pause contender A preview'
        """,timeout=TIMEOUT)
        require(state["requests"]>prev,'Retry failed to request fresh Deezer metadata')
        require(feedback.inner_text().strip()=='',
                'Successful retry left a stale error announcement')
        require(before==snapshot(),'Retry silently changed Music Duels or saved listening choices')

        # A second contender can be denied by the user's browser rather than
        # the music provider. It must also remain retryable with no false vote.
        page.evaluate("""() => {
          const player=document.querySelector('#player');
          const permitted=player.play.bind(player);
          let deny=true;
          player.play=function(){
            if(deny){deny=false;return Promise.reject(new DOMException(
              'Preview requires permission','NotAllowedError'));}
            return permitted();
          };
        }""")
        second.focus()
        page.keyboard.press('Enter')
        page.wait_for_function("""() =>
          document.querySelector('#duel-preview-feedback')?.textContent
            ?.includes('browser blocked contender B')
        """,timeout=TIMEOUT)
        require(second.get_attribute('aria-label')=='Retry contender B preview',
                'Blocked contender did not provide a retry action')
        require('Browser blocked preview' in page.locator('#duel-now-playing').inner_text(),
                'Browser permission denial was mistaken for a paused preview')
        require(before==snapshot(),'Browser permission denial created a vote')
        page.keyboard.press('Enter')
        page.wait_for_function("""() =>
          document.querySelectorAll('#duel-active-event [data-duel-play]')[1]
            ?.getAttribute('aria-label')==='Pause contender B preview'
        """,timeout=TIMEOUT)
        require(feedback.inner_text().strip()=='',
                'Permission retry left a stale error announcement')
        require(before==snapshot(),'Permission recovery altered saved choices')
        require(not errors,'Duels preview browser errors: '+'; '.join(errors))
        print(f"PASS {label}: rate limit, media policy, keyboard retry and mystery privacy")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_collection_preview_a11y_and_timeupdate(browser, base):
    """Saved previews update their spoken action without rescanning every time tick."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    label=f"collection-preview-a11y-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator('#listening-card').wait_for(state='visible',timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.evaluate("""() => {
          const key='aftertone:session:v1';
          const state=JSON.parse(localStorage.getItem(key));
          state.favorites=Array.from({length:12},(_,i)=>'deezer:'+(9100001+i));
          state.savedTracks=Array.from({length:12},(_,i)=>({
            id:'deezer:'+(9100001+i),source:'deezer',
            title:'Fixture Melody '+String(i+1).padStart(2,'0'),
            artist:'Fixture Artist '+String(i+1).padStart(2,'0'),
            genre:'pop',artwork:null,
          }));
          localStorage.setItem(key,JSON.stringify(state));
        }""")
        page.reload(wait_until='load',timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        page.locator('[data-preview="deezer:9100001"]').wait_for(
            state='visible',timeout=TIMEOUT)
        require(page.locator('[data-preview]').count()==12,
                'Fixture saved songs failed to render in Collection')
        page.evaluate("""() => {
          const player=document.querySelector('#player');
          let paused=true,src='',position=2;
          Object.defineProperty(player,'paused',{configurable:true,get:()=>paused});
          Object.defineProperty(player,'src',{configurable:true,
            get:()=>src,set:value=>{src=String(value||'');}});
          Object.defineProperty(player,'currentTime',{configurable:true,
            get:()=>position,set:value=>{position=Number(value)||0;}});
          const remove=player.removeAttribute.bind(player);
          player.removeAttribute=function(name){
            if(name==='src'){src='';return;}
            return remove(name);
          };
          player.load=function(){};
          player.pause=function(){paused=true;player.dispatchEvent(new Event('pause'));};
          player.play=function(){
            paused=false;player.dispatchEvent(new Event('play'));
            return Promise.resolve();
          };
          window.__previewQueries=0;
          const originalQuery=document.querySelectorAll.bind(document);
          document.querySelectorAll=function(selector){
            if(selector==='[data-preview], [data-duel-play]')
              window.__previewQueries++;
            return originalQuery(selector);
          };
        }""")
        def preview():
            return page.locator('[data-preview="deezer:9100001"]')
        require(preview().get_attribute('aria-label')=='Listen to Fixture Melody 01',
                'Initial Collection preview has the wrong accessible song label')
        snapshot=page.evaluate("localStorage.getItem('aftertone:session:v1')")
        preview().focus()
        page.keyboard.press('Enter')
        page.wait_for_function("""() =>
          document.querySelector('[data-preview="deezer:9100001"]')
            ?.getAttribute('aria-label')==='Pause Fixture Melody 01 preview'
        """,timeout=TIMEOUT)
        require('Ⅱ Pause' in preview().inner_text(),
                'Collection Play did not expose its new Pause action')
        require(page.locator('[data-preview="deezer:9100002"]').get_attribute('aria-label')
                =='Listen to Fixture Melody 02',
                'Playing one recording altered another preview label')

        page.evaluate("""() => {
          window.__previewQueries=0;
          const audio=document.querySelector('#player');
          for(let n=0;n<12;n++)audio.dispatchEvent(new Event('timeupdate'));
        }""")
        require(page.evaluate("window.__previewQueries") == 0,
                'Media timeupdates reselected every Collection preview control')
        # A render replaces the Collection grid. The cache must be invalidated.
        page.locator('#sort-select').select_option('title')
        require(preview().get_attribute('aria-label')=='Pause Fixture Melody 01 preview',
                'Collection rerender lost the active Pause accessible name')
        preview().click()
        page.wait_for_function("""() =>
          document.querySelector('[data-preview="deezer:9100001"]')
            ?.getAttribute('aria-label')==='Listen to Fixture Melody 01'
        """,timeout=TIMEOUT)

        # The saved queue shares the same media element but never rates tracks.
        page.locator('[data-action="saved-playback-start"][data-kind="collection"]:not([data-shuffle])').click()
        page.wait_for_function("""() => document.querySelector('#saved-playback-toggle')?.textContent==='Pause'""",timeout=TIMEOUT)
        require(page.locator('#saved-playback-title').inner_text()=='Fixture Melody 01',
                'Saved queue did not start in saved order')
        page.evaluate("""() => {
          const audio=document.querySelector('#player');
          audio.currentTime=22;audio.dispatchEvent(new Event('timeupdate'));
        }""")
        page.wait_for_function("""() => document.querySelector('#saved-playback-title')?.textContent==='Fixture Melody 02' &&
          document.querySelector('#saved-playback-toggle')?.textContent==='Pause'""",timeout=TIMEOUT)
        page.locator('#saved-playback-toggle').click()
        require(page.locator('#saved-playback-toggle').inner_text()=='Play','Queue pause failed')
        page.locator('#saved-playback-prev').click()
        page.wait_for_function("""() => document.querySelector('#saved-playback-title')?.textContent==='Fixture Melody 01' &&
          document.querySelector('#saved-playback-toggle')?.textContent==='Pause'""",timeout=TIMEOUT)
        page.locator('[data-action="saved-playback-stop"]').click()
        require(not page.locator('#saved-playback-panel').is_visible(),'Queue stop failed')
        page.locator('#smart-playlist-select').select_option('genre:pop')
        page.locator('[data-action="saved-playback-start"][data-kind="smart"]:not([data-shuffle])').click()
        page.wait_for_function("""() => document.querySelector('#saved-playback-toggle')?.textContent==='Pause'""",timeout=TIMEOUT)
        require('pop' in page.locator('#saved-playback-status').inner_text().lower(),
                'Smart Mix did not start its selected queue')
        page.locator('[data-action="saved-playback-stop"]').click()
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==snapshot,
                'Saved playback or Smart Mix changed progress')
        require(page.locator('.rediscovery-plan').count()==3 and
                page.locator('[data-rediscovery="unfamiliar-keeps"]').is_disabled(),
                'Rediscovery invented unfamiliar evidence')
        first_keeps=page.locator('[data-rediscovery="first-keeps"]')
        first_keeps.focus()
        page.keyboard.press("Enter")
        page.wait_for_function("""() => document.querySelector('#saved-playback-toggle')?.textContent==='Pause'""",timeout=TIMEOUT)
        require(page.locator('#saved-playback-title').inner_text()=='Fixture Melody 01' and
                'First Keeps · 1 of 10' in page.locator('#saved-playback-status').inner_text(),
                'Rediscovery did not honor bounded saved order')
        page.locator('#saved-playback-next').click()
        page.wait_for_function("""() => document.querySelector('#saved-playback-title')?.textContent==='Fixture Melody 02' &&
          document.querySelector('#saved-playback-toggle')?.textContent==='Pause'""",timeout=TIMEOUT)
        page.locator('[data-action="saved-playback-stop"]').click()
        require(page.evaluate("document.activeElement?.dataset?.rediscovery")=="first-keeps" and
                not page.locator('#saved-playback-panel').is_visible(),
                'Rediscovery stop did not restore focus or close player')
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==snapshot,
                'Rediscovery playback manufactured choices or changed saved songs')

        
        # Pending browser playback should announce Cancel, then restore Listen
        # after a second activation without affecting saved history.
        page.evaluate("""() => {
          const player=document.querySelector('#player');
          player.play=function(){
            return new Promise(resolve=>{window.__finishCollectionPlay=resolve;});
          };
        }""")
        preview().focus()
        page.keyboard.press('Enter')
        page.wait_for_function("""() =>
          document.querySelector('[data-preview="deezer:9100001"]')
            ?.getAttribute('aria-label')==='Cancel loading Fixture Melody 01 preview'
        """,timeout=TIMEOUT)
        page.keyboard.press('Enter')
        page.wait_for_function("""() =>
          document.querySelector('[data-preview="deezer:9100001"]')
            ?.getAttribute('aria-label')==='Listen to Fixture Melody 01'
        """,timeout=TIMEOUT)
        page.evaluate("window.__finishCollectionPlay?.()")
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==snapshot,
                'Play, Pause and Cancel unexpectedly changed saved listening choices')
        require(not errors,'Collection preview browser errors: '+'; '.join(errors))
        print(f"PASS {label}: correct Play/Pause/Cancel labels and no timeupdate grid churn")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()


def check_duels_keyboard_continuity(browser, base):
    """A real keyboard can start, finish, close and reopen a Music Duels bracket."""
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="duels"]').click()
        page.locator("#duel-size").select_option("4")
        page.wait_for_function("""() => {
            const button=document.querySelector('[data-duel-action="create"]');
            return button && !button.disabled;
        }""",timeout=TIMEOUT)
        page.locator('[data-duel-action="create"]').focus()
        page.keyboard.press("Enter")
        page.locator("#duel-active-event [data-duel-vote]").first.wait_for(
            state="visible",timeout=TIMEOUT)
        require(page.evaluate("""() => document.activeElement ===
            document.querySelector('#duel-active-event [data-duel-play]')"""),
            "Starting a bracket left focus on the removed Start button")
        for round_index in range(4):
            vote=page.locator("#duel-active-event [data-duel-vote]").first
            vote.focus()
            page.keyboard.press("Enter")
            if round_index<3:
                require(page.evaluate("""() => document.activeElement ===
                    document.querySelector('#duel-active-event [data-duel-play]')"""),
                    "Voting did not focus the next playable contender")
            else:
                page.locator("#duel-podium-heading").wait_for(state="visible",
                                                              timeout=TIMEOUT)
                require(page.evaluate("""() => document.activeElement?.id ===
                    'duel-podium-heading'"""),
                    "Final vote left focus behind instead of announcing the podium")
        period=page.locator("#duel-season")
        period.focus()
        page.evaluate("""() => document.querySelector('#duel-season')
            .dispatchEvent(new Event('change',{bubbles:true}))""")
        require(page.evaluate("document.activeElement?.id==='duel-season'"),
                "Hall of Fame rerender discarded the focused period selector")
        page.locator('[data-duel-action="dismiss"]').focus()
        page.keyboard.press("Enter")
        require(page.locator("#duel-active-event").count()==0,
                "Close Bracket failed to close the current bracket")
        require(page.evaluate("""() => document.activeElement?.dataset.duelAction
            === 'open'"""),"Closing a bracket stranded focus")
        page.keyboard.press("Enter")
        require(page.evaluate("document.activeElement?.id==='duel-podium-heading'"),
                "Reopening the finished bracket did not focus the podium")
        # Round-robin league: six unique matchups for four entrants.
        page.locator('#duel-size').select_option('4')
        page.locator('#duel-format').select_option('league')
        require('6 matchups' in page.locator('#duel-format-description').inner_text(),
                'League setup did not explain the match count')
        page.locator('[data-duel-action="create"]').click()
        require(page.locator('#duel-league-heading').inner_text()=='League Standings',
                'League did not open standings')
        before=page.evaluate("localStorage.getItem('aftertone:session:v1')")
        for match_index in range(6):
            page.locator('#duel-active-event [data-duel-vote]').first.focus()
            page.keyboard.press('Enter')
            if match_index<5:
                require(page.locator('#duel-active-event [data-duel-vote]').count()==2,
                        'League ended before every matchup')
        require(page.locator('#duel-podium-heading').count()==1,
                'League did not finish with a podium')
        require(page.locator('.duel-league-table tbody tr').count()==4,
                'League final standings omitted entrants')
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                'League votes changed listening progress')
        page.reload(wait_until='load',timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="duels"]').click()
        require(page.locator('#duel-league-heading').count()==1,
                'Completed league did not survive reload')
        original=page.evaluate("""() => JSON.parse(localStorage.getItem('aftertone:duels:v1')).tournaments.at(-1)""")
        page.locator('#duel-active-event [data-duel-action="rematch"]').click()
        page.locator('#duel-active-event [data-duel-vote]').first.wait_for(state='visible',timeout=TIMEOUT)
        require(page.locator('#duel-active-event [data-duel-vote]').count()==2,
                'Rematch did not open a fresh league')
        require('Previous meetings:' in page.locator('.duel-match-record').inner_text(),
                'Rematch did not show the previous head-to-head result')
        for _ in range(6):
            page.locator('#duel-active-event [data-duel-vote]').first.click()
        require(page.locator('.duel-rivalry-card').count()>=6,
                'Completed league rematch did not generate six rivalries')
        require(page.evaluate("""(prior) => {
            const events=JSON.parse(localStorage.getItem('aftertone:duels:v1')).tournaments;
            return JSON.stringify(events.find(t=>t.id===prior.id))===JSON.stringify(prior) &&
                events.at(-1).id!==prior.id && events.at(-1).status==='complete';
        }""",original),'Rematch overwrote the original event')
        require(page.evaluate("localStorage.getItem('aftertone:session:v1')")==before,
                'Rematch votes changed listening progress')
        require(not errors,"Duels keyboard browser errors: "+"; ".join(errors))
        print(f"PASS {browser.browser_type.name}: Duels bracket, votes, podium, archive and period focus")
    except Exception:
        screenshot(page,"FAILED-duels-keyboard-focus")
        raise
    finally:
        context.close()


def check_challenge_manual_copy_fallback(browser, base):
    """Blocked clipboard paths still let a keyboard user copy the exact ID-only link."""
    context=browser.new_context(viewport={"width":320,"height":740},
                                service_workers="block")
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"challenge-manual-copy-{browser.browser_type.name}"
    try:
        page.add_init_script("""(() => {
          Object.defineProperty(navigator,'clipboard',{configurable:true,
            value:{writeText:async () => {throw new Error('Clipboard denied');}}});
          document.execCommand=()=>false;
        })();""")
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        # Seed one fictional locally saved Deezer track, not private data or audio.
        page.evaluate("""() => {
          const key='aftertone:session:v1';
          const state=JSON.parse(localStorage.getItem(key));
          state.favorites=['deezer:9100001'];
          state.savedTracks=[{id:'deezer:9100001',source:'deezer',
            title:'Fixture Melody 01',artist:'Fixture Artist 01',
            genre:'unknown',mood:'Fresh'}];
          localStorage.setItem(key,JSON.stringify(state));
        }""")
        page.reload(wait_until="load",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="challenges"]').click()
        share=page.locator('[data-action="share-challenge"]')
        require(share.is_enabled(),"Saved fixture recording cannot be shared")
        share.focus()
        page.keyboard.press("Enter")
        field=page.locator('#share-link-value')
        field.wait_for(state="visible",timeout=TIMEOUT)
        link=field.input_value()
        require(parse_qs(urlsplit(link).query).get('challenge')==['v1.deezer:9100001'],
                "Manual share field did not expose the exact public track ID")
        require('session' not in link and 'Fixture' not in link and 'favorite' not in link,
                "Manual sharing exposed personal state or metadata")
        require(page.locator('#modal-root [role="dialog"]').get_attribute('aria-label')
                == 'Copy challenge link',"Manual link dialog is not named")
        require(page.evaluate("""() => {
          const input=document.querySelector('#share-link-value');
          return document.activeElement===input && input.readOnly
            && input.selectionStart===0
            && input.selectionEnd===input.value.length;
        }"""),"Manual link is not selected and ready for keyboard copy")
        page.keyboard.press("Escape")
        require(page.locator('#share-link-value').count()==0,
                "Escape failed to close the manual-copy dialog")
        require(page.evaluate("""() => document.activeElement?.dataset?.action
          ==='share-challenge'"""),"Escape did not return focus to Share")

        # A throwing legacy clipboard method must also clean up and offer the link.
        page.evaluate("""() => {document.execCommand=()=>{throw new Error('Denied');};}""")
        share.focus()
        page.keyboard.press("Enter")
        field.wait_for(state="visible",timeout=TIMEOUT)
        require(field.input_value()==link,"Thrown clipboard error changed the link")
        require(page.locator('body > textarea').count()==0,
                "Temporary clipboard textarea was not removed after an exception")
        page.locator('#modal-root [data-modal="close"]').first.click()
        saved=page.evaluate("""() => {
          const state=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return {favorites:state.favorites,history:state.history};
        }""")
        require(saved['favorites']==['deezer:9100001'] and not saved['history'],
                "Sharing through clipboard fallback mutated listening decisions")
        require(not errors,"Manual sharing browser errors: "+"; ".join(errors))
        print(f"PASS {label}: selectable link, Escape focus, thrown-copy cleanup")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()


def check_shared_deezer_challenge(browser, base):
    """An actual shared link resolves the same song in a fresh browser profile."""
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    try:
        page.add_init_script("""(() => {
          window.__aftertoneSharedCopy='';
          Object.defineProperty(navigator,'clipboard',{configurable:true,
            value:{writeText:async value=>{window.__aftertoneSharedCopy=value;}}});
        })();""")
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.locator('#listening-card [data-action="like"]').click()
        page.wait_for_function("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
            return s.favorites?.length===1 && s.savedTracks?.length===1;
        }""",timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="challenges"]').click()
        share=page.locator('[data-action="share-challenge"]')
        require(share.is_enabled(),"Saved public Deezer favorites cannot be shared")
        share.click()
        page.wait_for_function("() => Boolean(window.__aftertoneSharedCopy)",
                               timeout=TIMEOUT)
        link=page.evaluate("window.__aftertoneSharedCopy")
        encoded=parse_qs(urlsplit(link).query).get("challenge",[""])[0]
        require(encoded.startswith("v1.deezer:9100"),
                "Share Challenge created an invalid or empty provider ID link")
        require("jellyfin" not in link and "aftertone:session" not in link,
                "A shared link must contain public track IDs only")
        # Opening that URL in a new profile cannot rely on the sender's catalog.
        fresh=browser.new_context(viewport={"width":390,"height":844},
                                  service_workers="block")
        fresh.route("**/*",lambda route:route.continue_()
                    if urlsplit(route.request.url).netloc==origin else route.abort())
        fresh.route("https://api.deezer.com/**",mock_deezer)
        other=fresh.new_page()
        other.on("pageerror",lambda error:errors.append(str(error)))
        try:
            other.goto(link,wait_until="load",timeout=TIMEOUT)
            card=other.locator("#listening-card")
            card.wait_for(state="visible",timeout=TIMEOUT)
            require("CHALLENGE 01 / 1" in card.inner_text(),
                    "Fresh visitor didn't load the exact shared recording")
            require("BLIND CHALLENGE" in card.inner_text(),
                    "Shared challenge didn't hide the recording identity")
            require(other.locator('#modal-root [role="dialog"]').count()==0,
                    "Shared visitor must not be blocked by first-run modal")
            state=other.evaluate("""() => JSON.parse(
                localStorage.getItem('aftertone:session:v1')||'{}')""")
            require(not state.get('favorites') and not state.get('history'),
                    "Shared link secretly transferred the sender's personal choices")
            other.locator('#listening-card [data-action="pass"]').click()
            other.locator(".discovery-empty-state").wait_for(state="visible",
                                                              timeout=TIMEOUT)
            require("Challenge Complete" in other.locator(".discovery-empty-state").inner_text(),
                    "Voting on the shared recording didn't complete challenge")
        finally:
            fresh.close()
        page.locator('[data-action="try-challenge"]').click()
        require("challenge=" in page.url and
                parse_qs(urlsplit(page.url).query).get("challenge",[""])[0].startswith("v1.deezer:"),
                "Sample challenge created an invalid shared link")
        require(page.locator("#listening-card").count()==1,
                "Sample challenge must open actual blind discovery")
        require(not errors,"Shared challenge browser exceptions: "+"; ".join(errors))
        print(f"PASS {browser.browser_type.name}: Deezer share, new profile, vote, sample")
    except Exception:
        screenshot(page,"FAILED-shared-challenge")
        raise
    finally:
        context.close()


def check_shared_challenge_outage_recovery(browser, base):
    """Recover shared clips in a new profile: retry, shorten, or exit honestly."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    attempts={"9100001":0}
    def flaky_deezer(route):
        parsed=urlsplit(route.request.url)
        if parsed.path=="/track/9100001":
            attempts["9100001"]+=1
            if attempts["9100001"]==1:
                callback=parse_qs(parsed.query).get("callback",[""])[0]
                route.fulfill(status=200,content_type="application/javascript",
                    body=f'window[{json.dumps(callback)}]({json.dumps({"error":{"code":800,"message":"Temporarily unavailable"}})});')
                return
        if parsed.path in ("/track/9100003","/track/9100004"):
            callback=parse_qs(parsed.query).get("callback",[""])[0]
            route.fulfill(status=200,content_type="application/javascript",
                body=f'window[{json.dumps(callback)}]({json.dumps({"error":{"code":800,"message":"Not currently playable"}})});')
            return
        mock_deezer(route)
    context.route("https://api.deezer.com/**",flaky_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    try:
        # No saved catalog: the first attempt fails, and retry restores the
        # exact shared track without recording a vote or changing the link.
        url=base+"/demo/?challenge=v1.deezer%3A9100001"
        page.goto(url,wait_until="load",timeout=TIMEOUT)
        recovery=page.locator(".challenge-recovery")
        recovery.wait_for(state="visible",timeout=TIMEOUT)
        require("Shared Challenge Unavailable" in recovery.inner_text(),
                "Total provider outage silently became unrelated discovery")
        require(page.locator("#listening-card").count()==0,
                "A missing shared track was replaced by a general discovery card")
        require(page.locator(".discovery-paths").is_hidden(),
                "Recovery must not offer unrelated discovery paths")
        require(page.locator("#modal-root [role='dialog']").count()==0,
                "First-run modal must not cover a failed shared link")
        retry=page.locator('[data-action="retry-shared-challenge"]')
        retry.focus()
        page.keyboard.press("Enter")
        card=page.locator("#listening-card")
        card.wait_for(state="visible",timeout=TIMEOUT)
        require("CHALLENGE 01 / 1" in card.inner_text() and
                "BLIND CHALLENGE" in card.inner_text(),
                "Retry did not resume the exact blind challenge")
        require(attempts["9100001"]==2,
                "Retry was not limited to one missing shared recording")
        require(page.evaluate("document.activeElement?.id")=="stage-play",
                "Keyboard focus was lost after successful retry")
        require("challenge=" in page.url,
                "Retry must preserve the original share URL")
        state=page.evaluate("""() => JSON.parse(
          localStorage.getItem('aftertone:session:v1')||'{}')""")
        require(not state.get("history") and not state.get("favorites"),
                "A retry must not record a listening choice")

        # A permanently missing recording must keep a visible exit, without
        # starting normal music discovery until the visitor chooses to leave.
        page.goto(base+"/demo/?challenge=v1.deezer%3A9100003",
                  wait_until="load",timeout=TIMEOUT)
        recovery.wait_for(state="visible",timeout=TIMEOUT)
        require("None of the 1 shared song" in recovery.inner_text(),
                "Missing share does not explain provider availability")
        page.locator('[data-action="exit-challenge"]').click()
        page.wait_for_url(base+"/demo/",timeout=TIMEOUT)
        card.wait_for(state="visible",timeout=TIMEOUT)
        require("NOW DISCOVERING" in card.inner_text(),
                "Exiting an unavailable challenge did not refill discovery")

        # A partially unavailable link must NOT silently shrink. The visitor
        # explicitly chooses the available songs, then sees honest progress.
        page.goto(base+"/demo/?challenge=v1.deezer%3A9100004~deezer%3A9100005",
                  wait_until="load",timeout=TIMEOUT)
        recovery.wait_for(state="visible",timeout=TIMEOUT)
        require("1 of 2 shared songs available" in recovery.inner_text(),
                "Partial shared outage was not disclosed")
        require(page.locator('#listening-card').count()==0,
                "Partially available challenge started without consent")
        play=page.locator('[data-action="continue-shared-challenge"]')
        play.focus()
        page.keyboard.press("Enter")
        card.wait_for(state="visible",timeout=TIMEOUT)
        require("CHALLENGE 01 / 1" in card.inner_text(),
                "The shorter challenge did not have the true match count")
        require(page.evaluate("document.activeElement?.id")=="stage-play",
                "Keyboard focus lost after choosing available song")
        require("1 unavailable in the original shared link" in page.locator(
                ".challenge-short-notice").inner_text(),
                "Shortened challenge did not disclose the missing track")
        require("9100004" in page.url and "9100005" in page.url,
                "Choosing shorter playback must not silently rewrite the link")
        card.locator('[data-action="pass"]').click()
        finish=page.locator(".discovery-empty-state")
        finish.wait_for(state="visible",timeout=TIMEOUT)
        require("Challenge Complete" in finish.inner_text() and
                "1 shared song was unavailable" in finish.inner_text(),
                "Completed challenge did not disclose omitted shared songs")
        require(not errors,"Shared outage browser exceptions: "+"; ".join(errors))
        print(f"PASS {browser.browser_type.name}: shared retry, all-missing exit, partial explicit playback")
    except Exception:
        screenshot(page,"FAILED-shared-outage-recovery")
        raise
    finally:
        context.close()


def check_shared_preview_failure_skip(browser, base):
    """An audio failure inside a live shared round is NOT a Pass."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    url=base+"/demo/?challenge=v1.deezer%3A9100001~deezer%3A9100002"
    try:
        page.goto(url,wait_until="load",timeout=TIMEOUT)
        card=page.locator("#listening-card")
        card.wait_for(state="visible",timeout=TIMEOUT)
        require("CHALLENGE 01 / 2" in card.inner_text(),
                "Shared challenge didn't start on the first track")
        require(not page.locator('#stop-session').is_visible(),
                "Shared clips must wait for a vote, not autoplay another song")
        require(page.locator('[data-action="exit-challenge"]').is_visible(),
                "An active shared challenge has no explicit exit")
        # All external CDN audio is blocked; the Deezer metadata fixture still
        # resolves so the challenge only fails once the listener tries Play.
        page.locator("#stage-play").click()
        recovery=page.locator("#preview-recovery")
        recovery.wait_for(state="visible",timeout=TIMEOUT)
        require("without counting a Pass" in recovery.inner_text(),
                "Shared playback failure lacks neutral recovery guidance")
        skip=page.locator("#preview-skip")
        require(skip.is_visible() and skip.is_enabled(),
                "Shared challenge trapped a listener on a failed preview")
        skip.focus()
        page.keyboard.press("Enter")
        card.wait_for(state="visible",timeout=TIMEOUT)
        require("CHALLENGE 02 / 2" in card.inner_text(),
                "Neutral skipping an unplayable clip didn't advance the round")
        require(page.evaluate("document.activeElement?.id")=="stage-play",
                "Keyboard focus didn't return to the next challenge's Play button")
        require(page.url==url,"Neutral skip rewrote the original share link")
        scores=page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
          return {history:s.history||[],favorites:s.favorites||[]};
        }""")
        require(not scores["history"] and not scores["favorites"],
                "Neutral skipped recording was miscounted as a Keep or Pass")

        page.locator("#stage-play").click()
        recovery.wait_for(state="visible",timeout=TIMEOUT)
        page.locator("#preview-skip").click()
        finished=page.locator(".discovery-empty-state")
        finished.wait_for(state="visible",timeout=TIMEOUT)
        require("Challenge Finished" in finished.inner_text() and
                "No songs were rated" in finished.inner_text() and
                "2 previews were unplayable and not counted as Passes"
                   in finished.inner_text(),
                "All-failed challenge fabricated ratings or had no honest summary")
        require(page.url==url,"Finishing without votes rewrote the shared link")
        page.locator('[data-action="exit-challenge"]').click()
        page.wait_for_url(base+"/demo/",timeout=TIMEOUT)
        card.wait_for(state="visible",timeout=TIMEOUT)
        require("NOW DISCOVERING" in card.inner_text(),
                "Exiting an all-unplayable challenge failed to refill discovery")
        # A failed song and a real Pass must have separate totals.
        page.goto(url,wait_until="load",timeout=TIMEOUT)
        card.wait_for(state="visible",timeout=TIMEOUT)
        page.locator("#stage-play").click()
        page.locator("#preview-recovery").wait_for(state="visible",timeout=TIMEOUT)
        page.locator("#preview-skip").click()
        require("CHALLENGE 02 / 2" in card.inner_text(),
                "Second challenge did not advance after preview skip")
        card.locator('[data-action="pass"]').click()
        finished.wait_for(state="visible",timeout=TIMEOUT)
        require("Challenge Finished" in finished.inner_text() and
                "You kept 0 of 1 rated songs" in finished.inner_text() and
                "1 preview was unplayable and not counted as a Pass"
                  in finished.inner_text(),
                "Mixed voted/skipped summary is not truthful")
        summary=page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
          return {history:s.history||[],favorites:s.favorites||[]};
        }""")
        require(len(summary["history"])==1 and
                summary["history"][0]["action"]=="pass" and
                not summary["favorites"],
                "Exactly one explicit Pass should be saved, not an audio failure")
        require(not errors,"JS errors during shared audio recovery: "+"; ".join(errors))
        print(f"PASS {browser.browser_type.name}: shared audio fail, neutral skip, correct results")
    except Exception:
        screenshot(page,"FAILED-shared-preview-skip")
        raise
    finally:
        context.close()


def check_curated_shared_challenge(browser, base):
    """Choose and reorder favorites, then play the exact link in a clean browser."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    try:
        page.add_init_script("""(() => {
          window.__aftertoneCuratedCopy='';
          Object.defineProperty(navigator,'clipboard',{configurable:true,
            value:{writeText:async value=>{window.__aftertoneCuratedCopy=value;}}});
        })();""")
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        card=page.locator("#listening-card")
        card.wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        for count in range(1,4):
            card.locator('[data-action="like"]').click(timeout=TIMEOUT)
            page.wait_for_function("""n => {
              const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
              return s.favorites?.length===n && s.savedTracks?.length>=n;
            }""",arg=count,timeout=TIMEOUT)
        saved=page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return {ids:s.favorites,titles:Object.fromEntries(
            s.savedTracks.map(t=>[t.id,t.title]))};
        }""")
        require(len(set(saved["ids"]))==3,
                "Could not save three distinct songs for challenge curation")
        page.locator('#main-nav button[data-view="challenges"]').click()
        chosen=page.locator('.challenge-draft-item').evaluate_all(
            "els=>els.map(el=>el.dataset.chosenId)")
        require(chosen==list(reversed(saved["ids"])),
                f"Latest favorites not selected by default: {chosen}")
        require("3 of 5 tracks selected" in page.locator(".challenge-builder").inner_text(),
                "Curated challenge builder lacks live selection count")
        require(page.locator('[data-action="share-challenge"]').is_enabled(),
                "Default quick-share was accidentally disabled")

        # Unselect the latest song. Find it again with the search and add it;
        # a narrow phone screen and keyboard caret must remain functional.
        newest=saved["ids"][-1]
        page.locator('[data-action="remove-challenge-track"][data-id="'+newest+'"]').click()
        chosen=page.locator('.challenge-draft-item').evaluate_all(
            "els=>els.map(el=>el.dataset.chosenId)")
        require(chosen==list(reversed(saved["ids"][:-1])),
                f"Removing one song unexpectedly changed draft order: {chosen}")
        page.locator('#challenge-track-search').fill(saved["titles"][newest])
        require(page.evaluate("document.activeElement?.id")=="challenge-track-search",
                "Filtering saved favorites lost the keyboard search focus")
        found=page.locator('[data-action="add-challenge-track"][data-id="'+newest+'"]')
        require(found.is_visible() and found.is_enabled(),
                "An unselected older favorite could not be found and added")
        for selector in ['[data-action="remove-challenge-track"]',
                         '[data-action="move-challenge-down"]',
                         '[data-action="add-challenge-track"]']:
            b=page.locator(selector).first.bounding_box()
            require(b and b["height"]>=43.5,
                    "Challenge controls are too small for phone touch: "+selector)
        found.click()
        require(page.locator('.challenge-draft-item').count()==3,
                "Adding a saved recording did not update selection")
        page.locator('[data-action="remove-challenge-track"][data-id="'+newest+'"]').click()
        require(page.locator('.challenge-draft-item').count()==2,
                "Removing a re-added song lost the draft")
        remaining=page.locator('.challenge-draft-item').evaluate_all(
            "els=>els.map(el=>el.dataset.chosenId)")
        first=remaining[0]
        page.locator('[data-action="move-challenge-down"][data-id="'+first+'"]').focus()
        page.keyboard.press("Enter")
        ordered=page.locator('.challenge-draft-item').evaluate_all(
            "els=>els.map(el=>el.dataset.chosenId)")
        require(ordered==list(reversed(remaining)),
                f"Keyboard reorder did not preserve selected recordings: {ordered}")

        page.locator('[data-action="share-challenge"]').click()
        page.wait_for_function("() => Boolean(window.__aftertoneCuratedCopy)",
                               timeout=TIMEOUT)
        link=page.evaluate("window.__aftertoneCuratedCopy")
        encoded=parse_qs(urlsplit(link).query).get("challenge",[""])[0]
        require(encoded=="v1."+"~".join(ordered),
                f"Shared challenge ignored the selected custom order: {encoded}")
        require(newest not in link and
                "jellyfin" not in link and "preview" not in link and
                "aftertone:session" not in link,
                "Shared link leaked an excluded song or personal metadata")

        fresh=browser.new_context(viewport={"width":320,"height":740},
                                  service_workers="block")
        fresh.route("**/*",lambda route:route.continue_()
                    if urlsplit(route.request.url).netloc==origin else route.abort())
        fresh.route("https://api.deezer.com/**",mock_deezer)
        other=fresh.new_page()
        other.on("pageerror",lambda error:errors.append(str(error)))
        try:
            other.goto(link,wait_until="load",timeout=TIMEOUT)
            listening=other.locator("#listening-card")
            listening.wait_for(state="visible",timeout=TIMEOUT)
            require("CHALLENGE 01 / 2" in listening.inner_text(),
                    "Customized link did not load its first blind recording")
            other.locator('#listening-card [data-action="pass"]').click()
            other.wait_for_function("""() =>
              document.querySelector('#listening-card')?.textContent?.includes('CHALLENGE 02 / 2')""",
              timeout=TIMEOUT)
            require("BLIND CHALLENGE" in listening.inner_text(),
                    "Second customized recording was not blind")
            other.locator('#listening-card [data-action="pass"]').click()
            other.locator(".discovery-empty-state").wait_for(state="visible",
                                                                timeout=TIMEOUT)
            require("Challenge Complete" in other.locator(".discovery-empty-state").inner_text(),
                    "Customized two-song challenge did not finish")
            require(other.evaluate("document.documentElement.scrollWidth <= innerWidth+2"),
                    "Custom shared link overflows a 320px phone viewport")
        finally:
            fresh.close()
        require(not errors,"Curated challenge JS errors: "+"; ".join(errors))
        print(f"PASS {browser.browser_type.name}: selected order, search, keyboard, ID-only fresh link")
    except Exception:
        screenshot(page,"FAILED-curated-challenge")
        raise
    finally:
        context.close()


def check_resumable_shared_challenge_draft(browser, base):
    """Custom song order survives same-tab reload without leaking personal data."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    context.route("**/*",lambda route: route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    key="aftertone:shared-challenge-draft:v1"
    def selection():
        return page.locator(".challenge-draft-item").evaluate_all(
            "items=>items.map(item=>item.dataset.chosenId)")
    def navigate_challenges():
        page.locator('#main-nav button[data-view="challenges"]').click()
        page.locator("#challenge-builder-heading").wait_for(state="visible",timeout=TIMEOUT)
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        card=page.locator("#listening-card")
        card.wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        for n in range(1,4):
            card.locator('[data-action="like"]').click(timeout=TIMEOUT)
            page.wait_for_function("""n=>{
              const state=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
              return state.favorites?.length===n && state.savedTracks?.length>=n;
            }""",arg=n,timeout=TIMEOUT)
        saved=page.evaluate("""() =>
          JSON.parse(localStorage.getItem('aftertone:session:v1')).favorites""")
        navigate_challenges()
        require(selection()==list(reversed(saved)),
                "The latest favorites are not selected on first opening")
        latest=saved[-1]
        page.locator('[data-action="remove-challenge-track"][data-id="'+latest+'"]').click()
        remaining=selection()
        first=remaining[0]
        page.locator('[data-action="move-challenge-down"][data-id="'+first+'"]').click()
        expected=selection()
        require(expected==list(reversed(remaining)),
                "Could not customize the challenge before saving")
        stored=page.evaluate("""key=>JSON.parse(sessionStorage.getItem(key))""",key)
        require(stored=={"version":1,"ids":expected},
                f"Draft stored unexpected data instead of public ordered IDs: {stored}")
        require("custom selection is saved for reloads in this tab only" in
                page.locator(".challenge-builder-privacy").inner_text(),
                "Draft editor did not report its saved status")
        page.reload(wait_until="load",timeout=TIMEOUT)
        card.wait_for(state="visible",timeout=TIMEOUT)
        navigate_challenges()
        require(selection()==expected,
                "A page reload lost the chosen songs or order")
        require(page.locator('[data-action="share-challenge"]').is_enabled(),
                "A valid restored draft cannot be shared")

        # Empty is an intentional, recoverable selection, not missing storage.
        for selected_id in list(expected):
            page.locator('[data-action="remove-challenge-track"][data-id="'+selected_id+'"]').click()
        require(selection()==[] and
                not page.locator('[data-action="share-challenge"]').is_enabled(),
                "An empty edited draft could still be shared")
        stored_empty=page.evaluate("""key=>JSON.parse(sessionStorage.getItem(key))""",key)
        require(stored_empty=={"version":1,"ids":[]},
                "The explicitly empty draft was discarded")
        page.reload(wait_until="load",timeout=TIMEOUT)
        card.wait_for(state="visible",timeout=TIMEOUT)
        navigate_challenges()
        require(selection()==[] and
                not page.locator('[data-action="share-challenge"]').is_enabled(),
                "Refreshing reselected songs over an intentionally empty draft")

        # Reset releases the draft and correctly restores latest-five behavior.
        page.locator('[data-action="reset-challenge-draft"]').click()
        require(selection()==list(reversed(saved)),
                "Use Latest Five did not restore default saved favorites")
        require(page.evaluate("""key=>sessionStorage.getItem(key)===null""",key),
                "Reset left stale personalized draft IDs in sessionStorage")
        page.reload(wait_until="load",timeout=TIMEOUT)
        card.wait_for(state="visible",timeout=TIMEOUT)
        navigate_challenges()
        require(selection()==list(reversed(saved)),
                "Defaults were not restored after a reset and reload")

        # The user can have corrupt/private source data in old session state:
        # invalid saved drafts must be ignored, never turned into public links.
        page.evaluate("""key=>sessionStorage.setItem(key,
          JSON.stringify({version:1,ids:['jellyfin:secret']}))""",key)
        page.reload(wait_until="load",timeout=TIMEOUT)
        card.wait_for(state="visible",timeout=TIMEOUT)
        navigate_challenges()
        require(selection()==list(reversed(saved)),
                "A private-source ID poisoned the restored challenge")

        # A browser that blocks writing drafts must keep editing functional
        # but show an honest status instead of claiming persistence.
        page.evaluate("""() => {
          const original=Storage.prototype.setItem;
          Storage.prototype.setItem=function(key,value){
            if(key==='aftertone:shared-challenge-draft:v1')
              throw new DOMException('Blocked by test','SecurityError');
            return original.call(this,key,value);
          };
        }""")
        page.locator('[data-action="remove-challenge-track"][data-id="'+latest+'"]').click()
        require(len(selection())==2,
                "Blocked sessionStorage also prevented local challenge editing")
        require("did not save it" in page.locator(".challenge-builder-privacy").inner_text(),
                "Blocked storage claimed that the draft was saved")
        require(not errors,"Draft reload browser errors: "+"; ".join(errors))
        print(f"PASS {browser.browser_type.name}: curated draft refresh, empty, reset, private-ID and blocked-storage recovery")
    except Exception:
        screenshot(page,"FAILED-resumable-challenge-draft")
        raise
    finally:
        context.close()


def check_progressive_discovery_backoff(browser, base):
    """Repeated fictional 429s must not trigger a tight polling loop."""
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    origin=urlsplit(base).netloc
    state={"online":False,"failures":0,"successes":0}
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    def provider(route):
        if state["online"]:
            state["successes"]+=1
            return mock_deezer(route)
        parsed=urlsplit(route.request.url)
        callback=parse_qs(parsed.query).get("callback",[""])[0]
        if not re.fullmatch(r"__aftertoneDeezer_\d+",callback):
            route.abort()
            return
        state["failures"]+=1
        body={"error":{"code":429,"message":"Requests are temporarily limited. Wait a moment, then retry."}}
        route.fulfill(status=200,content_type="application/javascript",
                      body=f"window[{json.dumps(callback)}]({json.dumps(body)});")
    context.route("https://api.deezer.com/**",provider)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"progressive-backoff-{browser.browser_type.name}"
    try:
        # Accelerate only the 3-second automatic refill CHECK, not provider
        # network calls. Advance an isolated clock without waiting real minutes.
        page.add_init_script("""(() => {
          const originalNow=Date.now.bind(Date);
          window.__aftertoneClockOffset=0;
          Date.now=()=>originalNow()+window.__aftertoneClockOffset;
          const originalInterval=window.setInterval.bind(window);
          window.setInterval=(fn,delay,...args)=>
            originalInterval(fn,delay===3000?125:delay,...args);
        })();""")
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        empty=page.locator(".discovery-empty-state")
        empty.wait_for(state="visible",timeout=TIMEOUT)
        require("Music Is Temporarily Unavailable" in empty.inner_text(),
                "Expected a real recoverable outage state")
        require("Automatic discovery retries slow down" in empty.inner_text(),
                "Repeated provider failures should be explained in the UI")
        require(page.locator(".compact-queue").get_attribute("data-queue-state")=="cooldown" and
                "waiting before retrying" in page.locator("#queue-refill-status").inner_text(),
                "Queue status did not expose automatic retry cooldown")
        require(page.get_by_role("button",name="Retry Discovery",exact=True).is_enabled(),
                "Progressive backoff must never disable manual retry")
        initial=state["failures"]
        require(initial>=1,"First simulated provider failure not reached")
        page.wait_for_timeout(400)
        require(state["failures"]==initial,
                "Automatic retry fired during the initial 20-second cooldown")
        page.evaluate("window.__aftertoneClockOffset=22000")
        page.wait_for_timeout(600)
        after_second=state["failures"]
        require(after_second>initial,"The first automatic retry never fired")
        page.evaluate("window.__aftertoneClockOffset=45000")
        page.wait_for_timeout(400)
        require(state["failures"]==after_second,
                "A repeated failure retried after only ~20 seconds instead of 40")
        state["online"]=True
        page.evaluate("window.__aftertoneClockOffset=66000")
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        require(state["successes"]>0,"No automatic recovery after the 40-second cooldown")
        require(page.locator(".compact-queue").get_attribute("data-queue-state")!="cooldown",
                "Recovered provider retained a stale cooldown label")
        require(page.locator("#queue-refill-button").is_visible(),
                "Listening queue had no explicit refill action")
        require("loaded for this path" in page.locator(".queue-loaded").inner_text(),
                "Queue did not identify the scope of loaded count")
        before=page.evaluate("""() => {
          const state=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
          return {history:state.history||[],favorites:state.favorites||[]};
        }""")
        require(not before["history"] and not before["favorites"],
                "Provider cooldown incorrectly counted a listening decision")
        require(not errors,"Browser exceptions during provider cooldown: "+"; ".join(errors))
        print(f"PASS {label}: 20s then 40s cooldown, automatic recovery, no votes")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_first_listen_guided_play(browser, base):
    """The first-listen tutorial should invoke real Play, preserve focus and never vote."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},service_workers="block")
    requests={"preview":0}
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    def mock_provider(route):
        if urlsplit(route.request.url).path.startswith("/track/"):
            requests["preview"]+=1
        return mock_deezer(route)
    context.route("https://api.deezer.com/**",mock_provider)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"first-listen-guide-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        guide=page.locator(".first-listen-guide")
        guide.wait_for(state="visible",timeout=TIMEOUT)
        action=guide.locator('[data-action="first-listen-play"]')
        require(action.is_visible() and action.is_enabled(),
                "A first-time listener cannot start a recording from the guide")
        require(requests["preview"]==0,
                "The first-listen guide preloaded third-party audio before listener consent")
        bounds=action.bounding_box()
        require(bounds is not None and bounds["height"]>=43.5,
                "First-listen CTA is below the 44px mobile target")
        action.focus()
        page.keyboard.press("Enter")
        page.wait_for_function("() => document.activeElement?.id==='stage-play'",
                               timeout=TIMEOUT)
        page.locator("#preview-recovery").wait_for(state="visible",timeout=TIMEOUT)
        require(requests["preview"]>=1,
                "Guide did not call the actual Deezer on-demand preview flow")
        saved=page.evaluate("""() => {
          const data=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
          return {history:data.history||[],favorites:data.favorites||[]};
        }""")
        require(not saved["history"] and not saved["favorites"],
                "Opening a first preview accidentally created a rating")
        require(page.locator(".first-listen-guide").is_visible(),
                "Guide disappeared before any Keep/Pass choice")
        page.locator("#listening-card [data-action='pass']").click()
        page.wait_for_function("""() =>
          JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}')
             .history?.length===1""",timeout=TIMEOUT)
        require(page.locator(".first-listen-guide").count()==0,
                "First-listen guide was not dismissed after an actual choice")
        require(not errors,"First-listen browser errors: "+"; ".join(errors))
        print(f"PASS {label}: direct Play, real on-demand request, keyboard focus, no false rating")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()


def check_first_listen_provider_retry(browser, base):
    """No first recording: show actionable retry without losing saved choices."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},service_workers="block")
    counts={"failures":0}
    errors=[]
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    def offline_provider(route):
        parsed=urlsplit(route.request.url)
        callback=parse_qs(parsed.query).get("callback",[""])[0]
        if not re.fullmatch(r"__aftertoneDeezer_\d+",callback):
            route.abort()
            return
        counts["failures"]+=1
        body={"error":{"code":429,"message":"Temporary fictional provider outage"}}
        route.fulfill(status=200,content_type="application/javascript",
                      body=f"window[{json.dumps(callback)}]({json.dumps(body)});")
    context.route("https://api.deezer.com/**",offline_provider)
    page=context.new_page()
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"first-listen-retry-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        empty=page.locator(".discovery-empty-state")
        empty.wait_for(state="visible",timeout=TIMEOUT)
        page.wait_for_function("""() =>
          document.querySelector(".first-listen-actions")
            ?.textContent?.includes('Use Retry Discovery below')""",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        action=page.locator(".discovery-empty-state [data-action='load-more']")
        require(action.is_enabled(),"Outage made the existing Retry Discovery button unavailable")
        require(page.locator('[data-action="load-more"]').count()==1,
                "Outage duplicated Retry Discovery actions in the onboarding guide")
        initial=counts["failures"]
        require(initial>0,"First-run provider outage was not simulated")
        action.click()
        page.wait_for_function("""() => !document.querySelector(".discovery-empty-state [data-action='load-more']")?.disabled""",
                               timeout=TIMEOUT)
        require(counts["failures"]>initial,
                "First-run Retry did not explicitly bypass automatic provider cooldown")
        saved=page.evaluate("""() => {
          const data=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
          return {history:data.history||[],favorites:data.favorites||[]};
        }""")
        require(not saved["history"] and not saved["favorites"],
                "Retrying the first song invented preferences or rated songs")
        require(not errors,"First-listen outage errors: "+"; ".join(errors))
        print(f"PASS {label}: recoverable empty state and manual retry without phantom votes")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_legacy_backup_missing_track_metadata(browser, base):
    """Import an authentic v1-shaped backup whose savedTracks field never existed.

    Verify the native confirmation explains incomplete favorite metadata and the
    destination's later playlist/lyric settings survive unchanged.
    """
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                accept_downloads=True,service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    requested=[]
    def recovery_provider(route):
        parsed=urlsplit(route.request.url)
        if parsed.path=="/track/9100999":
            requested.append(parsed.path)
            callback=parse_qs(parsed.query).get("callback",[""])[0]
            require(re.fullmatch(r"__aftertoneDeezer_\d+",callback),"Invalid recovery callback")
            payload={**demo_tracks()[0],"id":9100999,"title":"Recovered Fixture Melody"}
            route.fulfill(status=200,content_type="application/javascript",
                          body=f"window[{json.dumps(callback)}]({json.dumps(payload)});")
            return
        mock_deezer(route)
    context.route("https://api.deezer.com/**",recovery_provider)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"legacy-backup-migration-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.evaluate("""() => {
          const key='aftertone:session:v1';
          const s=JSON.parse(localStorage.getItem(key));
          const id='deezer:9100999';
          s.favorites=[id];
          s.savedTracks=[{
            id,source:'deezer',title:'Recovered Fixture Melody',
            artist:'Fixture Artist 01',genre:'unknown',mood:'Fresh'
          }];
          s.history=[{id,action:'like',artist:'Fixture Artist 01',
            genre:'unknown',context:'discovery',route:'balanced',
            recognized:false,correct:null,mood:'Fresh',at:1730000000000}];
          localStorage.setItem(key,JSON.stringify(s));
          localStorage.setItem('aftertone:optional-playlist:v1',
            JSON.stringify({tracks:[{artist:'Old Artist',title:'Old Song'}]}));
          localStorage.setItem('aftertone:lyric-offsets:v1',
            JSON.stringify({'deezer:9100999':15}));
        }""")
        page.locator('#main-nav button[data-view="collection"]').click()
        with page.expect_download(timeout=TIMEOUT) as exported:
            page.locator('[data-action="backup-progress"]').click()
        original=json.loads(Path(exported.value.path()).read_text(encoding="utf-8"))
        require(original["version"]==2 and len(original["session"]["savedTracks"])==1,
                "Browser failed to construct a real export for legacy migration test")
        legacy=json.loads(json.dumps(original))
        legacy["version"]=1
        del legacy["session"]["savedTracks"]
        del legacy["playlist"]
        del legacy["lyricOffsets"]

        # The target currently contains different optional v2-era data.
        # Restoring an older v1 backup must not silently destroy it.
        page.evaluate("""() => {
          const key='aftertone:session:v1';
          const s=JSON.parse(localStorage.getItem(key));
          s.favorites=[];s.savedTracks=[];s.history=[];
          localStorage.setItem(key,JSON.stringify(s));
          localStorage.setItem('aftertone:optional-playlist:v1',
            JSON.stringify({tracks:[{artist:'Retained Artist',title:'Retained Song'}]}));
          localStorage.setItem('aftertone:lyric-offsets:v1',
            JSON.stringify({'deezer:9100999':51}));
        }""")
        optional_before=page.evaluate("""() => [
          localStorage.getItem('aftertone:optional-playlist:v1'),
          localStorage.getItem('aftertone:lyric-offsets:v1')
        ]""")
        prompts=[]
        def accept(dialog):
            prompts.append(dialog.message)
            dialog.accept()
        page.once("dialog",accept)
        page.locator("#progress-backup-file").set_input_files({
          "name":"legacy-aftertone-progress-v1.json",
          "mimeType":"application/json",
          "buffer":json.dumps(legacy).encode("utf-8")
        })
        page.wait_for_function("""() => {
          try {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
            return s.favorites?.includes('deezer:9100999') && s.history?.length===1;
          }catch{return false;}
        }""",timeout=TIMEOUT)
        require(len(prompts)==1 and "no song title or artist metadata" in prompts[0],
                "Legacy restore did not disclose missing favorite metadata")
        require("existing settings will stay unchanged" in prompts[0],
                "Legacy restore failed to warn that newer optional data is retained")
        restored=page.evaluate("""() => ({
          session:JSON.parse(localStorage.getItem('aftertone:session:v1')),
          optional:[
            localStorage.getItem('aftertone:optional-playlist:v1'),
            localStorage.getItem('aftertone:lyric-offsets:v1')
          ]
        })""")
        require(restored["session"]["favorites"]==["deezer:9100999"] and
                len(restored["session"]["history"])==1,
                "Old backup lost a recorded favorite or listening decision")
        require(restored["session"]["savedTracks"]==[],
                "Restore falsely manufactured full titles for ID-only legacy favorites")
        require(restored["optional"]==optional_before,
                "Restoring legacy v1 deleted newer playlist or lyric settings")
        # This exact legacy ID exists only at the synthetic provider endpoint,
        # not in any discovery result. Recovery must be user-initiated.
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="collection"]').click()
        recover=page.locator('[data-action="recover-collection-metadata"]')
        require(recover.is_visible(),"Missing legacy metadata had no recovery action")
        require(not requested,"Metadata recovery contacted the provider without consent")
        # A browser that silently discards the session write must not claim
        # successful recovery or add the returned remote track to Collection.
        page.evaluate("""() => {
          window.__originalRecoverySetItem=Storage.prototype.setItem;
          Storage.prototype.setItem=function(key,value) {
            if(key==='aftertone:session:v1')return;
            return window.__originalRecoverySetItem.call(this,key,value);
          };
        }""")
        recover.focus()
        page.keyboard.press("Enter")
        page.wait_for_function("""() => document.querySelector('#collection-recovery-status')?.textContent?.includes('Recovery was not saved')""",timeout=TIMEOUT)
        require(len(requested)==1 and page.locator('.track-tile').count()==0,
                "Failed recovery leaked a remote card or requested unrelated songs")
        require(page.evaluate("""() => JSON.parse(localStorage.getItem('aftertone:session:v1')).savedTracks.length===0"""),
                "Failed recovery unexpectedly saved metadata")
        page.evaluate("""() => {Storage.prototype.setItem=window.__originalRecoverySetItem;}""")
        recover.focus()
        page.keyboard.press("Enter")
        page.wait_for_function("""() => document.querySelector('#collection-recovery-status')?.textContent?.includes('Recovered and saved details for 1 song.')""",timeout=TIMEOUT)
        repaired=page.evaluate("""() => JSON.parse(localStorage.getItem('aftertone:session:v1'))""")
        require(repaired["favorites"]==restored["session"]["favorites"] and
                repaired["history"]==restored["session"]["history"] and
                len(repaired["savedTracks"])==1 and repaired["savedTracks"][0]["id"]=="deezer:9100999",
                "Recovery changed decisions or failed to persist the exact song")
        require(len(requested)==2,"Retry did not request the same exact missing ID")
        require("Recovered Fixture Melody" in page.locator("#main-content").inner_text(),
                "Recovered favorite did not become a visible Collection card")
        require(page.evaluate("document.activeElement?.id==='collection-recovery-status'"),
                "Recovery lost keyboard focus")
        require(not errors,"Legacy backup browser errors: "+"; ".join(errors))
        print(f"PASS {label}: authentic old v1 favorite IDs, metadata warning, optional settings retained")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_challenge_editor_focus_on_rerender(browser, base):
    """Background-style redraws must not lose focused editor actions."""
    context=browser.new_context(viewport={"width":320,"height":740},
                                service_workers="block")
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"challenge-editor-focus-{browser.browser_type.name}"
    def update_search_without_focusing(value):
        # A delayed update can trigger render() while an editor button owns
        # keyboard focus. Send an input event without moving focus ourselves.
        page.evaluate("""value => {
          const input=document.querySelector('#challenge-track-search');
          input.value=value;
          input.dispatchEvent(new Event('input',{bubbles:true}));
        }""",value)
    def focused_action(action, track_id=None):
        return page.evaluate("""expected => {
          const el=document.activeElement;
          return el?.dataset?.action===expected.action &&
            (el.dataset.id||null)===expected.trackId;
        }""",{"action":action,"trackId":track_id})
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.evaluate("""() => {
          const key='aftertone:session:v1';
          const state=JSON.parse(localStorage.getItem(key));
          const tracks=Array.from({length:9},(_,i)=>({
            id:'deezer:'+(9600000+i),source:'deezer',
            title:'Focus Song '+i,artist:'Focus Artist',
            genre:'unknown',mood:'Fresh'
          }));
          state.savedTracks=tracks;
          state.favorites=tracks.map(t=>t.id);
          state.history=[];
          localStorage.setItem(key,JSON.stringify(state));
        }""")
        page.reload(wait_until="load",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="challenges"]').click()
        require(page.locator('.challenge-draft-item').count()==5,
                "Saved challenge fixtures failed to load")
        before=page.evaluate("""() => ({
          history:JSON.parse(localStorage.getItem('aftertone:session:v1')).history,
          favorites:JSON.parse(localStorage.getItem('aftertone:session:v1')).favorites
        })""")
        chosen=page.locator('.challenge-draft-item').nth(1)
        chosen_id=chosen.get_attribute("data-chosen-id")
        move=page.locator('[data-action="move-challenge-up"][data-id="'+chosen_id+'"]')
        move.focus()
        update_search_without_focusing("Focus")
        require(focused_action("move-challenge-up",chosen_id),
                "A redraw discarded the selected song's reorder button focus")
        require(page.locator('.challenge-draft-item').nth(1)
                .get_attribute('data-chosen-id')==chosen_id,
                "A noninteractive redraw changed the chosen order")

        # Clear a slot, then verify focus on the saved-library Add button.
        page.locator('.challenge-draft-item').last.locator(
            '[data-action="remove-challenge-track"]').click()
        add_id="deezer:9600000"
        add=page.locator('[data-action="add-challenge-track"][data-id="'+add_id+'"]')
        require(add.is_enabled(),"Expected an available challenge slot")
        add.focus()
        update_search_without_focusing("Focus Artist")
        require(focused_action("add-challenge-track",add_id),
                "Rebuilding the library stranded focused Add on a removed node")
        update_search_without_focusing("No such artist")
        require(page.evaluate("document.activeElement?.id==='challenge-track-search'"),
                "A filtered-out Add button did not fall back to search")

        # The hero Share and builder reset controls also survive redraws.
        page.locator('#challenge-track-search').fill('')
        share=page.locator('[data-action="share-challenge"]')
        share.focus()
        update_search_without_focusing("Focus")
        require(focused_action("share-challenge"),
                "A challenge redraw removed focus from Share")
        reset=page.locator('[data-action="reset-challenge-draft"]')
        reset.focus()
        update_search_without_focusing("Focus Artist")
        require(focused_action("reset-challenge-draft"),
                "A challenge redraw removed focus from Use Latest Five")
        after=page.evaluate("""() => ({
          history:JSON.parse(localStorage.getItem('aftertone:session:v1')).history,
          favorites:JSON.parse(localStorage.getItem('aftertone:session:v1')).favorites
        })""")
        require(after==before,"Focus restoration changed saved music or votes")
        require(not errors,"Challenge editor focus errors: "+"; ".join(errors))
        print(f"PASS {label}: reorder/add/share/reset focus, filtered fallback, no votes")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()


def check_large_saved_challenge_paging(browser, base):
    """Browse past forty saved songs on phone, keeping keyboard focus and choices."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":320,"height":740},
                                service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"large-challenge-paging-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        # A genuine larger locally saved library must rehydrate on app reload.
        # These are fictional Deezer identities; no preview or licensed media.
        page.evaluate("""() => {
          const key='aftertone:session:v1';
          const s=JSON.parse(localStorage.getItem(key));
          const songs=Array.from({length:94},(_,i)=>{
            const id='deezer:'+(9500000+i);
            return {id,source:'deezer',title:'Archive '+i,
              artist:'Fixture Archive Artist',genre:'unknown',mood:'Fresh'};
          });
          s.savedTracks=songs;
          s.favorites=songs.map(song=>song.id);
          s.history=[];
          localStorage.setItem(key,JSON.stringify(s));
        }""")
        page.reload(wait_until="load",timeout=TIMEOUT)
        page.locator('#main-nav button[data-view="challenges"]').click()
        count=page.locator('#challenge-match-count')
        count.wait_for(state="visible",timeout=TIMEOUT)
        require("89 unselected songs found" in count.inner_text(),
                "Selected defaults were counted as unselected songs")
        require("Showing 1–40 of 89" in count.inner_text(),
                "The first challenge song page has an incorrect range")
        require(page.locator(".challenge-library-item").count()==40,
                "Only forty result rows should render at a time")
        chosen=page.locator(".challenge-draft-item")
        require(chosen.count()==5,"Challenge default selection was lost")
        saved=page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return {ids:s.favorites,history:s.history};
        }""")
        require(len(saved["ids"])==94 and not saved["history"],
                "Challenge paging test did not populate the saved library")
        # Free one spot; don't mutate favorites or listening votes.
        chosen.first.locator('[data-action="remove-challenge-track"]').click()
        require(page.locator(".challenge-draft-item").count()==4,
                "Removing one selected song did not open a challenge slot")
        require("90 unselected songs found" in count.inner_text(),
                "Removing a selection did not make it available to browse")
        for target in (2,3):
            button=page.locator('[data-action="challenge-next-page"]')
            button.focus()
            page.keyboard.press("Enter")
            page.wait_for_function("""n=>document.querySelector(
              '.challenge-library-pages span')?.textContent==='Page '+n+' of 3'""",
              arg=target,timeout=TIMEOUT)
            require(page.evaluate("document.activeElement?.id")=="challenge-match-count",
                    "Keyboard paging did not focus the updated results announcement")
            require(page.locator(".challenge-library-item").count()<=40,
                    "Paging rendered more than forty saved-song results")
            if target==2:
                require("Showing 41–80 of 90" in count.inner_text(),
                        "Second page skipped or duplicated saved-song results")
                page.keyboard.press("Tab")
                require(page.evaluate("""() =>
                  document.activeElement?.dataset?.action==='add-challenge-track'"""),
                  "Tab from result announcement does not enter the new song list")
        require("Showing 81–90 of 90" in count.inner_text(),
                "Third page did not include older saved favorites")
        oldest="deezer:9500000"
        add=page.locator('[data-action="add-challenge-track"][data-id="'+oldest+'"]')
        require(add.is_visible() and add.is_enabled(),
                "The oldest saved recording is not reachable as a challenge candidate")
        add.focus()
        page.keyboard.press("Enter")
        page.wait_for_function("""id=>Array.from(document.querySelectorAll(
          '.challenge-draft-item')).some(el=>el.dataset.chosenId===id)""",
          arg=oldest,timeout=TIMEOUT)
        require(page.evaluate("""id=>Array.from(document.querySelectorAll(
          '.challenge-draft-item')).some(el=>el.dataset.chosenId===id)""",
          oldest),"Adding an older favorite to challenge failed")
        require(page.locator(".challenge-draft-item").count()==5,
                "Challenge accepted more than five recordings")
        search=page.locator("#challenge-track-search")
        search.fill("Archive 30")
        require(page.evaluate("document.activeElement?.id")=="challenge-track-search",
                "Changing search lost keyboard focus")
        require("Page 1 of 3" not in page.locator(".challenge-library-pages").all_inner_texts(),
                "Search did not reset its result page")
        require("Showing 1–1 of 1" in count.inner_text(),
                "Search did not reset paging to a single matching song")
        after=page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return {ids:s.favorites,history:s.history};
        }""")
        require(after==saved,"Paging or selecting a challenge track modified saved listening data")
        require(not errors,"Challenge paging browser errors: "+"; ".join(errors))
        print(f"PASS {label}: 94 saved songs, keyboard pages 1–3, oldest selection, search reset")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_blind_mode_focus_and_shared_lock(browser, base):
    """Ordinary blind toggling keeps keyboard focus; shared challenges lock it."""
    context=browser.new_context(viewport={"width":320,"height":740},
                                service_workers="block")
    origin=urlsplit(base).netloc
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    context.route("https://api.deezer.com/**",mock_deezer)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"blind-focus-lock-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        original=page.evaluate("""() => {
            const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
            return {history:s.history,favorites:s.favorites,blind:s.blind};
        }""")
        require(original["blind"] is False,"Fresh visitor unexpectedly starts blind")
        def press_toggle(expected):
            toggle=page.locator('#listening-card [data-action="toggle-blind"]')
            toggle.focus()
            page.keyboard.press("Enter")
            page.wait_for_function("""expected =>
              document.querySelector('#listening-card [data-action="toggle-blind"]')
                ?.getAttribute('aria-pressed')===String(expected).toLowerCase()""",
              arg=expected,timeout=TIMEOUT)
            require(page.evaluate("""() => document.activeElement?.matches(
              '#listening-card [data-action="toggle-blind"]')"""),
              "Blind toggle rerender stranded keyboard focus")
            require(page.evaluate("""() => JSON.parse(
              localStorage.getItem('aftertone:session:v1')).blind""")==expected,
              "Blind toggle changed UI but not the saved listening preference")
        press_toggle(True)
        press_toggle(False)
        # B remains an intentional shortcut while not focused inside a button.
        page.locator("#main-content").focus()
        page.keyboard.press("b")
        require(page.evaluate("""() => JSON.parse(
          localStorage.getItem('aftertone:session:v1')).blind""") is True,
          "Ordinary B shortcut stopped working")

        # An ID-only link must stay blind regardless of the personal setting.
        page.goto(base+"/demo/?challenge=v1.deezer:9100001",
                  wait_until="load",timeout=TIMEOUT)
        card=page.locator("#listening-card")
        card.wait_for(state="visible",timeout=TIMEOUT)
        require("BLIND CHALLENGE" in card.inner_text(),
                "Shared challenge did not force blind listening")
        require(card.locator('[data-action="toggle-blind"]').count()==0,
                "Shared challenge exposes a misleading editable blind preference")
        lock=card.locator(".decision-blind.is-locked")
        require(lock.is_visible() and lock.get_attribute("role")=="note",
                "Blind lock is not a discoverable noninteractive status")
        require("Blind mode is locked" in lock.get_attribute("aria-label"),
                "Shared lock is not explained to assistive technology")
        require(lock.bounding_box()["height"]>=43.5,
                "Locked state broke the primary phone-width decision layout")
        snapshot=page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return {blind:s.blind,history:s.history,favorites:s.favorites};
        }""")
        page.locator("#main-content").focus()
        page.keyboard.press("b")
        after=page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return {blind:s.blind,history:s.history,favorites:s.favorites};
        }""")
        require(after==snapshot and after["blind"] is True,
                "B in a shared challenge silently edited the listener's stored preference")
        require(card.locator(".decision-blind.is-locked").is_visible(),
                "Blind challenge lock disappeared after keyboard B")
        card.locator('[data-action="exit-challenge"]').click()
        toggle=page.locator('#listening-card [data-action="toggle-blind"]')
        toggle.wait_for(state="visible",timeout=TIMEOUT)
        require(toggle.get_attribute("aria-pressed")=="true",
                "Leaving a shared challenge lost the listener's original blind preference")
        final=page.evaluate("""() => {
          const s=JSON.parse(localStorage.getItem('aftertone:session:v1'));
          return {blind:s.blind,history:s.history,favorites:s.favorites};
        }""")
        require(final["history"]==original["history"] and
                final["favorites"]==original["favorites"],
                "Blind toggle or challenge lock unexpectedly counted a listening vote")
        require(not errors,"Blind mode browser exceptions: "+"; ".join(errors))
        print(f"PASS {label}: focus-safe ordinary toggle, locked shared blindness, unchanged choices")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()



def check_autoplay_quota_holds_unheard_song(browser, base):
    """An automatic 429 must stop radio on the same song, not exhaust the next tracks."""
    origin=urlsplit(base).netloc
    context=browser.new_context(viewport={"width":390,"height":844},
                                service_workers="block")
    context.route("**/*",lambda route:route.continue_()
                  if urlsplit(route.request.url).netloc==origin else route.abort())
    state={"limited":False,"metadata":0}
    def provider(route):
        parsed=urlsplit(route.request.url)
        if parsed.path.startswith("/track/"):
            state["metadata"]+=1
            if state["limited"]:
                callback=parse_qs(parsed.query).get("callback",[""])[0]
                require(re.fullmatch(r"__aftertoneDeezer_\d+",callback),
                        "Unexpected synthetic provider callback")
                payload={"error":{"code":429,"message":"Synthetic automatic quota limit"}}
                route.fulfill(status=200,content_type="application/javascript",
                              body=f"window[{json.dumps(callback)}]({json.dumps(payload)});")
                return
        return mock_deezer(route)
    context.route("https://api.deezer.com/**",provider)
    page=context.new_page()
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    label=f"autoplay-quota-{browser.browser_type.name}"
    try:
        page.goto(base+"/demo/",wait_until="load",timeout=TIMEOUT)
        page.locator("#listening-card").wait_for(state="visible",timeout=TIMEOUT)
        close=page.locator('#modal-root button[data-modal="close"]')
        if close.count():close.first.click(timeout=TIMEOUT)
        page.evaluate("""() => {
          const search=document.querySelector('#music-search');
          search.value='Fixture';
          search.dispatchEvent(new Event('input',{bubbles:true}));
          document.querySelector('#music-search-form').dispatchEvent(
            new Event('submit',{bubbles:true,cancelable:true}));
        }""")
        page.wait_for_function("""() =>
          Boolean(document.querySelector('#stage-play')) &&
          Number(document.querySelector('#queue-count')?.textContent||0)>=3
        """,timeout=TIMEOUT)
        # Playback is simulated so metadata throttling is deterministic and
        # independent of browser codecs and third-party CDN availability.
        page.evaluate("""() => {
          const player=document.querySelector('#player');
          let paused=true,src='',position=0;
          Object.defineProperty(player,'paused',{configurable:true,get:()=>paused});
          Object.defineProperty(player,'src',{configurable:true,
            get:()=>src,set:value=>{src=String(value||'');}});
          Object.defineProperty(player,'currentTime',{configurable:true,
            get:()=>position,set:value=>{position=Number(value)||0;}});
          const remove=player.removeAttribute.bind(player);
          player.removeAttribute=function(name) {
            if(name==='src'){src='';return;}
            return remove(name);
          };
          player.load=function(){};
          player.pause=function(){paused=true;player.dispatchEvent(new Event('pause'));};
          player.play=function(){
            paused=false;
            player.dispatchEvent(new Event('play'));
            return Promise.resolve();
          };
        }""")
        def choices():
            return page.evaluate("""() => {
              const s=JSON.parse(localStorage.getItem('aftertone:session:v1')||'{}');
              return {history:s.history||[],favorites:s.favorites||[]};
            }""")
        before=choices()
        require(page.locator('#session-recap-metrics').is_hidden(),"Recap was not opt-in")
        page.locator('#session-recap-toggle').focus()
        page.keyboard.press("Enter")
        require(page.locator('#session-recap-metrics').is_visible() and
                page.evaluate("document.activeElement?.id")=="session-recap-toggle",
                "Recap start lost focus")
        original=page.locator("#listening-card").get_attribute("aria-label")
        mode=page.locator('#preview-mode')
        require(mode.get_attribute("aria-pressed")=="true","Continuous listening default changed")
        mode.focus()
        page.keyboard.press("Enter")
        require(mode.get_attribute("aria-pressed")=="false" and
                page.evaluate("document.activeElement?.id==='preview-mode'"),
                "Single-preview toggle did not retain keyboard focus")
        page.locator("#stage-play").click()
        page.wait_for_function("""() =>
          document.querySelector('#stage-play')?.getAttribute('aria-label')==='Pause preview'
        """,timeout=TIMEOUT)
        page.evaluate("""() => {
          const audio=document.querySelector('#player');
          audio.currentTime=22;
          audio.dispatchEvent(new Event('timeupdate'));
        }""")
        require(page.locator("#listening-card").get_attribute("aria-label")==original and
                page.locator("#stage-play").get_attribute("aria-label")=="Play preview",
                "Single preview advanced instead of holding the same song")
        require(page.locator("#stop-session").is_hidden(),"Single preview started radio")
        page.locator("#next-unrated").focus()
        page.keyboard.press("Enter")
        require(page.locator("#listening-card").get_attribute("aria-label")!=original,
                "Neutral Next did not advance")
        require(page.locator("#previous-unrated").is_enabled(),"Previous unrated was not offered")
        page.locator("#previous-unrated").focus()
        page.keyboard.press("Enter")
        require(page.locator("#listening-card").get_attribute("aria-label")==original,
                "Previous unrated did not restore the original preview")
        require(page.evaluate("document.activeElement?.id==='stage-play'") and
                page.locator("#stage-play").get_attribute("aria-label")=="Play preview",
                "Revisiting started audio or lost focus")
        require(choices()==before,"Neutral navigation recorded a choice")
        require(page.locator('#session-recap-automatic').inner_text()=="0" and
                page.locator('#session-recap-next').inner_text()=="1",
                "Recap conflated single preview/revisit with automatic completion or explicit Next")
        mode.click()
        # Exercise the real controller at the finite budget boundary using
        # the same synthetic media/provider fixtures as the quota test.
        budget=page.locator('#preview-budget')
        require(budget.input_value()=="0","Default automatic preview budget is not unlimited")
        budget.select_option("5")
        require(page.locator('#stage-play').get_attribute("aria-label")=="Play preview",
                "Selecting a budget unexpectedly started playback")
        page.locator("#stage-play").click()
        for completed in range(1,6):
            page.wait_for_function("""() =>
              document.querySelector('#stage-play')?.getAttribute('aria-label')==='Pause preview'
            """,timeout=TIMEOUT)
            current_song=page.locator("#listening-card").get_attribute("aria-label")
            # Actual automatic track replacement must not steal focus from
            # song-independent recap or goal controls.
            auxiliary=page.locator('#session-recap-reset') if completed%2 else page.locator('.mission-context [data-action="open-missions"]')
            auxiliary.focus()
            page.evaluate("""() => {
              const audio=document.querySelector('#player');
              audio.currentTime=22;
              audio.dispatchEvent(new Event('timeupdate'));
            }""")
            if completed<5:
                page.wait_for_function("""previous =>
                  document.querySelector('#listening-card')?.getAttribute('aria-label')!==previous &&
                  document.querySelector('#stage-play')?.getAttribute('aria-label')==='Pause preview'
                """,arg=current_song,timeout=TIMEOUT)
                require(f"{completed} of 5" in page.locator('#preview-budget-status').inner_text(),
                        "Completed clip budget failed to advance exactly once")
            else:
                require(page.locator("#listening-card").get_attribute("aria-label")==current_song and
                        page.locator("#stop-session").is_hidden() and
                        "Limit reached" in page.locator('#preview-budget-status').inner_text(),
                        "Fifth completed clip did not hold the final unrated song")
            require(auxiliary.evaluate("(element) => document.activeElement===element"),
                    "Automatic preview completion lost auxiliary control focus")
        require(choices()==before,"Automatic preview budget manufactured votes")
        require(page.locator('#session-recap-automatic').inner_text()=="5" and
                page.locator('#session-recap-keeps').inner_text()=="0" and
                page.locator('#session-recap-passes').inner_text()=="0",
                "Recap did not distinguish five automatic completions from votes")
        page.locator("#stage-play").click()
        page.wait_for_function("""() =>
          document.querySelector('#stage-play')?.getAttribute('aria-label')==='Pause preview'
        """,timeout=TIMEOUT)
        require("0 of 5" in page.locator('#preview-budget-status').inner_text(),
                "Manual restart did not reset the preview count")
        page.locator("#stop-session").click()
        budget.select_option("0")
        require("Unlimited" in page.locator('#preview-budget-status').inner_text() and choices()==before,
                "Returning to unlimited modified choices")
        page.locator("#stage-play").click()
        page.wait_for_function("""() =>
          document.querySelector('#stage-play')?.getAttribute('aria-label')==='Pause preview'
        """,timeout=TIMEOUT)
        first=page.locator("#listening-card").get_attribute("aria-label")
        require(page.locator("#stop-session").is_visible(),
                "Manual Play must establish an automatic listening session")
        state["limited"]=True
        page.locator('#listening-card [data-action="pass"]').click(timeout=TIMEOUT)
        page.locator("#preview-recovery").wait_for(state="visible",timeout=TIMEOUT)
        second=page.locator("#listening-card").get_attribute("aria-label")
        require(first!=second,"The intentional Pass did not select the next recording")
        require(page.locator("#stop-session").is_hidden(),
                "A Deezer rate limit must stop the automatic listening session")
        require("temporarily limiting requests" in page.locator("#preview-recovery").inner_text(),
                "Automatic quota failure did not retain the manual retry guidance")
        requests=state["metadata"]
        page.wait_for_timeout(300)
        require(requests==state["metadata"],
                "Quota-limited autoplay kept issuing additional provider requests")
        require(second==page.locator("#listening-card").get_attribute("aria-label"),
                "Rate-limited autoplay skipped an unheard recording")
        after=choices()
        require(len(after["history"])==len(before["history"])+1 and
                after["history"][-1]["action"]=="pass" and
                after["favorites"]==before["favorites"],
                "An automatic quota failure created unintended Keep/Pass choices")
        state["limited"]=False
        page.get_by_role("button",name="Retry Preview",exact=True).click()
        page.wait_for_function("""() =>
          document.querySelector('#stage-play')?.getAttribute('aria-label')==='Pause preview'
        """,timeout=TIMEOUT)
        require(state["metadata"]>requests,
                "Deliberate Retry Preview did not request fresh metadata")
        require(page.locator("#listening-card").get_attribute("aria-label")==second,
                "Deliberate Retry Preview changed the selected song")
        require(choices()==after,"Retrying a quota-limited preview recorded an unintended vote")
        require(page.locator('#session-recap-passes').inner_text()=="1" and
                page.locator('#session-recap-unavailable').inner_text()=="0",
                "Recap counted failed playback or missed the committed Pass")
        page.locator('#listening-card [data-action="undo"]').click()
        page.wait_for_function("""() => document.querySelector('#session-recap-passes')?.textContent==='0'""",timeout=TIMEOUT)
        require(choices()==before,"Undo did not restore original decisions")
        page.locator('#session-recap-reset').click()
        require(page.locator('#session-recap-automatic').inner_text()=="0" and
                page.locator('#session-recap-next').inner_text()=="0" and choices()==before,
                "Recap reset changed saved decisions or retained counters")
        page.locator('#session-recap-toggle').click()
        require(page.locator('#session-recap-metrics').is_hidden() and choices()==before,
                "Recap opt-out did not discard the counters")
        require(not errors,"Autoplay quota browser errors: "+"; ".join(errors))
        print(f"PASS {label}: quota stops autoplay, holds next song and permits deliberate retry")
    except Exception:
        screenshot(page,f"FAILED-{label}")
        raise
    finally:
        context.close()


def firefox_main():
    with serve_build() as base, sync_playwright() as playwright:
        browser = playwright.firefox.launch(headless=True)
        try:
            firefox_case(browser, base, 1440, 900)
            firefox_case(browser, base, 390, 844)
            firefox_case(browser, base, 320, 740)
            check_catalog_outage_recovery(browser, base)
            check_progressive_discovery_backoff(browser, base)
            check_backup_restore_cross_browser(browser, base)
            check_legacy_backup_missing_track_metadata(browser, base)
            check_backup_transfer_new_profile(browser, base)
            check_reflow_reduced_motion(browser, base, 720, 900)
            check_reflow_reduced_motion(browser, base, 360, 740)
            check_preview_recovery_keyboard(browser, base)
            check_deezer_preview_quota_recovery(browser, base)
            check_autoplay_quota_holds_unheard_song(browser, base)
            check_deezer_preview_on_demand(browser, base)
            check_first_listen_guided_play(browser, base)
            check_first_listen_provider_retry(browser, base)
            check_abandoned_preview_metadata_cancellation(browser, base)
            check_play_cancels_pending_preview(browser, base)
            check_manual_play_permission_denial_is_retryable(browser, base)
            check_autoplay_permission_block_keeps_song(browser, base)
            check_main_play_retries_terminal_media_error(browser, base)
            check_media_error_refresh_cancellation(browser, base)
            check_modal_interrupts_pending_preview(browser, base)
            check_daily_mix(browser, base)
            check_discovery_atlas(browser, base)
            check_choice_keyboard_focus(browser, base)
            check_tune_lab_keyboard_continuity(browser, base)
            check_duels_keyboard_continuity(browser, base)
            check_duel_preview_failure_retry(browser, base)
            check_challenge_manual_copy_fallback(browser, base)
            check_shared_deezer_challenge(browser, base)
            check_curated_shared_challenge(browser, base)
            check_challenge_editor_focus_on_rerender(browser, base)
            check_large_saved_challenge_paging(browser, base)
            check_resumable_shared_challenge_draft(browser, base)
            check_shared_challenge_outage_recovery(browser, base)
            check_shared_preview_failure_skip(browser, base)
            check_theme_dialog_focus(browser, base)
            check_optional_lyrics_request_cancellation(browser, base)
            check_listening_control_focus_on_rerender(browser, base)
            check_discovery_path_keyboard_continuity(browser, base)
            check_safe_music_shortcuts(browser, base)
            check_blind_mode_focus_and_shared_lock(browser, base)
            check_search_draft_survives_rerenders(browser, base)
            check_collection_search_recovery(browser, base)
            check_session_write_failure_rollbacks(browser, base)
            check_large_collection_pagination(browser, base)
            check_collection_genre_mood_filters(browser, base)
            check_collection_preview_a11y_and_timeupdate(browser, base)
            check_collection_csv_formula_safety(browser, base)
            check_collection_undo_remove(browser, base)
            check_cancel_stale_discovery(browser, base)
            check_artist_outage_without_fallback(browser, base)
            check_mobile_filters_keyboard(browser, base, 390)
            check_mobile_filters_keyboard(browser, base, 320)
            check_swipe_pointer_safety(browser, base, 390)
            check_swipe_pointer_safety(browser, base, 320)
            check_playlist_dialog_cancellation(browser, base)
            check_stale_related_profile_cancellation(browser, base)
        finally:
            browser.close()
    print("PASS Firefox compatibility smoke. Live provider playback was not tested.")


def main():
    with serve_build() as base, sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        try:
            browser_case(browser, base, 1440, 900)
            browser_case(browser, base, 390, 844)
            browser_case(browser, base, 320, 740)
            check_product_deep_links(browser, base)
            check_catalog_outage_recovery(browser, base)
            check_progressive_discovery_backoff(browser, base)
            check_backup_restore_cross_browser(browser, base)
            check_legacy_backup_missing_track_metadata(browser, base)
            check_backup_transfer_new_profile(browser, base)
            check_reflow_reduced_motion(browser, base, 720, 900)
            check_reflow_reduced_motion(browser, base, 360, 740)
            check_preview_recovery_keyboard(browser, base)
            check_deezer_preview_quota_recovery(browser, base)
            check_autoplay_quota_holds_unheard_song(browser, base)
            check_deezer_preview_on_demand(browser, base)
            check_first_listen_guided_play(browser, base)
            check_first_listen_provider_retry(browser, base)
            check_abandoned_preview_metadata_cancellation(browser, base)
            check_play_cancels_pending_preview(browser, base)
            check_manual_play_permission_denial_is_retryable(browser, base)
            check_autoplay_permission_block_keeps_song(browser, base)
            check_main_play_retries_terminal_media_error(browser, base)
            check_media_error_refresh_cancellation(browser, base)
            check_modal_interrupts_pending_preview(browser, base)
            check_daily_mix(browser, base)
            check_discovery_atlas(browser, base)
            check_choice_keyboard_focus(browser, base)
            check_tune_lab_keyboard_continuity(browser, base)
            check_duels_keyboard_continuity(browser, base)
            check_duel_preview_failure_retry(browser, base)
            check_challenge_manual_copy_fallback(browser, base)
            check_shared_deezer_challenge(browser, base)
            check_curated_shared_challenge(browser, base)
            check_challenge_editor_focus_on_rerender(browser, base)
            check_large_saved_challenge_paging(browser, base)
            check_resumable_shared_challenge_draft(browser, base)
            check_shared_challenge_outage_recovery(browser, base)
            check_shared_preview_failure_skip(browser, base)
            check_theme_dialog_focus(browser, base)
            check_optional_lyrics_request_cancellation(browser, base)
            check_listening_control_focus_on_rerender(browser, base)
            check_discovery_path_keyboard_continuity(browser, base)
            check_safe_music_shortcuts(browser, base)
            check_blind_mode_focus_and_shared_lock(browser, base)
            check_search_draft_survives_rerenders(browser, base)
            check_collection_search_recovery(browser, base)
            check_session_write_failure_rollbacks(browser, base)
            check_large_collection_pagination(browser, base)
            check_collection_genre_mood_filters(browser, base)
            check_collection_preview_a11y_and_timeupdate(browser, base)
            check_collection_csv_formula_safety(browser, base)
            check_collection_undo_remove(browser, base)
            check_cancel_stale_discovery(browser, base)
            check_artist_outage_without_fallback(browser, base)
            check_mobile_filters_keyboard(browser, base, 390)
            check_mobile_filters_keyboard(browser, base, 320)
            check_swipe_pointer_safety(browser, base, 390)
            check_swipe_pointer_safety(browser, base, 320)
            check_playlist_dialog_cancellation(browser, base)
            check_stale_related_profile_cancellation(browser, base)
        finally:
            browser.close()
    print("PASS all browser checks. Live provider playback was not tested.")

if __name__ == "__main__":
    if "--firefox" in sys.argv:
        firefox_main()
    else:
        main()
