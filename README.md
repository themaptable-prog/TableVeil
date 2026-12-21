# TableVeil

TableVeil is a phone-first 3D battle map. The host keeps the world. Players mark intended actions and a DM moves the pieces. Your group handles dice, turns and rules.

Already have a site link? Start with [device setup](#prepare-each-device), then [join a session](#try-a-first-session).

## Publish to GitHub Pages

1. Unpack the complete release into your Pages branch. Place `index.html` at the root. Preserve subfolders, `.nojekyll`, `.gitattributes`, `sw.js` and `release.json`.
2. Commit and push. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, select the branch and **/(root)**, then save.
3. Open the published HTTPS address in Chrome, for example `https://YOUR-NAME.github.io/YOUR-REPO/`. The developer editor is at `./studio/`. Both use bundled dependencies.
4. Send everyone the same site address. GitHub Pages serves the application. Worlds, character galleries and design libraries stay in browser storage. Live changes travel through the host's session.

**Keep backups, exports and private screenshots outside the repository.** For local development, run `python3 -m http.server 8000` from the app folder and open `http://localhost:8000/` on that computer. Use HTTPS on other devices.

## Prepare each device

Use a current browser with WebGL 2. While online, select **Menu → Install & updates → Install TableVeil** if offered, or use Chrome's install command. On iPhone or iPad, look under **Share → Add to Home Screen**.

Launch the saved app and **Verify offline files** for both TableVeil and Studio. Try reopening a saved world offline. If needed, reconnect and **Repair offline files**. Request persistent storage where available, avoid private browsing and keep backups.

## Try a first session

1. Open the sample village **Briarwater** on the host device. Tap **Play → View as** to compare **Whole party**, **Bryn** and **Ash**. Switch back to **Move**.
2. Tap **Invite**, pick a [connection](#choose-a-connection) and select **Start session**. Keep the host awake and the app in the foreground.
3. On another device, open **Menu → Join a table**, enter a name and choose a role. For a room, scan the QR, enter the eight-character code or paste the link, then select **Request to join**. For offline pairing, exchange the offer and answer below. Verify each name and role on the host before choosing **Approve**.
4. For a player, open **Session → Connected devices** on the host and assign **Bryn** or **Ash** under **Character**. Each character has one seat. For a new character, let the player use **Choose character** at the campfire. Place their requested miniature on a public tile in **Live** mode.
5. On the player's device, tap **Move** and a visible tile, adjust **Height above target** if needed, then tap **Send marker**. On the host, open **Move → Requests** and choose **Move character** or **Clear**.

### Choose a connection

| Connection | How it works |
| --- | --- |
| **PeerJS · Wi-Fi with internet** | PeerJS Cloud introduces devices. A public STUN service helps establish direct WebRTC connections. No TURN relay is configured. |
| **This browser · second tab** | Use the code or link in another tab or window of the same site and browser profile. Useful for rehearsals and extended displays. |
| **Local PeerServer · LAN** | Provide an HTTPS PeerServer reachable and trusted by each device, e.g. `https://lan.example.org:9000/peerjs`. The QR or link carries the address. With a code, enter the URL separately. Pages does not run PeerServer. |
| **Offline · two-way pairing** | Save the app offline first. On shared Wi-Fi, the guest scans the host's offer and chooses **Make answer**. The host selects **Scan answer** and approves the request. Alternatively exchange both messages as text and select **Connect**. Use **Create new offer** for each additional device or reconnection. |

If pairing fails, check camera and local-network permissions, use the same build and avoid Wi-Fi with client isolation. Closing or suspending the host can disconnect everyone. There is no automatic host transfer.

### Roles and the shared screen

- **Player** sees their assigned miniature's view. While waiting, use **Hero**, **Body**, **Face**, **Gear** and **Scene**. **Save** keeps a miniature and its scenery on that device. Only the requested miniature goes to the DM.
- **Co-DM** sees shared construction beyond player sight. Grant **Build shared areas**, **Move pieces & resolve requests**, **Publish shared edits** and **Direct the Table camera** independently. Without publishing access, changes go to the host's **Session → Edit proposals** for review. Hidden edits also require review.
- **Table screen** is for the group. Connect a laptop to the TV, join from the laptop and show only that view. On the DM device use **Move → Table** to choose **Broadcast**, **Direct camera** or **Blackout**. **Whole party** shows the overlap of all placed public player characters, including unassigned ones. Choosing one character may reveal more. With no such character, the table is empty.

For one device, use **Preview Table** or **Hand over this phone**. The temporary passcode helps prevent accidental changes. Tabs in the same browser profile share access to saved data. Use a separate guest device for privacy.

## Build and run an encounter

Drag to orbit, pinch or scroll to zoom, and use two fingers or right-drag to pan. **Menu → Display** offers **Pan**, **Overhead**, grid opacity, cutaway, floor slicing and highlights. Use **Frame map** to recover the view. Expand a tool panel using its header control. On slower phones, choose **Low** detail and start with a smaller arena.

- **Worlds** opens from the world name or menu. Choose **New world**, pick a grid size and select an arena or **Blank grid**. Set **Feet per grid** here. A blank grid needs a publicly placed hero before players can see it.
- **Build** changes terrain. Pick **Sculpt**, **Surfaces** or **Walls**, then tap opposite corners. For one tile, tap twice or use **Edit**. Try a quarter step, a side face or a copied selection under **More**. Use **Lighting** to set sun, ambient light, haze and weather. **Work light** and **Cursor lamp** aid building.
- **Move** manages pieces. Use **Place** to search designs or **Heroes** to customise a miniature. Tap a piece to change supported states, pose, equipment, size or sight. Choose **Move here**, then tap a destination. **Pieces** finds hidden items and **Delete piece** removes the selected item.
- **Play** previews sight or lets a player send **Attention**, **Attack** and **Move** markers. Direct distance includes the marker height. Surface distance estimates a route along connected tiles to the anchor. These measurements do not enforce collisions or legal moves.

**Live** applies edits as you go, subject to permissions. Switch to **Draft** to stage several changes, then **Apply** or discard them. Other DMs can see a temporary selection preview on shared areas. Work in different areas to avoid overlapping changes. Review conflicts in **Session** or retry against the latest scene. Apply important map drafts before leaving or reloading.

### Tools to try

- In **Sculpt**, select an area, choose a grid step and tap the hand beside **Lower**. Drag vertically on the map. Release to commit one undoable edit. For a sloping edge choose a corner or side in **Gradient**.
- In **Surfaces**, choose water, acid or lava. **Dig & fill** recesses the tile. Use zero flow for still water. **Walls** supports a single grid line or the full perimeter of your selection.
- On a piece, choose **Move with another piece** and tap its carrier. Moving or turning the carrier moves linked pieces with it. Try attaching a hero to a boat. Equipment is fitted separately through **Weapon** and **Armour**.
- **Build → More → Scene cues** records poses, open and closed states, lighting and weather. Cues and saved character galleries are separate device-local data and are excluded from private world backups.
- In **Play**, tap a visible surface or piece, then drag vertically on the map to lift a marker. The slider offers fine control. **Still effects** in Display freezes animated effects on your device.

### Protect surprises

The host filters each guest's scene before sending updates. Use **Place privately** from the outset for secrets. In **Build → More**, **Host only** withholds selected tiles and their current contents. **Share tiles** restores those contents. Private pieces added separately require their own reveal. **Host only** and **Hidden** pieces are withheld even from co-DMs. **Invisible** pieces can be seen with true sight.

Camera cutaway works independently of character sight. **Low** doubles a light's effective reach, **Dark** allows sight for up to 12 grids in darkness and **True** ignores darkness. Range and obstacles still apply. Sight and lighting use approximations, so preview important reveals before play.

Never put secret text in a shared design or its dependencies. Guests may retain anything already shown. Hiding it later cannot recall a previous view. **Save image** captures the current view, which may include DM details.

## Designs, Studio and backups

- **Worlds → Back up** downloads a private `.tvworld` containing the map, hidden content and referenced designs. Use **Worlds → Import** on another host and review any updates. **Previous save** offers limited recovery. Browser storage can be cleared or evicted.
- **Menu → Manage assets** opens the design library. Export one design as `.tvasset` or several as a `.tvpack` with dependencies. Choose **Import files** and inspect the proposed revisions. **Apply** updates linked uses. **Import copies** gives independent IDs. **Restore previous** creates a new revision from an older one.
- **Menu → Open TableVeil Studio** opens the separate developer editor. Choose a design or **New**. Edit **Design** parameters, assemble **Parts** with sockets, and set transforms under **Poses**. Use **Data** for the validated definition. Studio keeps drafts locally until **Publish**. Choose **Publish as copy** to preserve an existing design.
- A registration ID links uses to a design revision. **Freeze design** pins a piece. **Follow updates** reconnects it. Host library changes can reach connected guests as their visible scenes need them. To work on another device, export the design, edit and publish it there, then import the revised file on the host.

Studio works with TableVeil's procedural models, materials and effect parameters. The catalogue includes colour and shape variants. It does not provide a complete monster compendium, arbitrary mesh import, skeletal animation authoring or a fluid physics simulation.

### Built-in collection

The [original design pack](designs/TableVeil-Builtin.tvpack) contains a manifest and 1,853 separate JSON definitions. This is a portable copy of the included catalogue. No initial import is necessary. Open the pack as a ZIP to read individual definitions. Export editable designs through Studio or **Manage assets** to preserve their revision history.

| Category | Entries |
| --- | ---: |
| Props | 1,000 |
| Terrain and surfaces | 300 |
| Lights | 240 |
| Creatures across 14 families | 140 |
| Weapons and armour | 120 |
| Walls and roofs | 16 |
| Effects | 12 |
| Heroes, poses and parts | 25 |

Many entries share a base model. The 1,000 props include 100 base shapes with ten variants each. The creatures are original fantasy miniatures. Some poses or gear can overlap on unusual bodies. This edition uses procedural Three.js models and WebGL 2. Lower detail limits the number of fully rendered lights. Character vision is independent of the device detail setting.

## Release an update

Before committing runtime changes, run the Python 3 script from the app folder. This example prepares the second release on 22 December 2026.

```sh
python3 make_release.py v2026.12.22.2
```

Use `vYYYY.MM.DD.N`. Running `python3 make_release.py --next` increments the build for the current Sydney date and restarts at `1` on a new day. This option requires Python 3.9 or later with time zone data. Omitting the argument keeps the current version. Publish `pwa.js`, `sw.js`, `release.json` and all changed files together. The offline installer checks exact file bytes. Avoid post-build rewriting.

Once Pages has published the complete release, choose **Menu → Install & updates → Check for updates**. End any live session and save work before **Restart & update**. Verify offline files again on each device. If a deployment is still propagating, retry after all files have reached Pages.

Bundled dependency notices are in [vendor/NOTICE.txt](vendor/NOTICE.txt).

## Developer checks

The delivered site runs directly from the release folder. Python and Playwright are optional tools for running the checks. Install them in your development environment, then run the checks from the release folder.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/sight.py
python3 tests/builder.py
python3 tests/session.py
python3 tests/test_offline.py --strict
```

The tests exercise the design registry and character vision, a touch-based editing and backup workflow, a multi-tab session and an offline restart of both apps. The editing and session tests use a local route and disable service workers to isolate the interface. The offline test starts a temporary loopback server and stops it before reopening the installed cache.

Before relying on the app at the table, try two real phones on your intended Wi-Fi, then a laptop plugged into the TV. Try a room code while online. Next, leave Wi-Fi on with the internet disconnected and try two-way pairing. Check that only the DM can see the private tripwire, approve a movement request and test the blackout button. Rehearse restoring a backup before a long campaign.
