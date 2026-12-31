"""Exercise the Expo web export against isolated catalog and account fixtures.

Export with EXPO_PUBLIC_ENABLE_READING_CATALOG=true, then run preview_server.py
and this script. Native splash, TalkBack, and GPU performance require a device.
"""

import os
import re
import uuid
from datetime import date, datetime, timedelta, timezone
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

import test_preview as fixture

ORIGIN = os.environ.get("REEL_TEST_PREVIEW_ORIGIN", "http://127.0.0.1:8092")
COMIC = "Fixture Manhwa"
COMIC_RECORD = {
    "id": "123",
    "attributes": {
        "canonicalTitle": COMIC,
        "titles": {"en": COMIC},
        "subtype": "manhwa",
        "chapterCount": 20,
        "startDate": "2020-01-01",
    },
}


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def tab(page, label):
    page.get_by_role("tab", name=label, exact=True).click()


def film(index):
    return {
        **fixture.FILM,
        "id": f"tt9000{index:03d}",
        "imdb_id": f"tt9000{index:03d}",
        "name": f"Fixture Film {index:02d}",
    }


def run():
    offsets = []
    retries = []
    chapter_requests = []
    event_cursors = []
    today = date.today()
    upcoming_day = str(today + timedelta(days=2))
    current_timestamp = datetime.now(timezone.utc).isoformat()
    events = fixture.events[fixture.A]
    saved = fixture.db[fixture.A]
    show = saved[0]
    show.update(status="going", current_episode=1, watched_episodes=["1:1"])
    # All 42 events share a timestamp to exercise the second column in the cursor.
    events.extend({
        "id": str(uuid.UUID(int=i + 1)),
        "user_title_id": show["id"],
        "season_number": 1,
        "episode_number": i + 1,
        "watched_at": current_timestamp,
        "media_type": "series",
        "event_type": "episode_watched",
    } for i in range(42))

    def catalog(route):
        url = urlparse(route.request.url)
        params = parse_qs(url.query)
        if url.netloc == "v3-cinemeta.strem.io":
            match = re.fullmatch(r"/meta/movie/tt9000(\d{3})\.json", url.path)
            if match:
                return fixture.fulfill(route, {"meta": film(int(match.group(1)))})
            skip = re.search(r"skip=(\d+)", url.path)
            offset = int(skip.group(1)) if skip else 0
            offsets.append(offset)
            pages = {0: range(0, 6), 6: range(5, 11), 12: range(10, 16)}
            return fixture.fulfill(route, {"metas": [film(i) for i in pages.get(offset, [])]})
        if "kitsu.io" in url.netloc:
            if url.path.endswith("/manga/123"):
                return fixture.fulfill(route, {"data": COMIC_RECORD})
            return fixture.fulfill(route, {"data": [COMIC_RECORD] if url.path.endswith("/manga") else []})
        if url.netloc == "api.tvmaze.com":
            if url.path == "/shows" and params.get("page") == ["0"]:
                retries.append(route.request.url)
                if len(retries) == 1:
                    return route.fulfill(status=429, json={}, headers={
                        "Access-Control-Allow-Origin": "*", "Retry-After": "1",
                        "Access-Control-Expose-Headers": "Retry-After",
                    })
                return fixture.fulfill(route, [fixture.SHOW])
            if url.path == "/shows":
                return fixture.fulfill(route, {}, 404)
            if url.path == "/schedule":
                return fixture.fulfill(route, [])
            if url.path.endswith("/episodes"):
                return fixture.fulfill(route, [{
                    **fixture.EPISODES[1], "airdate": upcoming_day,
                    "name": "Next confirmed episode",
                }])
        return fixture.catalogs(route)

    def backend(route):
        request = route.request
        url = urlparse(request.url)
        params = parse_qs(url.query)
        if request.method == "POST" and url.path.endswith("/rpc/record_chapter_progress"):
            body = request.post_data_json
            entry = next(row for row in saved if row["id"] == body["p_user_title_id"])
            key = body["p_request_id"]
            cursor = body["p_chapter"]
            assert str(uuid.UUID(key)) == key and cursor == 4, body
            duplicate = key in chapter_requests
            chapter_requests.append(key)
            if not duplicate:
                entry.update(current_chapter=cursor, status="going")
                events.append({
                    "id": str(uuid.uuid4()),
                    "user_title_id": entry["id"],
                    "watched_at": datetime.now(timezone.utc).isoformat(),
                    "media_type": "manhwa",
                    "event_type": "chapter_read",
                    "chapter_number": cursor,
                    "reading_start": 1,
                })
                # Simulate a response lost after the write committed.
                return fixture.fulfill(route, {"message": "Fixture response lost"}, 503)
            return fixture.fulfill(route, {"chapter": cursor})
        if request.method == "POST" and url.path.endswith("/rpc/add_my_title"):
            entry = request.post_data_json["p_entry"]
            if entry["title"] == COMIC:
                title = fixture.title_record(entry["provider"], entry["providerId"], COMIC, "manhwa")
                title["metadata"].update(entry["metadata"])
                saved.append(fixture.member(title, fixture.A))
                return fixture.fulfill(route, saved[-1]["id"])
        if request.method == "GET" and url.path.endswith("/watch_events"):
            rows = sorted(events, key=lambda e: (e["watched_at"], e["id"]), reverse=True)
            media = params.get("media_type", [""])[0]
            if media:
                rows = [row for row in rows if row["media_type"] in media]
            condition = params.get("or", [None])[0]
            if condition:
                event_cursors.append(condition)
                match = re.search(r"watched_at\.lt\.([^,]+),and\(watched_at\.eq\.[^,]+,id\.lt\.([a-f0-9-]+)", condition)
                assert match, condition
                rows = [row for row in rows if (row["watched_at"], row["id"]) < match.groups()]
            return fixture.fulfill(route, rows[:int(params.get("limit", ["500"])[0])])
        return fixture.backend(route)

    with sync_playwright() as runtime:
        browser = runtime.chromium.launch()
        page = browser.new_page(viewport={"width": 412, "height": 915}, reduced_motion="reduce")
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(ORIGIN) else route.abort())
        for host in ["v3-cinemeta.strem.io", "v3.sg.media-imdb.com", "api.tvmaze.com", "kitsu.io", "www.wikidata.org", "query.wikidata.org"]:
            page.route(f"**/{host}/**", catalog)
        page.route("**/*.supabase.co/**", backend)
        page.goto(ORIGIN)
        button(page, "Skip").click()

        expect(page.get_by_text("Popular movies", exact=True)).to_be_visible()
        shelf = page.get_by_label("Popular movies", exact=True)
        state = shelf.evaluate("""rail => {
            const bounds = rail.getBoundingClientRect();
            const third = rail.querySelectorAll('[role=button]')[2].getBoundingClientRect();
            return { snap: getComputedStyle(rail).scrollSnapType,
                peek: third.left < bounds.right && third.right > bounds.right };
        }""")
        assert state == {"snap": "x mandatory", "peek": True}, state
        shelf.evaluate("rail => rail.scrollLeft = 135")
        assert shelf.evaluate("rail => rail.scrollLeft") > 0
        button(page, "Retry television").click()
        expect(page.get_by_text("Television", exact=True)).to_be_visible()
        for offset in (6, 12):
            with page.expect_request(lambda request: f"skip={offset}.json" in request.url):
                button(page, "Load more").click()
        last_title = button(page, "Details for Fixture Film 15, 2024")
        expect(last_title).to_be_visible()
        expect(page.get_by_role("button", name=re.compile(r"^(Open|Details for) Fixture Film 10(?:, 2024)?$"))).to_have_count(1)
        assert offsets[:3] == [0, 6, 12], offsets
        last_title.scroll_into_view_if_needed()
        scroll_position = """(item) => {
          let view = item.parentElement;
          while (view && !/(auto|scroll)/.test(getComputedStyle(view).overflowY)) {
            view = view.parentElement;
          }
          return (view ?? document.scrollingElement).scrollTop;
        }"""
        original_position = last_title.evaluate(scroll_position)
        assert original_position > 0
        last_title.click()
        expect(page.get_by_role("heading", name="Fixture Film 15", exact=True)).to_be_visible()
        button(page, "Back").click()
        expect(last_title).to_be_in_viewport()
        assert abs(last_title.evaluate(scroll_position) - original_position) <= 4
        print("PASS three Discover pages, deduplication, isolated rate-limit recovery, and Back scroll restoration")
        page.screenshot(path=str(fixture.OUT / "cinematic-discover.png"))

        tab(page, "Library")
        button(page, "Sign in").click()
        page.get_by_label("Email address", exact=True).fill("a@fixture.test")
        page.get_by_label("Password", exact=True).fill("isolated-fixture-password")
        button(page, "Sign in").click()
        expect(page.get_by_role("heading", name="Continue", exact=True)).to_be_visible()
        page.screenshot(path=str(fixture.OUT / "cinematic-continue.png"))
        tab(page, "Search")
        query = page.get_by_label("Search titles, actors and directors", exact=True)
        query.fill(COMIC)
        expect(button(page, "Open " + COMIC)).to_have_count(0)
        button(page, "Manhwa").click()
        button(page, "Open " + COMIC).click()
        button(page, "Add to reading list").click()
        button(page, "Add to favorites").click()
        expect(button(page, "Favorited")).to_be_visible()
        button(page, "Log reading").click()
        page.get_by_label("Last chapter finished", exact=True).fill("4")
        button(page, "Save progress").click()
        expect(page.get_by_text("Fixture response lost", exact=False)).to_be_visible()
        button(page, "Save progress").click()
        expect(button(page, "Update progress")).to_be_visible()
        expect(page.locator("body")).to_contain_text("Chapter 4 of 20")
        assert len(chapter_requests) == 2 and len(set(chapter_requests)) == 1, chapter_requests
        assert sum(e["event_type"] == "chapter_read" for e in events) == 1
        button(page, "Back").click()
        tab(page, "Library")
        button(page, "Read").click()
        expect(button(page, "Open " + COMIC)).to_be_visible()
        page.screenshot(path=str(fixture.OUT / "cinematic-library.png"))
        print("PASS reading search override, save, favorite, retry, and Library filter")

        tab(page, "You")
        expect(page.get_by_text("Favorites", exact=True)).to_be_visible()
        expect(page.get_by_text("Chapters read", exact=False)).to_be_visible()
        page.screenshot(path=str(fixture.OUT / "cinematic-you.png"))
        button(page, "View activity").click()
        expect(page.get_by_text("Read chapters 1–4", exact=True)).to_be_visible()
        expect(button(page, "Load more history")).to_be_visible()
        button(page, "Load more history").click()
        expect(page.get_by_text("S1 E1 · Watched", exact=True)).to_be_visible()
        assert event_cursors
        button(page, "Read").click()
        expect(page.get_by_text("Read chapters 1–4", exact=True)).to_have_count(1)
        expect(page.get_by_text("S1 E1 · Watched", exact=True)).to_have_count(0)
        button(page, "All formats").click()
        page.screenshot(path=str(fixture.OUT / "cinematic-activity.png"))
        button(page, "Upcoming").click()
        expect(page.get_by_text("Next confirmed episode", exact=False)).to_be_visible()
        button(page, "Back").click()
        print("PASS profile metrics, cursor history, reading filter, and dated Upcoming")

        button(page, "Appearance and feedback").click()
        button(page, "Matinee").click()
        expect(page.locator("body")).to_have_css("background-color", "rgb(243, 239, 229)")
        button(page, "Close").click()
        page.set_viewport_size({"width": 915, "height": 720})
        expect(button(page, "View activity")).to_be_visible()
        page.screenshot(path=str(fixture.OUT / "cinematic-you-tablet-light.png"))
        page.set_viewport_size({"width": 320, "height": 640})
        tab(page, "Discover")
        expect(page.get_by_text("Popular movies", exact=True)).to_be_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        print("PASS light theme, tablet rail, narrow phone, and zero uncaught errors")
        browser.close()


if __name__ == "__main__":
    run()
