
import os
import json
from playwright.sync_api import sync_playwright, expect

def verify_file_input_trigger():
    """
    Verifies that clicking the label triggers the file input in the Client view.
    Also takes a screenshot of the client view.
    """
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context()
        page = context.new_page()

        # 1. Navigate to the app
        page.goto("http://localhost:8000")

        # 2. Setup: Inject a valid client user into localStorage
        print("Injecting user into localStorage...")

        # Structure must match UserManager in app.js
        users_data = [
            { "login": "client_test", "password": "password", "role": "client", "label": "Client Test" }
        ]
        users_json = json.dumps(users_data)

        page.evaluate(f"""
            localStorage.setItem('BOVISCAN_USERS', '{users_json}');
        """)

        # Reload page to ensure any initialization (if any) picks it up,
        # though UserManager reads on instantiation which happens on load.
        # But we are already loaded. However, UserManager reads from LS in constructor.
        # Since we injected AFTER load, the in-memory UserManager might not have it if it cached it.
        # But `app.js` initializes `userManager = new UserManager()` at top level.
        # So we SHOULD reload the page to force `new UserManager()` to read our injected LS.
        page.reload()

        print("Logging in...")
        # Wait for form to be ready
        expect(page.locator("#view-login")).to_be_visible()

        page.fill("#input-login", "client_test")
        page.fill("#input-password", "password")
        page.click("button[type='submit']")

        # 3. Verify Login and Navigation to Client View
        print("Verifying Client View...")
        expect(page.locator("#view-client")).to_be_visible()

        # 4. Verify File Input Trigger
        print("Testing file chooser trigger...")
        with page.expect_file_chooser() as fc_info:
            # Click the label. The label has `for="client-file-input"`.
            # Clicking it should trigger the input.
            page.click("label[for='client-file-input']")

        file_chooser = fc_info.value
        print(f"File chooser opened: {file_chooser}")

        # 5. Take Screenshot
        print("Taking screenshot...")
        screenshot_path = "/home/jules/verification/verification.png"
        page.screenshot(path=screenshot_path)
        print(f"Screenshot saved to {screenshot_path}")

        browser.close()

if __name__ == "__main__":
    verify_file_input_trigger()
