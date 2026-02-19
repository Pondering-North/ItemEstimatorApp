# Item Price Estimator

## How to Run Locally

This is a static web application. You can run it using any simple HTTP server.

### Using Python (Recommended for macOS)
Run the following command in the terminal:
```bash
python3 -m http.server 8080
```
Then open your browser to: [http://localhost:8080](http://localhost:8080)

### Using Node.js
If you have Node.js installed:
```bash
npx http-server
```

## Features
- **Camera Capture**: Take photos of items.
- **Grounding**: Uses Google Gemini API to identify items and estimate prices.
- **API Key**: Requires a valid Google Gemini API Key.
