# Agent Notify

Dependency-free Vercel-App für Telegram-Start-/Endmeldungen und die gesamte
verstrichene Zeit dazwischen. Mit deutscher Testoberfläche und signierten
Start-Belegen; ohne Datenbank oder GitHub Actions. Lizenziert unter [MIT](LICENSE).

![Agent Notify Website mit Telegram-Vorschau, Einrichtung, Testkonsole und Prompt-Vorlage](docs/images/website.png)

_Echter Browser-Screenshot mit Beispieldaten und leerem Schlüsselfeld._

## Eigene Instanz statt gemeinsamem Dienst

Du kannst dieses Repository forken und mit deinem eigenen Telegram-Bot betreiben.
Die Website ist keine zentrale Plattform: Jede Kopie nutzt ausschließlich die
Secrets und den Chat ihres jeweiligen Betreibers. Kopiere keine fremden Secrets.

1. [Repository forken](https://github.com/noahfuchs2/agent-notify/fork).
2. Den Fork als eigenes Vercel-Projekt importieren und untenstehende Einrichtung
   durchführen. Eigenen Bot, Chat und Zugriffsschlüssel verwenden.
3. Auf der Startseite testen und die Prompt-Vorlage kopieren. Sie setzt automatisch
   die URL deiner Instanz ein, und bietet eine Vorlage ohne Schlüssel oder ausdrücklich einen Prompt mit Schlüssel an.
4. Für weitere Agenten einen anderen Namen/Farbpunkt wählen. Den Schlüssel nur
   privat einsetzen und den optionalen GET-Modus bewusst aktivieren.

Die Oberfläche zeigt eine als solche markierte Beispielvorschau, eine POST-
Testkonsole, einen Ping-Test und eine kopierbare Agenten-Vorlage. Es gibt kein
Tracking, keine externen Schriftarten und optionale lokale Browser-Speicherung (siehe unten).

## Deployment und Einrichtung

1. In Vercel importieren: Framework **Other**, kein Build Command, Node **24.x**.
   `vercel.json` legt `public` als Output-Verzeichnis fest.
2. Einen Telegram-Bot über BotFather erstellen. Den privaten Chat mit dem Bot
   öffnen und **Start** drücken. Die eigene Chat-ID z. B. privat über die
   Telegram-Bot-API `getUpdates` ermitteln. Bot-Token nicht auf fremden Webseiten
   zur Chat-ID-Ermittlung eingeben.
3. In Vercel unter Settings → Environment Variables eintragen:

   | Variable | Zweck |
   | --- | --- |
   | `TELEGRAM_BOT_TOKEN` | Token von BotFather |
   | `TELEGRAM_CHAT_ID` | Empfänger, als String (auch negative Gruppen-IDs möglich) |
   | `NOTIFY_ACCESS_KEY` | Zufälliger Schlüssel, mindestens 32 Zeichen |
   | `ALLOW_AGENT_GET` | Standard `false`; optional `true`, siehe unten |

   Schlüssel lokal erzeugen: `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
   `.env.example` enthält nur Platzhalter; lokale `.env`-Dateien sind ignoriert.
4. Nach dem Setzen/Ändern der Variablen **neu deployen**. Passende Umgebung
   (Production/Preview) auswählen. Keine Zugangsdaten ins Repository schreiben.
5. Startseite öffnen, Zugriffsschlüssel ins Passwortfeld eintragen, **Start
   senden**, etwas warten, dann **Ende senden**. Zwei Nachrichten sollten ankommen.
   Der Beleg bleibt nur bis zum Neuladen; der Schlüssel nur bei aktivierter Merken-Option darüber hinaus.

Der Ping und ggf. Agenten-GET müssen ohne Vercel-Login erreichbar sein. Nicht
pauschal den Schutz anderer vertraulicher Projekte abschalten.

## API

- `GET /api/ping`: öffentliches `OK`, ohne Seiteneffekte.
- `POST /api/notify`: `Authorization: Bearer <NOTIFY_ACCESS_KEY>` und JSON-Body.
- Start: `{"event":"start","task":"Kurzbeschreibung","agent":"🔵 Atlas"}` (max. 200 Zeichen).
- Antwort: Text mit `OK startedAt=…` und `receipt=…` auf eigener Zeile.
- Ende: `{"event":"end","receipt":"BELEG","summary":"Satz eins. Satz zwei."}`.
  Zusammenfassung max. 1200 Zeichen; zwei Sätze sind eine Agenten-Konvention,
  keine automatische sprachliche Prüfung.
- Rückfrage: `{"event":"feedback","receipt":"BELEG","message":"Welche Variante soll ich umsetzen?"}`.
  Nachricht erforderlich, maximal 1200 Zeichen. Antwort: `OK feedbackAt=…`.
  Name und Aufgabe stammen aus dem Beleg. Die Rückfrage beendet die Aufgabe
  nicht: denselben Beleg für weitere Rückfragen und das Ende aufbewahren.
- End-Antwort: `OK durationMs=…` und `endedAt=…`.
- Fehler: 400 ungültige Eingabe/Beleg, 401 falscher Schlüssel, 405 Methode,
  503 fehlende Konfiguration, 502 Telegram fehlgeschlagen oder Versand unklar.

Der Server signiert Agentenname, Startzeit, Aufgabe und ID mit HMAC-SHA256. Belege gelten
maximal sieben Tage. Beide Zeitpunkte werden vor dem jeweiligen Telegram-Aufruf
erfasst. Gemessen wird verstrichene Gesamtzeit einschließlich Wartezeiten, nicht
aktive Rechenzeit. Schlüsselrotation macht alte Belege ungültig.

## Optionaler GET-Modus für eingeschränkte Agenten-Webwerkzeuge

**Bewusster Kompromiss, nicht der bevorzugte API-Weg.** Erst mit
`ALLOW_AGENT_GET=true` akzeptiert `/api/notify` GET mit diesen URL-Parametern:

```text
/api/notify?event=start&key=ZUGRIFFSSCHLUESSEL&agent=URL_KODIERTER_NAME&task=URL_KODIERTE_AUFGABE
/api/notify?event=feedback&key=ZUGRIFFSSCHLUESSEL&receipt=START_BELEG&message=URL_KODIERTE_RUECKFRAGE
/api/notify?event=end&key=ZUGRIFFSSCHLUESSEL&receipt=START_BELEG&summary=URL_KODIERTE_ZWEI_SAETZE
```

Alle Werte korrekt URL-kodieren. Dieser Zugriffsschlüssel ist **nicht** der
Telegram-Bot-Token. Dennoch ist er ein Secret und erlaubt Versand an deinen Chat.
URLs können in Chat-/Tool-Verläufen, Proxy-/Server-Logs und Browserhistorien
landen. Nur für ein privates Testprojekt verwenden, nicht öffentlich teilen;
nach dem Test Schlüssel rotieren und den GET-Modus möglichst deaktivieren.
Link-Scanner, Prefetcher oder wiederholte Werkzeugaufrufe können Nachrichten
auslösen. HEAD hat absichtlich keine Seiteneffekte und wird abgewiesen.

Für den nächsten Agenten-Test zuerst den Browser-Test durchführen. Dann, nur
wenn dieser Kompromiss akzeptiert ist, GET aktivieren und eine URL mit einem
separaten, kurzlebigen Test-Zugriffsschlüssel bereitstellen. Niemals den
Telegram-Bot-Token im Chat oder in einer URL teilen.

## Vorbereitete Fortsetzungslinks

Ein erfolgreicher **GET-Start** liefert zusätzlich zu `receipt` zwei Zeilen:

```text
endUrl=/api/notify?event=end&key=…&receipt=…&summary=
feedbackUrl=/api/notify?event=feedback&key=…&receipt=…&message=
```

Die tatsächlichen Werte enthalten bereits den vollständigen URL-kodierten
Zugriffsschlüssel und den signierten Beleg. Der Agent setzt die eigene Basis-URL
vor den relativen Pfad und hängt **nur** die mit `encodeURIComponent` kodierte
Zusammenfassung bzw. Frage an. Den Pfad nicht erneut komplett kodieren, nicht aus
dem Gedächtnis rekonstruieren und keine Parameter ersetzen. Beide Pfade stammen
immer aus derselben Start-Antwort und bleiben auch nach einer Rückfrage gültig.
Leere summary-/message-Werte werden abgewiesen und lösen keine Nachricht aus.

Die Links werden bewusst nur beim eingeschalteten GET-Transport zurückgegeben.
POST-Antworten bleiben unverändert und geben den Bearer-Schlüssel nicht zurück.
Bei unklarem Telegram-Versand eines GET-Starts (502) werden Beleg und Links zur
Wiederherstellung ebenfalls geliefert, sofern das Werkzeug Fehler-Bodies anzeigt.
Dies ist kein Anlass für einen automatischen erneuten Start.

**Die Links enthalten ein Secret:** nicht öffentlich teilen oder in Screenshots
übernehmen. Sie haben dieselben URL-/Log-Risiken wie bisherige GET-Aufrufe. Alte
Clients mit `receipt` bleiben kompatibel, die Signaturprüfung unverändert aktiv.
Die kopierbare Website-Vorlage und `docs/agent-prompt.md` bevorzugen die Links;
Übertragungsfehler durch Agenten sind dadurch weniger wahrscheinlich, aber nicht
ausgeschlossen. Es wird kein dauerhafter Speicher benötigt.

## Grenzen

- Kein dauerhaftes Aufgabenregister, keine Versandgarantie, keine Deduplizierung
  oder persistente Rate-Limits. Wiederholte Start-/End-Aufrufe können doppelte
  Nachrichten erzeugen. IDs bleiben intern im signierten Beleg und werden nicht
  in Telegram angezeigt.
- Bei Timeout kann Telegram bereits zugestellt haben. Keine automatischen
  Wiederholungen. Beim Start liefert auch ein 502 nach Möglichkeit den Beleg,
  damit er nicht verloren geht.
- Bei Agenten-Abbruch fehlt ggf. der End-Aufruf. Eine AGENTS.md wäre nur eine
  Erinnerung, kein Abschluss-Hook. Keine Garantie auf Echtzeit-Zustellung;
  Netz, Telegram und Serverless-Cold-Starts können verzögern.
- Vor öffentlichem/Mehrbenutzerbetrieb: langlebige Speicherung,
  Idempotenz, Rate-Limits und ein robuster authentifizierter POST-Transport
  ergänzen. Diese App ist ein privater Prototyp.

## Entwicklung

`npm test` führt Handler-Tests mit gemocktem Telegram aus; keine echten Nachrichten
oder Zugangsdaten nötig. Optional `npx vercel dev` für lokale Vorschau (Vercel-
Anmeldung/Projektverknüpfung ggf. nötig). Keine Runtime-Abhängigkeiten.

## Benachrichtigungston

Startmeldungen werden serverseitig mit Telegrams `disable_notification: true`
versendet, also still. Endmeldungen und Rückfragen verwenden `disable_notification: false`
und damit die normalen Benachrichtigungseinstellungen des Chats. Ein Ton oder
Vibration bei Abschluss ist nicht garantiert: Stummgeschaltete Chats,
Nicht-stören-Modus und die Geräte-/Telegram-Einstellungen bleiben maßgeblich.
Das gilt gleichermaßen für POST, den optionalen GET-Modus und die Testoberfläche.
Keine neuen Umgebungsvariablen oder Prompt-Parameter erforderlich.

## Nachrichtenformat und Agentenname

```text
[🔵 Atlas] ⏳ Start
Login-Seite überarbeiten

[🔵 Atlas] ❓ Braucht Rückmeldung
Login-Seite überarbeiten

Welche Designvariante soll ich umsetzen?

[🔵 Atlas] ✅ Fertig · 2m 14s
Login-Seite überarbeiten

Login-Seite überarbeitet. Alle Tests erfolgreich.
```

`agent` ist beim Start optional (Standard: `Agent`). Maximal 40 Zeichen inklusive
Emoji, nicht leer, keine Steuerzeichen, Zeilentrenner oder eckigen Klammern.
Name und Farbe pro Chat beibehalten; parallele Chats unterschiedlich benennen.
Beim Ende zählt ausschließlich der Name aus dem signierten Beleg. Alte Belege
ohne Namen bleiben gültig und erscheinen als `[Agent]`.

Keine IDs oder technischen Zeitstempel in Telegram. Die Aufgabenzeile bleibt
auch am Ende erhalten, damit parallele Aufgaben desselben Agenten zuzuordnen sind.

**Kopierbare Prompt-Vorlage:** [docs/agent-prompt.md](docs/agent-prompt.md).
Der Schlüssel bleibt ein Platzhalter und wird nicht im Repository gespeichert.

## Rückfragen beantworten

Telegram meldet nur, dass der Agent dich braucht. Antworte im ursprünglichen
Agenten-Chat; es gibt keine Rückleitung von Telegram zum Agenten. Die Wartezeit
zählt zur Gesamtdauer. Der Beleg wird durch Rückfragen nicht verlängert und gilt
weiterhin maximal sieben Tage ab Start. Der Typ wird vom Agenten aktiv ausgelöst,
nicht automatisch erkannt. Website- und Repository-Prompt enthalten den Aufruf.

## Lizenz

[MIT](LICENSE) · Copyright (c) 2026 noahfuchs2. Nutzung, Änderung und Weitergabe
sind gemäß Lizenz gestattet; Copyright- und Lizenzhinweis müssen erhalten bleiben.

## Lokaler Prompt-Generator

Im Abschnitt „Prompt“ Emoji und Namen auswählen, optional als lokalen Favoriten
speichern und den Zugriffsschlüssel eingeben. Schlüssel und Namensfeld sind mit
der Testkonsole synchronisiert. Unterstützt werden bis zu 30 Namensfavoriten.

- **Vorlage ohne Schlüssel kopieren** behält den Platzhalter.
- **Prompt mit Schlüssel kopieren** setzt den Schlüssel nur für den expliziten
  Kopiervorgang ein; die sichtbare Vorschau bleibt ohne Secret. Danach stehen der
  Schlüssel in der Zwischenablage und beim Einfügen im Agenten-Chat.
- **Auf diesem Gerät merken** ist standardmäßig aus. Erst durch Aktivierung
  wird der Schlüssel in `localStorage` unter `agent-notify.preferences.v1`
  gespeichert. Namensfavoriten werden bei „Als Favorit speichern“ lokal abgelegt.
- Deaktivieren der Option entfernt den Schlüssel aus den gespeicherten Einstellungen.
  **Lokale Daten löschen** entfernt den App-Eintrag, leert beide Schlüsselfelder
  und die Favoriten. Andere Website-Daten, alte Chats und Zwischenablagen werden
  nicht gelöscht. Bereits offene andere Tabs ggf. neu laden oder schließen.

Speicherung ist pro Browserprofil und Origin, nicht geräteübergreifend. Ein
privates Browserfenster oder gesperrter Speicher kann die Speicherung verhindern;
die Oberfläche meldet das und bleibt ohne Speicherung nutzbar.

**Kein Passworttresor:** Der Schlüssel liegt unverschlüsselt im Browser-Speicher.
JavaScript derselben Website (auch manipuliertes) und Personen mit Zugriff auf
das Browserprofil können ihn lesen. Ausschließlich den eingeschränkten
`NOTIFY_ACCESS_KEY` verwenden, niemals den Telegram-Bot-Token. Kopieren allein
sendet nichts ans Backend. Die Merken-Option ist nur für vertrauenswürdige eigene
Geräte gedacht. Bei Verdacht auf Missbrauch den serverseitigen Schlüssel rotieren.
