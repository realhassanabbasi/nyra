"""Local end-to-end smoke test. Run with a disposable test DB only."""

import os
import secrets

from playwright.sync_api import sync_playwright

base = "http://localhost:3000"
with sync_playwright() as p:
    opts = {"executable_path": os.environ["CHROMIUM"]} if os.getenv("CHROMIUM") else {}
    browser = p.chromium.launch(**opts)
    page = browser.new_page(
        viewport={"width": 1400, "height": 950}, reduced_motion="reduce"
    )
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    def click(label):
        page.get_by_role("button", name=label, exact=True).click()

    def shot(name):
        page.screenshot(
            path="screenshots/" + name + ".png", full_page=name != "landing"
        )

    def editor_cases(label):
        entry = page.get_by_label(label, exact=True)
        example = "My name is Zoya Mir and I live in Islamabad. Write a short email to Zoya Mir."
        entry.fill(example)
        click("Find details")
        result = page.locator("#result")
        result.wait_for()
        score = page.locator(".ny-scores strong")
        assert score.all_text_contents() == ["55%", "100%"], score.all_text_contents()
        assert (
            result.text_content()
            == "My name is Sara Malik and I live in Sialkot. Write a short email to Sara Malik."
        ), result.text_content()
        result.locator("button").first.click()
        assert result.text_content().count("Zoya Mir") == 2
        assert score.all_text_contents() == ["55%", "70%"]
        result.locator("button").first.click()
        click("Enhance")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if label == "Prompt":
            page.locator(".ny").screenshot(path="screenshots/enhance-mobile.png")
        assert "subject line" in result.text_content()
        assert "Zoya" not in result.text_content()
        click("Copy enhanced")
        page.get_by_text("Copied to your clipboard.").wait_for()
        assert page.evaluate("navigator.clipboard.readText()") == result.text_content()
        assert (
            page.get_by_role("link", name="Open ChatGPT").get_attribute("href")
            == "https://chatgpt.com/"
        )
        page.get_by_role("combobox", name="For", exact=True).select_option("Claude")
        assert "<request>" in result.text_content()
        page.get_by_role("combobox", name="For", exact=True).select_option("Work")
        assert "Deliverable" in result.text_content()
        page.get_by_role("combobox", name="Format", exact=True).select_option("Table")
        assert "column headings" in result.text_content()
        page.get_by_role("combobox", name="For", exact=True).select_option("ChatGPT")
        page.get_by_role("combobox", name="Format", exact=True).select_option("Auto")
        click("Protect")
        assert "Response requirements" not in result.text_content()
        click("Edit original")
        assert entry.input_value() == example
        entry.fill("Mera naam rania noor hai aur main Lahore mein rehti hoon.")
        click("Options +")
        page.get_by_label("Replace with").select_option("Placeholders")
        click("Find details")
        result.wait_for()
        assert (
            result.text_content()
            == "Mera naam [NAME_1] hai aur main [LOCATION_1] mein rehti hoon."
        ), result.text_content()
        click("Clear")
        entry.fill("My code is violet.")
        entry.evaluate("(el)=>el.setSelectionRange(11,17)")
        click("Mark selection")
        click("Find details")
        result.wait_for()
        assert "violet" not in result.text_content()
        click("Clear")
        assert entry.input_value() == ""
        click("Options +")
        page.get_by_label("Replace with").select_option("Realistic aliases")
        click("Options −")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
        print(
            "PASS",
            label,
            "single and repeated names, city, scores, protect/enhance, destinations, placeholders, manual selection, clear",
        )

    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    page.goto(base, wait_until="networkidle")
    # Keep the title clear of the horizon and the controls on the dark foreground.
    for width, height in [
        (1440, 900),
        (390, 844),
        (768, 1024),
        (320, 568),
        (844, 390),
        (1920, 830),
    ]:
        page.set_viewport_size({"width": width, "height": height})
        page.wait_for_function("""() => [...document.querySelectorAll('#hero a')].every(a=> {
        let r=a.getBoundingClientRect();return !r.width || (r.left>=0&&r.right<=window.innerWidth+1&&r.bottom<=window.innerHeight+1)
        })""")
        title = page.get_by_role("heading", name="NYRA", exact=True).bounding_box()
        assert title["y"] + title["height"] < height * 0.57
        assert (
            page.locator("#hero .actions a:first-child").bounding_box()["y"]
            > height * 0.69
        )
        image = page.locator(".sky").evaluate(
            "el=>getComputedStyle(el).backgroundImage"
        )
        assert (
            "canopy-portrait.webp" if width / height <= 0.9 else "canopy.webp"
        ) in image
        page.evaluate(
            """async ()=>{const el=document.querySelector('.sky'), i=new Image();i.src=getComputedStyle(el).backgroundImage.split('"')[1];await i.decode();await document.fonts.ready}"""
        )
        if width in [390, 1440]:
            page.screenshot(path="screenshots/hero-" + str(width) + ".png")
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    page.set_viewport_size({"width": 1400, "height": 950})
    print("PASS hero assets, wordmark, and visible actions at 6 sizes")
    shot("landing")
    assert page.locator("#extension-title").inner_text() == "NYRA for Chrome"
    assert page.get_by_role("button", name="Add to Chrome").is_disabled()
    assert page.locator("#hero").get_attribute("data-intro") is None
    assert page.evaluate("""() => {
        const parts = ['#guide','#why','.end'].map(s=>getComputedStyle(document.querySelector(s)))
        return new Set(parts.map(s=>s.backgroundColor)).size === 1 &&
               parts[1].borderTopWidth === '0px' &&
               getComputedStyle(document.querySelector('.monitor-corner'),'::before').content === 'none'
    }""")
    assert page.locator(".footer-logo use").get_attribute("href") == "#title-art"
    assert page.locator("footer a").count() == 1
    assert page.locator("footer a").inner_text().strip() == "Back to top"
    for width, height in [(1400, 950), (390, 844)]:
        page.set_viewport_size({"width": width, "height": height})
        page.locator('nav a[href="#why"]').click()
        page.locator(".monitor img").evaluate("el=>el.decode()")
        page.wait_for_selector('nav a[href="#why"][aria-current]')
        (page if width == 1400 else page.locator("#why")).screenshot(
            path="screenshots/privacy" + ("-mobile" if width == 390 else "") + ".png"
        )
        for option, sensitive in [
            ("Identity", "Zoya Mir"),
            ("Location", "Juniper Lane"),
            ("Passwords", "[fictional password]"),
        ]:
            click(option)
            assert sensitive in page.locator("#example-text").inner_text()
            page.locator(".monitor").click()
            assert sensitive not in page.locator("#example-text").inner_text()
            assert page.locator(".monitor.shielded").count() == 1
            click("Show the original example")
            assert sensitive in page.locator("#example-text").inner_text()
        if width == 390:
            click("Hide details in the example")
            page.evaluate("window.scrollTo(0,document.body.scrollHeight)")
            page.screenshot(path="screenshots/footer-mobile.png")
            click("Show the original example")
        click("Identity")
        page.locator('nav a[href="#guide"]').click()
        # Reduced motion starts paused. Move by one step, then toggle autoplay.
        first = page.locator(".guide-notes article:not([inert])").inner_text()
        click("Next step")
        assert first != page.locator(".guide-notes article:not([inert])").inner_text()
        click("Resume guide")
        click("Pause guide")
        assert page.locator("#play-guide").get_attribute("aria-label") == "Resume guide"
        page.locator("nav a").first.click()
    print("PASS guide actions and three reversible examples on mobile and desktop")
    page.set_viewport_size({"width": 1400, "height": 950})
    anim = browser.new_page(
        viewport={"width": 390, "height": 844}, reduced_motion="no-preference"
    )
    anim.on("pageerror", lambda e: errors.append(str(e)))
    anim.add_init_script(
        """window.animations=[];document.addEventListener('animationstart',e=>window.animations.push(e.animationName))"""
    )
    anim.goto(base, wait_until="domcontentloaded")
    anim.wait_for_function("window.animations.includes('word-in')")
    assert anim.locator("#hero h1").evaluate("""el => {
        const timing = name => el.getAnimations().find(a=>a.animationName===name).effect.getTiming()
        return timing('word-in').duration===3000 && timing('settle').delay===3000
          && timing('settle').iterations===1
    }""")
    anim.wait_for_selector("#hero:not([data-intro])", timeout=6500)
    assert anim.evaluate("window.animations.includes('settle')")
    assert anim.locator("header").is_visible()
    assert anim.evaluate("animations.filter(n=>n==='settle').length===1")
    anim.goto(base + "/guest/index.html#why")
    anim.wait_for_selector("#hero:not([data-intro])", state="attached")
    assert anim.evaluate("!document.querySelector('#hero').dataset.intro")
    anim.goto(base + "/guest/index.html", wait_until="domcontentloaded")
    anim.reload(wait_until="domcontentloaded")
    anim.keyboard.press("Escape")
    anim.wait_for_selector("#hero:not([data-intro])", timeout=900)
    anim.close()
    touch = browser.new_page(
        viewport={"width": 360, "height": 800}, has_touch=True, is_mobile=True
    )
    touch.on("pageerror", lambda e: errors.append(str(e)))
    touch.goto(base + "/guest/index.html#why")
    touch.locator(".monitor").tap()
    touch.wait_for_selector(".monitor.shielded")
    touch.get_by_role("button", name="Show the original example", exact=True).tap()
    assert "Zoya Mir" in touch.locator("#example-text").inner_text()
    touch.close()
    print("PASS normal intro and direct navigation")
    click("Find details")
    page.get_by_text("Restore an AI reply").click()
    page.get_by_placeholder("Paste a reply here…").fill("Hello Sara Malik!")
    click("Restore original details")
    page.get_by_text("Hello Amina Khan!", exact=True).wait_for()
    click("Clear")
    editor_cases("Original prompt")
    page.set_viewport_size({"width": 360, "height": 800})
    editor_cases("Original prompt")
    page.set_viewport_size({"width": 1400, "height": 950})
    page.get_by_role("link", name="Open workspace").click()
    page.wait_for_url("**/login")
    page.get_by_text("Create an account").click()
    page.get_by_label("Email").fill("test" + secrets.token_hex(6) + "@example.org")
    page.get_by_label("Password").fill("A2" + secrets.token_hex(16))
    click("Register")
    page.wait_for_url("**/dashboard")
    page.get_by_label("Prompt", exact=True).fill(
        "Write to Amina Khan at amina@example.org. Send Amina Khan the invoice for Lahore."
    )
    click("Find details")
    page.get_by_text("4 matches", exact=False).wait_for()
    shot("workspace")
    page.get_by_text("Restore an AI reply").click()
    page.get_by_label("AI response").fill("Hello Sara Malik!")
    click("Restore locally")
    page.get_by_text("Hello Amina Khan!", exact=True).wait_for()
    click("Run and save example")
    page.get_by_text("Clear history").wait_for()
    page.goto(base + "/metrics", wait_until="networkidle")
    page.locator("canvas").first.wait_for()
    assert page.locator("canvas").count() == 3
    shot("metrics")
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(base + "/dashboard", wait_until="networkidle")
    page.get_by_text("Workspace", exact=True).last.wait_for()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    editor_cases("Prompt")
    click("Sign out")
    page.wait_for_url(base + "/")
    assert not errors, errors
    print(
        "PASS guest landing, private route, registration, scan, reply, practice history, charts, phone layout, logout"
    )
    browser.close()
