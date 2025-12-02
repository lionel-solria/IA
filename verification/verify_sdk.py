
import os
from playwright.sync_api import sync_playwright

def verify_gemini_sdk_load():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()
        page.on("console", lambda msg: print(f"Browser Console: {msg.text}"))

        try:
            page.goto("http://localhost:8001/verification/test_gemini_sdk.html")
            page.wait_for_selector("#logs div", timeout=5000)

            # Wait a bit for async checks
            page.wait_for_timeout(2000)

        except Exception as e:
            print(f"Error: {e}")
        finally:
            browser.close()

if __name__ == "__main__":
    verify_gemini_sdk_load()
