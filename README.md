# Agent Notify

Minimaler Vercel-Starter für den ersten Erreichbarkeitstest. Ohne Framework,
Laufzeit-Abhängigkeiten, Datenbank oder Secrets.

## Auf Vercel deployen

1. Dieses Repository in Vercel als neues Projekt importieren.
2. Framework Preset: **Other**. Die `vercel.json` legt `public` als
   Output-Verzeichnis fest. Kein Build Command erforderlich.
3. Node.js **24.x** verwenden (auch in `package.json` angegeben).
4. Deployen. Es sind **keine Environment Variables** nötig.
5. `https://DEINE-DOMAIN/api/ping` öffnen: Erwartet werden HTTP 200 und `OK`.
6. Diese öffentliche Ping-URL im Agenten-Chat teilen, damit der Zugriff aus
   dessen Web-Werkzeug getestet werden kann.

Deployment Protection darf den anonymen Zugriff auf diesen Test-Deploy nicht
blockieren. Nutze dafür ggf. ein separates öffentliches Test-Projekt; schalte
nicht pauschal den Schutz anderer, vertraulicher Deployments ab.

## Enthalten

- `/`: statische deutsche Anleitung mit Link zum Test.
- `GET /api/ping`: Textantwort `OK`, ohne Caching oder Seiteneffekte.
- `HEAD /api/ping`: gleiche Header, kein Body.
- Andere Methoden: HTTP 405.

## Tests

```sh
npm test
```

Die Handler-Tests laufen mit dem eingebauten Node-Test-Runner ohne Installation
von Abhängigkeiten. Für eine lokale Vercel-Vorschau optional `npx vercel dev`
verwenden; dafür sind Vercel-Projektverknüpfung und ggf. Anmeldung nötig.

## Nächster Schritt

Erst nach dem Erreichbarkeitstest den Übertragungsweg für authentifizierte
Start-/End-Ereignisse festlegen und Telegram anbinden. Bot-Token und Chat-ID
gehören ausschließlich in serverseitige Secrets, niemals in URLs, dieses
Repository oder den Chat. GET-Ping bleibt bewusst ohne Seiteneffekte.

Die spätere Dauer soll die gesamte verstrichene Zeit zwischen Start und Ende
messen, inklusive Wartezeiten. Ein erfolgreicher Ping garantiert weder einen
geeigneten authentifizierten Schreibzugriff noch Echtzeit-Zustellung. Bei einem
Sitzungsabbruch kann ein vom Agenten auszulösendes End-Ereignis fehlen.
