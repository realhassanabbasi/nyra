"""Start the demo first. Run with Playwright and PyMuPDF. No database writes."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os, sys
import fitz
from playwright.sync_api import sync_playwright, expect
sample = Path(__file__).resolve().parents[1]/'examples/review-me.pdf'
urls = sys.argv[1:] or ['http://127.0.0.1:8080/']
with sync_playwright() as p, TemporaryDirectory() as tmp:
    opts = {"executable_path": os.environ["CHROMIUM"]} if os.getenv("CHROMIUM") else {}
    browser = p.chromium.launch(**opts)
    for url in urls:
        page = browser.new_page(viewport={"width": 1180,"height": 900},reduced_motion="reduce")
        page.on('pageerror', lambda err: print('Page error',err))
        page.goto(url)
        page.set_default_timeout(9800)
        page.locator("#document-input").set_input_files(sample)
        score = page.locator("#doc-score")
        expect(score).to_have_text("71%",timeout=12000)
        if os.getenv('NYRA_CAPTURE'):
            page.locator('#file-results').scroll_into_view_if_needed()
            page.screenshot(path=os.getenv('NYRA_CAPTURE'),clip={'x':59,'y':113,'width':1062,'height':305})
        for phrase,new,percent in [('amina@example.com','the team inbox','83%'),('only nurse','I work in healthcare.','100%')]:
            page.locator('#file-results mark').filter(has_text=phrase).first.click()
            page.locator('#replacement').fill(new)
            page.locator('#apply-risk').click()
            expect(score).to_have_text(percent)
        with page.expect_download() as saved:
            page.locator('#download-pdf').click()
        path = Path(tmp)/'output.pdf'
        saved.value.save_as(path)
        with fitz.open(path) as pdf:
            content = ' '.join(' '.join(p.get_text() for p in pdf).split())
            print(url, content)
            assert content == 'Send the draft to the team inbox. I work in healthcare.'
        page.close()
    browser.close()
