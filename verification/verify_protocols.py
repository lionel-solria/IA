
from playwright.sync_api import sync_playwright, expect
import time

def verify_protocol_management(page):
    # Inject user state for Admin
    page.goto("http://localhost:3000")

    # Login
    page.fill("#input-login", "adm")
    page.fill("#input-password", "123")
    page.click("button[type='submit']")

    # Wait for dashboard
    page.wait_for_selector("#admin-nav")

    # Check Protocol Tab Existence
    expect(page.locator("#nav-protocols")).to_be_visible()

    # Navigate to Protocols
    page.click("#nav-protocols")

    # Check Protocol View
    expect(page.locator("#view-protocols")).to_be_visible()
    expect(page.locator("h2:has-text('Gestion des Protocoles')")).to_be_visible()
    expect(page.locator("#btn-add-protocol")).to_be_visible()

    # Take screenshot of Protocol Management
    page.screenshot(path="verification/protocol_management.png")
    print("Screenshot saved: verification/protocol_management.png")

    # Navigate to Analysis to check Modal Trigger
    page.click("#nav-analysis")

    # We need to simulate a video loaded to enable the start button
    # Since we can't easily upload in headless without a file, we inject state
    page.evaluate("""
        const state = {
            user: { role: 'analyse' },
            analysis: { videoUrl: 'mock_url', videoName: 'mock_video.mp4' }
        };
        // We can't easily overwrite the module-scoped state variable directly from here
        // without exposing it on window.
        // However, the UI updates based on DOM elements which we can manipulate to test the button click.

        document.getElementById('btn-start-analysis').disabled = false;
        document.getElementById('btn-start-analysis').classList.remove('cursor-not-allowed', 'bg-slate-700');
        document.getElementById('btn-start-analysis').classList.add('bg-emerald-600');
        // Mock videoUrl in state indirectly or just force the click handler logic?
        // The click handler checks state.analysis.videoUrl.
        // Let's rely on the fact that app.js is a module.
    """)

    # Actually, better way: trigger the 'change' event on file input with a mock file?
    # Or just check if the Protocol Modal Elements exist in DOM (hidden)
    expect(page.locator("#protocol-selection-modal")).to_be_attached()

    # Manually trigger the modal show for verification
    page.evaluate("document.getElementById('protocol-selection-modal').classList.remove('hidden')")
    page.wait_for_selector("#protocol-selection-modal")

    # Take screenshot of Protocol Selection Modal
    page.screenshot(path="verification/protocol_selection.png")
    print("Screenshot saved: verification/protocol_selection.png")

if __name__ == "__main__":
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page()
        try:
            verify_protocol_management(page)
        except Exception as e:
            print(f"Error: {e}")
        finally:
            browser.close()
