GAMING LOUNGE MANAGER
=====================

START:   double-click  start.bat
         (the first time, a "Gaming Lounge" shortcut is also placed on your Desktop)
STOP:    double-click  stop.bat    (or just leave it running all day)

While the app runs there is a small minimised window called "Lounge server".
Leave it open. Closing it stops the app, but your data stays safe.

YOUR DATA
---------
Everything is in the  data  folder next to start.bat. Copy that folder to keep a backup.

FORGOT THE OWNER PIN?
---------------------
1. Close the app (stop.bat).
2. In the  data  folder, make a text file named  reset-owner-pin.txt
   containing only the new PIN (4 to 8 digits).
3. Start the app again. The PIN is changed and the file is deleted.

START WITH WINDOWS (optional)
-----------------------------
autostart-on.bat makes the app start when Windows starts. autostart-off.bat undoes it.

NOTES
-----
* The app only works on this laptop. It is not reachable from other devices.
* Timer alerts make a sound only after you have signed in on this screen.
  Keep the app window open (not minimised) so alerts are on time.
* If the app says port 3000 is busy, close the other program that uses it.
