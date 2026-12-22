# @elgato/widget

Type declarations for HTML widget pages in Stream Deck 9. Install as a development dependency. Stream Deck provides the JavaScript module through an import map, so keep this import external when bundling your page.

```ts
import streamDeck from "@elgato/widget";

streamDeck.onWillAppear(({ layout }) => {
    console.log(layout.size);
});
```

The backend uses `@elgato/streamdeck`. Keep `index.d.ts` in sync with `StreamDeck/SDWidgetRenderer/lib/streamdeck-widget.d.ts` in the desktop app.
