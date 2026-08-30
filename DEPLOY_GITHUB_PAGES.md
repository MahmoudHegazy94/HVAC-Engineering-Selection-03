# Free deployment — GitHub Pages

1. Create a new GitHub repository, e.g. `hvac-engineering-selection`.
2. Upload the contents of this folder to the repository root.
3. In GitHub: **Settings → Pages**.
4. Under **Build and deployment**, choose **Deploy from a branch**.
5. Select branch `main` and folder `/ (root)`.
6. Save and wait for GitHub Pages to publish.

Your public URL will normally look like:

`https://YOUR-GITHUB-USERNAME.github.io/hvac-engineering-selection/`

The app is static, so no paid server/database is required for this V1.

Important:
- The current catalog data is embedded in `index.html` for simple static hosting.
- The canonical editable catalog is also stored in `data/catalog.json`.
- Future versions should load the catalog dynamically and add an admin/data-management layer.
