"""Check saved profile migration and beach links. Run like lineup.py."""
from pathlib import Path
import sys

from replay import archived_page, replay


def check(page):
    # replay() starts with the oldest single-level preference.
    assert page.locator("#profile").text_content().startswith("Expert")
    page.evaluate("""() => {
      localStorage.clear();
      localStorage.setItem("surf-group", JSON.stringify([
        {level:"beginner", stance:"regular", board:"foam", name:"Owner"},
        {level:"expert", name:"Guest"}
      ]));
    }""")
    page.click("#closeScene")
    page.wait_for_selector("#scene.full", state="hidden")
    page.goto("http://localhost/#/arrifana?for=expert,advanced&as=1&plan=9-11&d=2026-12-30&h=10")
    page.reload()
    page.wait_for_selector("#beach")
    assert page.evaluate("JSON.parse(localStorage.getItem('surf-profile'))") == {
        "level": "beginner", "stance": "regular", "board": "foam"
    }
    assert page.locator("#profile").text_content().startswith("Beginner")
    assert "10:00" in page.locator("#factsTitle").inner_text(), page.url
    assert not page.locator("#crew, [data-add], [data-who]").count()

    # Capture the browser share request locally without opening a share sheet.
    page.evaluate("""Object.defineProperty(navigator, "share", {
      value: async data => { window.shared = data; }
    })""")
    page.click("[data-share]")
    assert page.evaluate("window.shared.url") == page.url == "http://localhost/#/arrifana?d=2026-12-30&h=10"
    page.click("#profile")
    page.click("input[value=advanced]")
    page.click("[data-done]")
    page.wait_for_selector("#beach")
    page.reload()
    assert page.locator("#profile").text_content().startswith("Advanced")
    print("Personal profile, legacy link, share and edit passed")


if __name__ == "__main__":
    replay(Path(sys.argv[1]), archived_page(), check)
