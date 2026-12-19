# Contract: wallpaper helper without external-change detection

This supersedes the `externalChange` event and rules 3 to 6 of
[001 wallpaper-helper.md](../../001-photos-wallpaper-rotation/contracts/wallpaper-helper.md), and N3 of
[009 rotation-and-menu.md](../../009-never-auto-pause/contracts/rotation-and-menu.md). Those records
aren't edited.

- The helper no longer watches `com.apple.wallpaper/Store/Index.plist`, an undocumented file the App
  Sandbox blocks. The `externalChange` event and its latch are gone.
- **Running**: the current photo is re-applied on every Space switch and display change, also over a
  wallpaper the user chose.
- **Paused**: the app sends `{"id", "cmd": "hold"}`, also after "Next photo" while paused. The helper
  then re-applies only on screens showing one of our photos, so a wallpaper the user chose stays. The
  next `show` ends the hold.
