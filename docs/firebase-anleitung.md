# Firebase-Projekt für das Loto anlegen

Erledigt am 30.12.2026. Die Anleitung bleibt für den Fall, dass wir das Projekt neu anlegen müssen. Ändern sich die Regeln, gilt Schritt 3.

Am besten am PC, mit demselben Google-Konto wie bei Imposter. Alles bleibt im kostenlosen Spark-Tarif.

**Wichtig:** Fragt Firebase nach "Upgrade", "Blaze" oder einer Kreditkarte, immer ablehnen. Wir brauchen das nicht.

Die Menüs können auf Deutsch oder Englisch sein. Hier stehen die englischen Namen.

## 1. Projekt

1. [console.firebase.google.com](https://console.firebase.google.com/) öffnen und ein neues Projekt anlegen.
2. Name: `familien-loto`
3. Gemini und Google Analytics ausschalten, dann **Create project**.

## 2. Datenbank

1. [Realtime Database](https://console.firebase.google.com/project/_/database/) öffnen und `familien-loto` auswählen. Im Menü liegt sie unter **Databases & Storage**. Nicht mit "Firestore" verwechseln.
2. **Create database**
3. Standort: **Belgium (europe-west1)**. Das lässt sich später nicht mehr ändern.
4. **Locked mode** auswählen und bestätigen.

## 3. Regeln

1. In der Datenbank den Reiter **Rules** öffnen.
2. Alles, was dort steht, löschen.
3. Den Inhalt von [database.rules.json](../database.rules.json) einfügen.
4. **Publish**

So kommen die Regeln in die Zwischenablage (im Projektordner ausführen):

```powershell
Get-Content -Raw -Encoding utf8 database.rules.json | Set-Clipboard
```

## 4. Anmeldung ohne Konto

1. [Authentication](https://console.firebase.google.com/project/_/authentication/) öffnen (im Menü unter **Security**) und **Get started** drücken.
2. Reiter **Sign-in method**, dort **Anonymous** einschalten und speichern.

## 5. Web-App

Erst nach Schritt 2 machen, sonst fehlt die Adresse der Datenbank.

1. Auf der Übersichtsseite des Projekts das Web-Symbol `</>` anklicken.
2. Name: `Loto`. **Firebase Hosting nicht ankreuzen.**
3. **Register app**
4. Den Block `const firebaseConfig = { ... }` kopieren und Claude in den Chat schicken.

Dieser Block ist kein Geheimnis, er steht später in der Webseite. Den Schutz geben allein die Regeln aus Schritt 3.

Danach prüft Claude mit `python tools/test_rules.py`, ob alles richtig eingestellt ist. Das Skript legt kurz einen Testraum und fünf Testnutzer an und löscht sie wieder.
