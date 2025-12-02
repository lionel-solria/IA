# BoviScan NextGen (Vanilla JS Version)

This is a full web version of BoviScan NextGen, rewritten in Vanilla JavaScript and HTML. No build tools are required.

## How to Run

1.  **Simple Server**: You need to serve the files using a simple HTTP server because of ES Module security policies in browsers (CORS).
    *   **Python**: `python3 -m http.server 8000`
    *   **Node**: `npx serve`
    *   **VS Code**: Use "Live Server" extension.

2.  Open your browser to `http://localhost:8000` (or whatever port your server uses).

## Configuration

*   **API Key**: The application uses Google Gemini API. When you try to run an analysis, the app will ask you to input your API Key. It will be saved in your browser's LocalStorage.

## Accounts

*   **Admin**: Login: `adm`, Password: `123`
*   **Client**: Login: `client`, Password: `client`
