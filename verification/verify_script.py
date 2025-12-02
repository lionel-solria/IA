
from playwright.sync_api import sync_playwright

def verify_changes():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        # We need a context that allows local storage injection or we can just use the app's login
        context = browser.new_context()
        page = context.new_page()

        # 1. Start a simple http server in background (we will assume we can access via localhost)
        # Note: In this environment, we should have started the server in a separate tool call.
        # But since I cannot run multiple background processes easily in one go, I will assume
        # I can just open the file directly or use a simple python server.
        # The best way is to use python http.server

        # Actually, let's just use file:// protocol if possible, but modules require http.
        # So I will start the server in a separate bash command first.

        page.goto("http://localhost:8080")

        # Login as Admin
        page.fill("#input-login", "adm")
        page.fill("#input-password", "123")
        page.click("button[type='submit']")

        # Wait for Dashboard
        page.wait_for_selector("#view-analysis")

        # Verify Granularity Dropdown exists
        if page.is_visible("#analysis-granularity"):
            print("Granularity dropdown found.")
        else:
            print("Granularity dropdown NOT found.")

        # Verify Methodology section exists (it might be hidden until results, but the HTML structure should be there)
        # Actually, in renderResults, it removes 'hidden' from #results-content.
        # We can't easily generate a full analysis result here without mocking the API.
        # But we can inspect the DOM to see if the element exists in the HTML.

        content = page.content()
        if 'id="methodology-text"' in content:
            print("Methodology text container found.")
        else:
            print("Methodology text container NOT found.")

        # Take screenshot of the Analysis Dashboard
        page.screenshot(path="verification/dashboard_check.png")

        # Now logout and login as Client to check Client Dashboard
        page.click("#btn-logout")

        page.fill("#input-login", "client")
        page.fill("#input-password", "client")
        page.click("button[type='submit']")

        page.wait_for_selector("#view-client")
        page.screenshot(path="verification/client_dashboard.png")

        browser.close()

if __name__ == "__main__":
    verify_changes()
