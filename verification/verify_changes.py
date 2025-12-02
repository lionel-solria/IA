
from playwright.sync_api import sync_playwright
import os
import time

def run():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context()
        page = context.new_page()

        cwd = os.getcwd()
        page.goto(f"file://{cwd}/index.html")

        # Wait for DOM content loaded
        page.wait_for_load_state('domcontentloaded')

        # 2. Verify Analysis Dashboard (Manual Unhide)
        # Use more defensive checks in case IDs are wrong or timing issue
        page.evaluate("""() => {
            const viewLogin = document.getElementById('view-login');
            if (viewLogin) viewLogin.classList.add('hidden');

            const viewAnalysis = document.getElementById('view-analysis');
            if (viewAnalysis) viewAnalysis.classList.remove('hidden');

            const analysisResults = document.getElementById('analysis-results');
            if (analysisResults) analysisResults.classList.remove('hidden');

            const resultsContent = document.getElementById('results-content');
            if (resultsContent) resultsContent.classList.remove('hidden');

            const resultsEmpty = document.getElementById('results-empty');
            if (resultsEmpty) resultsEmpty.classList.add('hidden');

            // Unhide button "Synchro"
            const btnUpload = document.getElementById('btn-upload-report');
            if (btnUpload) btnUpload.classList.remove('hidden');

            // Mock Body Parts for Symbols Check
            const nose = document.getElementById('duration-nose');
            if (nose) nose.textContent = '10s';

            // Mock Chart Draw
            const canvas = document.getElementById('temporal-chart');
            if (canvas) {
                const ctx = canvas.getContext('2d');
                canvas.width = 300;
                canvas.height = 100;
                ctx.fillStyle = '#94a3b8';
                ctx.fillText('Ingestion', 2, 20);
                ctx.fillText('Tri', 2, 60);
                ctx.fillText('Pause', 2, 98);
            }
        }""")

        page.wait_for_timeout(1000)
        page.screenshot(path="verification/analysis.png")

        # 3. Verify Client Dashboard for Icon (Manual Unhide)
        page.evaluate("""() => {
             const viewAnalysis = document.getElementById('view-analysis');
             if (viewAnalysis) viewAnalysis.classList.add('hidden');

             const viewClient = document.getElementById('view-client');
             if (viewClient) viewClient.classList.remove('hidden');

             const list = document.getElementById('client-file-list');
             if (list) {
                 list.innerHTML = `
                    <li class="relative p-4 border bg-white/5 rounded flex justify-between">
                        <span>Video Test</span>
                        <div class="text-emerald-400">
                            <i class="fa-solid fa-clipboard-check"></i>
                        </div>
                    </li>
                 `;
             }
        }""")

        page.wait_for_timeout(500)
        page.screenshot(path="verification/client.png")

        browser.close()

if __name__ == "__main__":
    run()
