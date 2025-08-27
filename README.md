# 5‑Hour Weather Forecast — PWA (v5.3c)
- English map labels: CARTO → MapTiler(language=en) → OSM
- Inline SVG map pin (always visible) & popup with first-hour snapshot
- Manual Refresh + optional Auto fetch on map click
- Search, geolocation, manual coordinates
- PWA: manifest + service worker (offline), icons, Netlify files
- Diagnostic boot banner shows version and runtime errors
**Tip:** To force English labels everywhere, add before </body> in index.html:
<script>window.MAPTILER_KEY="YOUR_KEY_HERE";</script>
