# Puka Solver

A static, browser-based Animal Shogi puzzle board and exact move solver that runs 100% client-side in your browser (no backend or API keys required).

## Host on GitHub Pages (Web Access from GitHub)

1. Push this project to a GitHub repository on the `main` branch.
2. Open your repository on GitHub and go to **Settings → Pages**.
3. Under **Build and deployment → Source**, select **GitHub Actions**.
4. GitHub will automatically run the included workflow (`.github/workflows/deploy.yml`) and publish the live web app at `https://<your-username>.github.io/<your-repo-name>/`.

## Local Development

```bash
npm install
npm run dev
```

Build the static production bundle into `dist/`:

```bash
npm run build
```
