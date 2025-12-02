
from playwright.sync_api import sync_playwright
import time
import os

def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context()
        page = context.new_page()

        # Inject User Data into LocalStorage BEFORE navigation
        # We need to bypass the login screen or log in. The memory says:
        # "User authentication and management are handled client-side using localStorage (key BOVISCAN_USERS)"
        # Default user: adm/123

        users = '[{"login":"adm","password":"123","role":"analyse","label":"Administrateur"}]'

        # Navigate to the page
        page.goto("http://localhost:3000/")

        # Login
        page.fill("#input-login", "adm")
        page.fill("#input-password", "123")
        page.click("button[type='submit']")

        # Wait for dashboard to load
        page.wait_for_selector("#view-analysis", state="visible")

        # Verify default granularity
        granularity = page.input_value("#analysis-granularity")
        print(f"Default Granularity Value: {granularity}")

        # Take screenshot of the Analysis Dashboard showing the granularity setting
        page.screenshot(path="verification/dashboard_granularity.png")

        browser.close()

if __name__ == "__main__":
    run()
