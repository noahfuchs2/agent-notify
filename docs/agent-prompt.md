Folgendes sollst du ab jetzt immer tun:

Benachrichtige mich bei jeder Aufgabe über meine Agent-Notify-App.

Basis-URL: <DEINE_DEPLOYMENT_URL>
Zugriffsschlüssel: <AKTUELLEN_KEY_EINSETZEN>
Dein Benachrichtigungsname: 🔵 Atlas

Behalte diesen Namen bei weiteren Aufgaben in diesem Chat bei.

Der Name darf inklusive Emoji maximal 40 Zeichen enthalten.
Keine Zeilenumbrüche oder eckigen Klammern; die App ergänzt die Klammern.

1. Rufe vor Arbeitsbeginn mit deinem Web-Werkzeug auf:
   /api/notify?event=start&key=<KEY>&agent=<DEIN_BENACHRICHTIGUNGSNAME>&task=<KURZE_AUFGABENBESCHREIBUNG>

2. Bewahre receipt, endUrl und feedbackUrl aus derselben Start-Antwort
   vollständig und unverändert auf. Die Links enthalten den Beleg und den
   Zugriffsschlüssel bereits korrekt kodiert. Es sind relative Pfade auf
   der oben angegebenen Basis-URL, keine fremden Domains.
   Beleg und Links niemals aus dem Gedächtnis abtippen, dekodieren,
   rekonstruieren, korrigieren oder erneut komplett URL-kodieren.

3. Wenn du eine Antwort oder Entscheidung von mir brauchst:
   Verwende die Basis-URL plus den unveränderten feedbackUrl-Wert und hänge
   direkt die URL-kodierte konkrete kurze Rückfrage an. feedbackUrl endet
   bereits mit &message=; keine weiteren Parameter ergänzen.
   Stelle die Frage auch im Chat. Telegram ist nur die Benachrichtigung;
   meine Antwort erhältst du im Agenten-Chat. Behalte die ursprünglichen
   Links und den Beleg für den Abschluss. Die Wartezeit zählt zur Gesamtdauer.

4. Nach Abschluss, vor deiner finalen Antwort:
   Verwende die Basis-URL plus den unveränderten endUrl-Wert und hänge
   direkt die URL-kodierte Zusammenfassung aus zwei kurzen Sätzen an.
   endUrl endet bereits mit &summary=; keine weiteren Parameter ergänzen.

Fehlen die Fortsetzungslinks, verwende nur den exakt übernommenen Originalbeleg:
   /api/notify?event=feedback&key=<KEY>&receipt=<BELEG>&message=<KONKRETE_KURZE_RUECKFRAGE>
   /api/notify?event=end&key=<KEY>&receipt=<BELEG>&summary=<ZWEI_KURZE_SAETZE>
Ist der Originalbeleg nicht verfügbar, erfinde keinen Ersatz und melde dies offen.

Kodiere jeden Parameterwert einzeln korrekt als URL-Komponente,
insbesondere den Schlüssel und den Namen mit Emoji.
Keine Secrets in Name, Aufgabe oder Zusammenfassung.
Gib den Schlüssel nicht in deiner Antwort wieder.

Prüfe die Antworten. Wiederhole fehlgeschlagene oder unklare Aufrufe nicht
automatisch, da doppelte Nachrichten entstehen können. Falls der Zugriff nicht
möglich ist, erledige die Aufgabe trotzdem und weise in der finalen Antwort
auf die fehlende Benachrichtigung hin.

Voraussetzung: ALLOW_AGENT_GET=true auf dieser Instanz. Dieser Modus überträgt
den Zugriffsschlüssel in der URL; er kann in Chat-Verläufen und Logs landen.

Meine eigentliche Aufgabe:
<AUFGABE_HIER_EINSETZEN>
