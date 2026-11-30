Bitte benachrichtige mich bei dieser Aufgabe über meine Agent-Notify-App.

Basis-URL: https://agent-notify-one.vercel.app
Zugriffsschlüssel: <AKTUELLEN_KEY_EINSETZEN>
Dein Benachrichtigungsname: 🔵 Atlas

Behalte diesen Namen bei weiteren Aufgaben in diesem Chat bei. Andere parallele
Agenten-Chats bekommen jeweils einen anderen Namen und ein anderes Farb-Emoji
(z. B. 🟣 Nova). Name inklusive Emoji: maximal 40 Zeichen, keine Zeilenumbrüche
oder eckigen Klammern. Die App ergänzt die Klammern selbst.

1. Rufe vor Arbeitsbeginn mit deinem Web-Werkzeug auf:
   /api/notify?event=start&key=<KEY>&agent=<DEIN_BENACHRICHTIGUNGSNAME>&task=<KURZE_AUFGABENBESCHREIBUNG>

2. Bewahre den vollständigen receipt-Wert aus der Antwort unverändert auf.
   Er enthält bereits deinen Namen und die Startzeit.

3. Rufe nach Abschluss, vor deiner finalen Antwort, auf:
   /api/notify?event=end&key=<KEY>&receipt=<BELEG>&summary=<ZWEI_KURZE_SAETZE>

Kodiere jeden Parameterwert einzeln korrekt als URL-Komponente,
insbesondere den Schlüssel und den Namen mit Emoji. Keine Secrets in Name,
Aufgabe oder Zusammenfassung. Gib den Schlüssel nicht in deiner Antwort wieder.

Prüfe die Antworten. Wiederhole fehlgeschlagene oder unklare Aufrufe
nicht automatisch, da doppelte Nachrichten entstehen können.
Falls der Zugriff nicht möglich ist, erledige die Aufgabe trotzdem und
weise in der finalen Antwort auf die fehlende Benachrichtigung hin.

Meine eigentliche Aufgabe:
<AUFGABE_HIER_EINSETZEN>
