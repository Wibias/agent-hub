import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright


def verify(browser, url, captures):
    page = browser.new_page(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    select = page.get_by_label("Control treatment")
    room = page.get_by_role("radio", name="Room", exact=True)
    screen = page.get_by_role("radio", name="Screen", exact=True)
    work = page.get_by_role("radio", name="Work light", exact=True)
    scene = page.locator(".screen")
    fixture = page.locator(".study")
    assert room.is_checked() and work.is_disabled()
    room.press("ArrowRight")
    assert screen.is_checked()
    assert screen.evaluate("(e) => e.matches(':focus-visible')")
    assert scene.evaluate("(e) => getComputedStyle(e).fill") == "rgb(211, 216, 186)"
    if captures:
        page.screenshot(path=captures / "Control-Indexed-1440x900.png")

    select.select_option("detent")
    assert fixture.get_attribute("data-treatment") == "detent" and screen.is_checked()
    carriage = page.locator(".carriage-frame")
    assert carriage.evaluate("(e) => getComputedStyle(e).transitionDuration") == "0s"
    shifted = carriage.bounding_box()["x"]
    work_box = work.bounding_box()
    page.mouse.click(work_box["x"] + work_box["width"] / 2, work_box["y"] + work_box["height"] / 2)
    assert screen.is_checked() and not work.is_checked()
    room.click()
    assert room.is_checked() and carriage.bounding_box()["x"] < shifted
    room.press("ArrowRight")
    assert screen.is_checked() and carriage.bounding_box()["x"] == shifted
    assert screen.evaluate("(e) => e.matches(':focus-visible')")
    if captures:
        page.screenshot(path=captures / "Control-Detent-1440x900.png")

    page.set_viewport_size({"width": 320, "height": 650})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert all(radio.bounding_box()["width"] >= 44 for radio in [room, screen, work])
    assert screen.is_checked()
    if captures:
        page.screenshot(path=captures / "Control-Detent-320x650.png")
    assert not errors, errors

    static = browser.new_page(java_script_enabled=False)
    static.goto(url)
    assert not static.get_by_label("Control treatment").is_visible()
    static.get_by_role("radio", name="Screen", exact=True).press("Space")
    assert static.get_by_role("radio", name="Screen", exact=True).is_checked()
    assert static.locator(".study").get_attribute("data-treatment") == "indexed"


def main():
    parser = argparse.ArgumentParser(description="Check the spatial control study in an installed Chromium.")
    parser.add_argument("--chrome", required=True, type=Path)
    parser.add_argument("--captures", type=Path)
    args = parser.parse_args()
    if args.captures:
        args.captures.mkdir(parents=True, exist_ok=False)
    root = Path(__file__).resolve().parent
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(SimpleHTTPRequestHandler, directory=root)) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=args.chrome)
                try:
                    verify(browser, f"http://127.0.0.1:{server.server_port}/control-study.html", args.captures)
                finally:
                    browser.close()
        finally:
            server.shutdown()
    print("PASS: native cues, treatment continuity, focus, disabled state, reduced motion, narrow and no-JS")


if __name__ == "__main__":
    main()
