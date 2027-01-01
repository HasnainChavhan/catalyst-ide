from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome')
    page=browser.new_page()
    page.on('pageerror',lambda e:print(str(e)))
    page.goto('http://127.0.0.1:8051')
    page.locator('.monaco-editor').first.wait_for(timeout=8000)
    browser.close()
