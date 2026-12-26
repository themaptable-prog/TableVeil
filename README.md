# TableVeil

**v2026.12.27.1** · 52 world templates · 2,794 catalogue entries · 22 building plans · 135 guided demonstrations

TableVeil is a phone-first 3D battle map. The host keeps the world. Players mark intended actions and a DM moves the pieces. Your group handles dice and rules. The optional Encounter organiser can track turn order.

Start from **Home**. Use **Continue** for the last local world, **View all** to open or import a world, **Join a table** to connect, or **Create a hero** to save a miniature on this device. **Menu → Home** returns to the start screen. If you are hosting, this ends the live session after confirmation. A device locked in handover mode continues to show only the public table.

**Update every participating device before joining.** Use the same release for turn updates, discovery and layered visibility. Existing worlds keep their data.

Open **Walkthrough** on Home or **Menu → Live walkthrough** to rehearse the controls. [Walkthroughs](learn/) has a separate practice map, search, role filters and step-by-step playback. Use **Try it** to perform the highlighted action or **Show step** to watch it again. The play icon on a tool panel jumps to its lesson. Practice actions use sample data and simulated connections, invitations and file operations. They cannot edit your world or send a message to a player.

Already have a site link? Start with [device setup](#prepare-each-device), then [join a session](#try-a-first-session).

## Publish to GitHub Pages

1. Unpack a complete release into your Pages branch. For a changed-files update, unpack it over the previous build and follow its deletion list. Keep unchanged files. Place `index.html` at the root. Preserve subfolders, `.nojekyll`, `.gitattributes`, `sw.js` and `release.json`.
2. Commit and push. In the repository, open **Settings → Pages**, choose **Deploy from a branch**, select the branch and **/(root)**, then save.
3. Open the published HTTPS address in Chrome, for example `https://YOUR-NAME.github.io/YOUR-REPO/`. The developer editor is at `./studio/` and the practice area is at `./learn/`. All three use bundled dependencies.
4. Send everyone the same site address. GitHub Pages serves the application. Worlds, character galleries and design libraries stay in browser storage. Live changes travel through the host's session.

**Keep backups, exports and private screenshots outside the repository.** For local development, run `python3 -m http.server 8000` from the app folder and open `http://localhost:8000/` on that computer. Use HTTPS on other devices.

### Upgrading alongside Queuevid

The separate installation identities introduced in v2026.12.22.3 are preserved. Keep Queuevid installed. Dismiss any Chrome prompt offering to replace it. Apply this update in the existing TableVeil repository. On a device that has opened the older version, visit TableVeil in a regular Chrome tab, then choose **Menu → Install & updates → Check for updates**. Save any work, close other TableVeil and Studio tabs and use **Restart & update**. Confirm the version is **v2026.12.23.1** or newer before installing. The Chrome prompt should name TableVeil. Leave site data intact so browsers retain saved worlds and libraries.

The two manifests inherit their install IDs from their directory-specific launch URLs. Under the standard Pages path these are `/TableVeil/` and `/TableVeil/studio/`. An explicit manifest `"id": "./"` would assign both to the domain root, including when other repositories have their own scopes. Keep the project path, spelling and case stable when updating.

## Prepare each device

Use a current browser with WebGL 2. While online, select **Menu → Install & updates → Install TableVeil** if offered, or use Chrome's install command. On iPhone or iPad, look under **Share → Add to Home Screen**.

Launch the saved app and **Verify offline files** for both TableVeil and Studio. Try reopening a saved world offline. If needed, reconnect and **Repair offline files**. Request persistent storage where available, avoid private browsing and keep backups.

## Try a first session

1. On a new installation, choose **Continue** to open **Briarwater** on the host device. Tap **Play → View as** to compare **Whole party**, **Bryn** and **Ash**. Switch back to **Move**.
2. Tap **Invite**, pick a [connection](#choose-a-connection) and select **Start session**. Keep the host awake and the app in the foreground.
3. On another device, open **Home → Join a table**, enter a name and choose a role. For a room, scan the QR, enter the eight-character code or paste the link, then select **Request to join**. For offline pairing, exchange the offer and answer below. Verify each name and role on the host before choosing **Approve**.
4. For a player, open **Session → Connected devices** on the host and assign **Bryn** or **Ash** under **Character**. Each character has one seat. For a new character, let the player use **Choose character** at the campfire. Place their requested miniature on a public tile in **Live** mode.
5. On the player's device, tap your assigned hero. Drag to a visible tile and release. Choose **Move**, adjust **Height above target** if needed and tap **Send marker**. On the host, open **Move → Requests** and choose **Move character** or **Clear**.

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

### Pause and reconnect

| Situation | Available actions |
| --- | --- |
| Active | Players can tap **Session → Request pause**. The host and co-DMs can see who asked and dismiss the request or choose **Pause session**. |
| Paused | Pan, orbit, zoom, cut away obstructions and inspect visible pieces or terrain. Map edits, turns, history commands, new markers and approvals are disabled. Interrupted gestures are cancelled. The host or a co-DM can resume. |
| Connection interrupted | The guest can explore the last received scene while the link attempts to reconnect. The app waits for the host to confirm access and supply a fresh view before enabling changes. |
| Session ended | Home may offer **Explore last session**. This read-only copy contains only the last authorised scene for that seat. Dismiss the notice, reload or join another session to forget it. |
| Access removed or guest left | A guest who leaves or receives an access removal returns to Home without an exploration copy. |

The last view lives in the current tab’s memory. A waiting player, a blanked table or a seat without a complete view may have no scene to explore. Any information that has already reached a guest’s device can be retained by the recipient.

## Build and run an encounter

### Device detail and the mountain demo

Select **3D detail** on Home before opening the first map. The choice stays on this device. Try **Ultra Low** on an older tablet. It uses 70% of Low’s map width and height, simpler terrain lighting, one local light and still ambient effects. Controls and text remain at normal resolution. Low, Balanced, High and Auto remain available. Change levels during play with **Menu → Display**. Most changes are immediate. Reload to apply a change to edge smoothing. [Compare presets](learn/#detail-device).

Choose **Deep Mountain** on Home for a ready-made encounter. Follow the entrance to the fork. The western path climbs to the dragon’s chamber. The eastern one descends to the flooded vault beneath it. In **Move**, open **Encounter** and focus Skyrime or the Vault keeper to jump between the two.

### Move the 3D camera

The camera button shows the **current mode**. Tap to switch between **Move** and **View**. Hold, right-click or press **Shift + Enter** for shortcuts. [Practise the camera button](learn/#camera-key).

Tap a visible piece or surface to select it. The **Focus** button appears beside **Move** or **View**. Tap it to aim the camera and enter **Lens**. The camera follows a locked piece as it moves. Selecting elsewhere leaves the lock on its original target. Tap the lock or **Lens** to return to the last free mode. [Practise selection and orbit](learn/#camera).

**Map controls.** Hold the camera button or right-click it. Choose **Map controls**, then a mode, device and input. Choose **Add action** repeatedly to combine movements. For example, bind a key to both Walk forward and Pedestal up. Choose an opposite direction to invert an axis after removing its current action. **Clear input** leaves it unassigned and **Reset input** restores its default. Use **Detect key or extra button** to select a physical key, a combination such as Shift + K, or an extra mouse button. Buttons 4 and 5 also have independent press and drag mappings. Some operating systems and browsers reserve shortcuts or mouse buttons. Changes save immediately on this device.

**Mouse strength.** In shortcuts, expand **Input strength**. Mouse drag defaults to 3× and Mouse wheel to 1×. Each ranges from 0.1× to 8×. When upgrading, the old 1× drag setting becomes 3×. Other drag values carry over. Select Mouse under Desktop input if Auto mistakes a smooth wheel for a trackpad.

**Sideways sensitivity** has two saved touch presets. **Auto** uses device orientation. Pan and orbit start at 1.6× in portrait and 1.25× in landscape. Sideways travel starts at 1.15× and 1.10× respectively. Adjust each preset separately or fix one across orientations. Changing a menu, zoom or detail level leaves these rates alone.


| Input | Move | View | Lens |
| --- | --- | --- | --- |
| One finger, left mouse drag or trackpad click-drag | Walk or move sideways | Pan and tilt | Orbit horizontally and vertically |
| Two fingers sliding sideways on touch | Pan | Move sideways | Orbit |
| Two fingers sliding vertically on touch | Raise or lower the camera, with 8× response on portrait phones | Tilt | Zoom in or out |
| Spread or pinch on touch or trackpad | Fly forward or backward | Fly forward or backward | Off |
| Trackpad scrolling | Pan and tilt | Walk or move sideways | Orbit sideways and zoom vertically |
| Right mouse drag | Pan and tilt | Walk or move sideways | Drag left or right to zoom, up or down to change height |
| Mouse wheel or **+ / −** | Fly | Fly | Zoom |
| Vertical three-finger drag | Raise or lower | Raise or lower | Off |
| Vertical middle mouse drag | Raise or lower | Raise or lower | Raise or lower |

**Fly and steer.** In Move, slide two fingers diagonally while spreading them to fly forward, pan and change height together. In View, slide them vertically while spreading or pinching to tilt and fly together. Turn on **View · two-finger pedestal** in camera shortcuts to change height during the same tilt and flight. It starts off and uses the same portrait phone boost as Move. In Lens, slide diagonally with two fingers to orbit and zoom together.

**Keyboard.** Use **WASD** to travel and the arrow keys to look around. In Lens, both sets orbit. **J / L** turn left or right and orbit in Lens. **E / Q** raise and lower the camera.

**Trackpads.** Under **Camera controls → Desktop input**, Auto detects the device from scrolling. Choose **Trackpad** or **Mouse** to set it manually. Use **Reverse scroll** to change trackpad direction. [Practise trackpad controls](learn/#swap).

Hold the camera button and choose **Frame** to recover the view. Tap Layers on the right to cycle through Auto, Hide above and Off. The flag button hides or restores markers locally. These controls leave the character's actual sight unchanged.

**Worlds** opens from the world name or menu. Choose **New world**, pick a grid size and select an arena or **Blank grid**. Set **Feet per grid** here. A blank grid needs a publicly placed hero before players can see it. Try the Sunken library, Lantern reef, Sky harbour or Goldrush tunnels. All their components remain editable. On slower phones, choose **Low** detail, turn on **Still effects** and start with a smaller grid.

### Select, inspect and focus

- In **Move**, tap a piece and lift your finger. Press it again and drag to move it. With a mouse, click once and then drag. Starting a drag on an unselected piece controls the camera. To move on the first drag, enable **Menu → Display → Instant drag**. [Practise both gestures](learn/#drag-mode).
- With one editable piece selected, use **Height** and **Turn °** for precise values, or drag the height handle and turn dial. The piece determines which **Pose**, **Open / Close** or **On / Off** controls appear. Use the eye icon to hide or restore a piece. **Details** holds sight, equipment and other settings. [Practise quick controls](learn/#quick).
- Open **Pieces** in Move or Play, or choose **Menu → Pieces** while building. Tap a name to make it active without moving the camera. Tap the focus icon beside it to select it and centre the camera. Search by name or role.
- In **Play**, **Characters** lists visible heroes and NPCs. **Visible monsters** follows the current point of view. Players can inspect another character or monster, and selecting their own hero starts aiming. [Try the doorway example](learn/#visible-roster).
- In **Build** or **Move**, DMs can set **In sight of** to one hero or **Whole party**, which includes only monsters everyone sees. **All monsters** includes creatures outside party sight. Co-DMs only see what the host shares. [Compare the lists](learn/#roster).
- On an atlas, **All pieces** includes actors across the board and props in the loaded area. Select a **Distant** actor and use **Focus** to load the surrounding region. Apply or discard a draft before travelling. [Practise travelling to a character](learn/#distant).
- **Menu → Display → Cutaway area** adjusts the opening around the active surface from **1×** to **16×**. The **4×** default doubles the original radius. On the shared screen, hold **Layers**. Each device keeps its own setting. Clearing an obstruction never grants extra character sight. [Try different sizes](learn/#cut-area).

### Run an encounter

- Tap **Encounter** to expand the turn strip. Tap a portrait to highlight it. Double-tap a visible participant or choose **Focus** to centre the camera. The most recent selection, current turn and next turn have separate indicators. Selecting someone leaves the active turn and character assignment intact. [Practise the strip](learn/#encounter).
- As a DM, expand **Manage**. Filter players, creatures or those already known. Add participants, rearrange them and press **Start**. Use **Turns** to hold or complete turns, set groups and change who can advance. The default lets the player signal **Ready** for DM approval. A saved order recalls participants, groups and initiative without rewinding the map. [Run a round](learn/#run-encounter).
- In **Selected**, focus, follow or move a piece, adjust height and facing, set a pose or change visibility. **Snap down** finds the next support beneath a floating piece. **Floor ↑ / ↓** explicitly transfer between stacked levels. Check the destination and use **Apply** or **Cancel**. [Practise a landing](learn/#encounter-height).
- Discovery and sight are separate. **Reveal** shares a name. **Conceal** removes an organiser entry and **Forget** clears the sighting until rediscovery. Older sightings can identify a creature without giving its live location. A private participant leaves no placeholder on a player's strip.

### Orient the view

In **Light & weather**, the Day, Dusk and Night presets set the shared sky. The sun or moon follows the direction and elevation of the map light. At night, use **Lunar day** to preview the phase and change moonlight strength. Each world keeps its own lunar day.

In **Display → Background**, Auto uses the camera’s own position. Looking into a cave or selecting a submerged tile from outside leaves the sky in place. Crossing the boundary blends the backgrounds, with a shorter transition under reduced motion. A cavern keeps its faint horizon when you peel back a floor. Daylight reaches open water and fades into connected flooded passages. You can also choose Above ground, Underground or Underwater on this device.

**Active turn** and **Selected target** mark the edge of the available view. A small arrow indicates a floor above or below when appropriate. In **Pieces**, use the tracking button beside a player character to keep an indicator for them. DMs can enable indicators for creatures in the encounter or across the map. Indicators share a badge when close together and let touches pass through. Players only receive directions to currently visible pieces.

### Find an underground room

**Tap Layers** on the right to cycle through **Auto → Hide above → Off**. The button changes to show the active floor. Hold for wall height, opening size, creature fading and following a selected miniature. Right-click or use Shift + Enter on a desktop. [Practise with the floor slider](learn/#layers-key).

- **Auto** looks for a floor near the centre of the screen. A pin or selected piece takes priority. The opening follows the camera. The near walls lower as you look across a room. Far walls and door thresholds keep the perimeter visible. Green door marks show openings, amber ones indicate a closed door and blue identifies a window. Cut rock is shaded and has no usable grid.
- **Hide above** uses connected flat areas, landing size, headroom and overlapping levels. Slide down to hide upper rooms, or back up to **All**. A ramp does not need a stop per square. A flying creature in a covered chamber stays with its room. Tap above or below the thumb for one step. During a drag a small plan marks the floor in green and water in blue. On Ultra Low and large maps the scene updates when you release.
- Use **Find floor** beside the slider to centre a nearby part of the selected floor. Otherwise changing levels leaves the camera in place. Lock the floor to keep it while focusing a different creature. The chevrons fold the slider. Double-tap the height to return to Auto. In Build and Move a DM can tap the number once for a specific elevation.
- **Off** restores the authorised scene without camera cutaway. Manually hidden covers and character sight remain in force. A player's floor list comes from that player's visible geometry. The shared screen has its own restricted list.

**Advanced options** has automatic detection radius, delay, creature fading and a choice of vertical section. Use **Focus opening** for a narrow view, **Camera-facing** for a room or **Full cross section** for a wider vertical cut. In Build and Move, DMs can use **Isolate layer** for a connected space or **Exact slice** to cut through solids and airborne pieces at a chosen height. Use **Free** for fractional heights. On an atlas, **Loaded world** covers the current region. Continuous slopes, shafts and very small landings can need manual adjustment. [Try the advanced controls](learn/#explore-depth).

### Try the layered worlds

Choose a demo on Home. Each opens as a separate editable world with an encounter order. Use **Encounter → Focus** on a resident to visit their level.

| World | Places to explore |
| --- | --- |
| The Foxglove Inn | Mouse in the cellar at −2, Fenn in the tavern at 0, Iris upstairs at +2 and Mallow in the loft at +4 |
| Lanternfall | Tide by the quays at −6, Opal at the market at −3 and Beacon at the shrine at 0 |
| Needlepass | Pearl in the flooded dig, Orrin at the junction and Echo flying over the upper gallery |
| Deep Mountain | Skyrime in the +4 chamber and the Vault keeper on the floor at −4 beneath it |

### Three worlds to explore

Choose any of these on **Home** or in **New world** to create an editable copy.

| World | Where to go |
| --- | --- |
| Aldermere | Start near the village well. From the lakeside boatworks, climb past the two-storey inn to the stained-glass Temple of the Three Springs. The foresters’ lodge stands on the eastern hill. |
| The Eightfold Gate | Follow the mountain path through the arch. Each of the eight floors has 16 rooms. Look for the descent signs in the great halls and follow the ramps along their walls to reach the Star Vault. |
| Vesper-on-the-Weir | Enter at the south gate. Inside the city walls are 100 buildings, including four watchtowers, the barracks, the palace and the four-storey Meridian Wizard’s Tower. High Lantern Keep has its own walled hilltop court. The east road crosses the river outside the walls. |

### Try a larger map

On **Home**, tap the **Copperleaf Valley** demo to create an editable copy. It has 100 × 100 squares, 13 terrain heights, a separate water level and 5,200 pieces anchored on distinct squares. The initial view frames the village. Hold the camera button and choose **Overhead** for the whole valley, then fly closer to explore the orchard, crossings and outposts. The renderer batches repeated scenery and varies the detail with distance. Frame rate and memory use depend on the device.

**New world → 1,000 squares** makes a 40 × 25 blank grid. Choose **10 × 10 → Blank grid** for 100 squares or **100 × 100 → Blank grid** for an empty map the size of the valley. The valley demo always uses its own dimensions.

### World building

**Home → The Flooded Mill** opens a playable example with connected floors, roofs and submerged spaces. Try **Menu → Cover layers** to lift the roof. Choose **View settings → Water view → Through surface** to target the bed. Enter **Play** and select a hero to check the encounter from that character's position.

A short encounter starts with Bryn by the front door. Find Pip the cat upstairs. The cellar is near east 0, north 7 at height −3. The flooded passage heads east from there. In the DM view, use **Pieces → All monsters** to find Nacre the ancient reef dragon, at east 16, north 9. Give a swimmer a depth anchor and take the character into the cavern. Switch the TV to that hero and compare it with the party view. A cutaway can expose occupied rooms to the DM while the party is still outside.

**Home → The Verdant Reach** creates 1,000 × 1,000 squares with 520,000 pieces. **New world** offers 250, 500 and 1,000 squares per side, either stocked or bare. Each choice creates a new local world. The host stores a generation seed and the changes to 32 × 32 regions. A 3D scene includes the current region and nearby player locations. You can work at the mill while the party remains on the other side of the world.

1. In **Build → World**, pinch or scroll to zoom and drag to pan. Tap a square to place the gold cursor. Use **Detail here** to open that location in 3D. The back arrow returns to the previous 3D camera. Reopen World to recover the last map position and zoom. **Go to** opens coordinates, saved locations, heroes and recent features.
2. Pick a tool along the bottom or left edge. On a phone, swipe the strip to reach **Caves** and **Protect**. The hand toggles panning while a tool is active. Change **Brush**, **Path** or **Area** with the shape button. Drag a stroke, tap waypoints, or mark opposite corners for a rectangle. More corners form a polygon. Tap a segment to insert a point, drag a point to reshape the line, or tap a point to remove it.
3. **Settings** opens the options for this tool. Change the seed or choose **Reroll** to vary a layout. Preview in colour, check counts and use **Preview terrain in 3D** to inspect the upper surface before and after an edit. Use **Explore → Cross-section** for the height along a route. The relief is sampled at lower resolution for wide areas. Use Detail to inspect individual rooms and objects.
4. **Apply** publishes a complete stroke as one history entry. **Stage** adds to your local draft. On an atlas, draft edits must fit inside the active 3D area. Finish drafts before travelling. The cross cancels a drawing. **Undo** removes a point or an uncommitted stroke before reversing history. **Edit last** or **Go to → Edit recent features** reopens a host feature if its affected records still match. This short history lives in memory until reload. Overlapping changes from another DM can prevent a revision.
5. Other DMs use **Go to** to request a different 3D region from the host. They see only received map areas, including the party's surroundings. Use **Go to** again after travelling to choose a new region. The source seed, host-only geometry and private notes stay on the host. The TV and players continue to receive their own filtered scenes.

| Tool | How to use it |
| --- | --- |
| Land | Raise, lower, smooth, erode, flatten, terrace or draw a mountain range or valley. Control strength, edge falloff and roughness. Change a surface material or a seasonal palette. |
| Water | Draw a river downstream, or fill a lake. Set width, depth, banks, liquid, flow, sight clarity and optional start and end levels. An automatic river follows falling ground and cuts through rises. Explicit levels allow magical uphill flow. |
| Scatter | Mix designs by weight. Choose a preset, spacing, coverage, clustering, ground and slope filters, and scale range. **Clear scatter** removes eligible generated scenery. Save a mix on this device or exchange a `.tvbrush` file. |
| Roads | Draw a street. Switch kerbs, lamps, grading and water crossings on or off. |
| Towns | Outline a village, town, city or fortress. Set the plot gap, turn the district and reroll. Choose **Building** for a single plan. |
| Caves | Draw a tunnel, cavern or dungeon. Set floor heights, depth, headroom, ramps, room size, spacing and lights. Underground volumes can retain solid rock above and below. |
| Protect | Paint or remove protection on a layer or area. The shield highlights protected locations. Use it around hand-built locations before a broad stroke. |

**Buildings.** Use **Towns → Building** to choose one of 22 enterable plans. Rotate, mirror, furnish or place a shell or damaged interior. Tap the plan centre and check the preview. In 3D you can edit individual walls, floors, doors and furniture. **Explore → Save region** captures public structures and furnishings in a rectangular region. Import or export `.tvplan` files in Building settings. Share dependent custom designs separately. Brush mixes, saved plans and locations are local browser data. Export them separately from your world. The host can also use **Backup** here to save a private region of up to 32,768 squares as a standalone world. It contains records anchored inside the rectangle, including boundary walls. Leave space around structures when selecting.

**Cover layers.** Tap a roof or ceiling, then open **Menu → Cover layers → Pick**. Choose **Connected** for compatible neighbours that share edges or corners, or restrict the selection to one part, a group or a storey. Check the highlighted selection before hiding it. Use **Sets** to find and restore hidden layers. In Build, use **Paint** to give scattered sections a common name. Hiding a roof, isolating a storey and slicing above a height change your view. **Send to TV** shares the cutaway within the TV's permitted scene. Camera controls cannot grant sight through a closed door.

**Altitude and movement.** In Move, select an object or creature and drag **Height** beside the turn dial. **Details → Height** offers fixed altitude, ground or deck, ground clearance, liquid surface, depth, bed or ceiling anchors. **Fall to support** plays a timed move that can be undone. Use **Above water**, **Through surface** and **Underwater** for picking and camera effects. The local water clarity control affects presentation. The water brush's sight clarity affects character sight. Swimming and flying poses are visual. Players propose movements with markers and DMs approve them.

**Miniatures.** Use **Details → Size presets** for creatures from ⅛ to 8 grids. **Dragon age** changes the age within a matching strain. There are 13 strains with seven ages each, plus small animals and aquatic creatures. A locked **Fixed base** keeps support independent of visual scale. For tiny figures close together, pick one and use **Nearby**. Try Swim, Dive, Swim up, Tread, Float, Sink, Fly, Hover, Fall and Land.

**Large edits.** Plan for up to 48,000 selected atlas columns per stroke, 10,000 squares per settlement and 65,536 changed records per host edit or 32,768 for a co-DM. Dense stacked scenes, very large packets or wide routes can reach the working limits sooner. Use narrower paths and adjacent districts. The 3D renderer streams local detail. It never draws half a million full models together. Loading time and sustained frame rate depend on the device. Back up worlds regularly. The design usage count includes authored atlas rows and excludes untouched generated scenery.

### Player controls

- In **Play** with aiming off, tap a visible surface or piece. A private pin identifies your selection and sets the focus for camera cutaway. Inspect its details and distance. Tap **Mark here** to turn the pin into a preview, choose the type and height, then tap **Send marker** to share. The cross clears a private pick. During a pause or disconnection, inspection stays local and sharing is disabled.

- Tap your hero to start aiming. Tap it again to cancel. Drag on the map or move your mouse for a live line and distance. Tap a visible target or release a drag to open the marker controls. The action buttons can also arm a specific type directly.
- Choose **Attention**, **Attack** or **Move**. Raise the marker above its anchor using the slider or a vertical drag on the map. Direct distance includes height. Surface distance estimates a path along connected tiles to the anchor. The DM decides whether to move the character.
- Drag the circular dial to change facing. Players start with ten seconds of fast turning. Sustained spins then slow to 60° per second. Thirty seconds at rest restores at least five seconds of fast turning. A full minute restores all ten seconds. DMs have unrestricted turns.
- **Marks → Clear mine** removes the player's requests. **Clear all** is available to DMs with movement access. The flag changes only what this device draws.

### DM controls

- **Menu → Undo** and **Redo** work on live world edits and on drafts. Use Ctrl or Command with Z to undo, and add Shift to redo. The host can reverse published DM changes, including accepted edits from another DM. Co-DMs with publishing access can reverse their own eligible live changes. The host checks current permissions and rejects a conflicting reversal. Players turning their pieces, markers, session controls and permissions stay outside map history.
- Live history is kept in memory for the current world. It retains up to 60 recent edits with a budget of 40,000 changed records, so very large strokes can shorten it. A new edit clears redo. Use a private world backup before changing worlds or reloading.
- **Details → Grid base** shows width and depth at normal size. Set either dimension from ⅛ to 32 squares or **Reset** to follow the design. Scale, body width and the nearest quarter turn change the occupied squares. Bases measure support, so branches, sails and equipment can overhang. **Studio** can define solid and shared bases or infer them from supporting parts. Built-in base rules live in `footprints.js` to keep previously registered revisions valid.
- The footprint overlay flags occupied squares, blocking terrain and uneven support at the selected height. A solid multi-square placement asks before accepting a conflict. Shared decorations can overlap. Vertical clearance is approximate. The DM can intentionally stage pieces together.

- Select a door in **Move** to open or close it. Use **Build** to reposition a door, wall or roof. **Details** also includes equipment, sight, visibility and deletion. Find a hidden prop in **Pieces → All pieces** and tap the eye icon to restore it. The host reviews co-DM requests to hide pieces. Hiding an assigned hero returns its player to the waiting screen. Unhide the hero and assign them again to resume.
- With **Multi** active, tap pieces in order. Tap one again to remove it. **Group** offers batch tools. **Move in order** shows numbered selections and prompts for each destination. **Undo step** reverses the most recent placement. **Skip** leaves one piece where it is. **Cancel** ends the sequence and retains completed placements. Use a draft to discard a whole sequence. Co-DM sequences start in a draft for local undo.
- **Play** offers party and character views. Choose **View as** or tap an eligible character. Marker previews and requests use the chosen character's sight. Use **Move → Table** to direct the shared screen.

### Terrain and brush controls

- Select a square and open **Build → Sculpt → Block limits**. **Lower** is the underside and **Upper** is the top reference for slopes. **Apply bounds** changes selected solids. **Add layer** creates a separate solid in the same square. With unchanged heights it adds a quarter-grid slab three grids above the highest surface. **Layers at** lets you select the floor beneath it. Mixed fields stay unchanged unless edited.
- Try a floor from −1 to 0 and a second solid from 2 to 2.5. Enable **Open below** on the floor and **Open above** on the ceiling to make an enclosed passage. An open end has no height limit. Numeric reference heights are retained for closing the block again. A finite top is needed for liquids. Intersecting spans are rejected together. The renderer uses finite geometry for open ends, while visibility and placement use the logical limits.
- Tap the lower floor or select it from the layer list to focus the cutaway. Tap Layers to change the cutaway mode. This affects only your camera. Character sight still determines which pieces and surfaces are available.

- In **Build**, tap a surface once for one tile. Tap the same face again to select adjoining faces on that plane and enter **Multi**. Neighbours must share an edge. **Box** waits for two opposite corners. A gold label identifies the pending first pick. Use **Sculpt** to reach terrain behind scenery.
- Drag **Lift** to move the whole block, including its underside. Use **Block limits** when you want to move just one face. Tap the adjacent direction handle to cycle between edges. Drag it right to extend a block or left to remove the outside layer. You can also drag a selected exposed side directly. **Pull** extends the selected block into the neighbouring square. A touching floor stays in place. One intersecting block can be replaced, but an edit that crosses multiple layers is rejected. Undo restores the earlier layout. Use **Sculpt → Gradient** for slopes.
- In **Surfaces**, choose a material or liquid, then **Paint**. To paint scenery, creatures, effects, walls or roofs, select a design under **Place** or **Effects** and use the floating **Paint** button. Drag across the map. Adjust the width, shape and placement options under **Brush**. Wall segments align to the chosen grid line. Clear the tool to pan freely again.
- Each stroke commits one edit. **Undo** reverses the whole stroke. Painting skips occupied or unsupported solid bases unless **Allow stacking** is enabled. For scattered objects, optional variation adjusts size and rotation. Stacking is off by default.
- **More** contains Effects, copy and stamp, private tiles and scene cues. **Lighting** controls sun, ambient light, haze and weather. **Work light** and **Cursor lamp** aid building.

**Live** applies edits as you go, subject to permissions. Switch to **Draft** to stage several changes, then **Apply** or discard them. Other DMs can see a temporary preview while you drag or draft a shared edit. A simple inspection stays private. Work in different areas to avoid overlapping changes. Review conflicts in **Session** or retry against the latest scene. Apply important map drafts before leaving or reloading.

### Tools to try

- In **Sculpt**, select an area, choose a grid step and tap the hand beside **Lower**. Drag vertically on the map. Release to commit one undoable edit. For a sloping edge choose a corner or side in **Gradient**.
- In **Surfaces**, choose water, acid or lava. **Dig & fill** recesses the tile. Use zero flow for still water. **Walls** supports a single grid line or the full perimeter of your selection.
- On a piece, choose **Move with another piece** and tap its carrier. Moving or turning the carrier moves linked pieces with it. Try attaching a hero to a boat. Equipment is fitted separately through **Weapon** and **Armour**.
- **Build → More → Scene cues** records poses, open and closed states, lighting and weather. Cues and saved character galleries are separate device-local data and are excluded from private world backups.
- In **Play**, tap your hero and a visible surface or piece, then drag vertically on the map to lift a marker. The slider offers fine control. **Still effects** in Display freezes animated effects on your device.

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

The [original design pack](designs/TableVeil-Builtin.tvpack) contains a manifest and 2,794 separate JSON definitions. This is a portable copy of the included catalogue. No initial import is necessary. Open the pack as a ZIP to read individual definitions. Export editable designs through Studio or **Manage assets** to preserve their revision history.

| Category | Entries |
| --- | ---: |
| Props | 1,384 |
| Terrain and surfaces | 508 |
| Lights | 272 |
| Creatures | 319 |
| Weapons and armour | 176 |
| Walls and roofs | 64 |
| Effects | 36 |
| Heroes, poses and parts | 35 |

Many entries share a base model. The props include 100 shapes with ten variants each and 96 additional shapes with four editions apiece. Some variants share construction and differ in finish. The expansion also adds new architecture, lights, armour, weapons and creatures. The creatures are original fantasy miniatures. Some poses or gear can overlap on unusual bodies. This edition uses procedural Three.js models and WebGL 2. Lower detail limits the number of fully rendered lights. Character vision is independent of the device detail setting.

## Release an update

Before committing runtime changes, run the Python 3 script from the app folder. This example prepares the fifth release on 22 December 2026.

```sh
python3 make_release.py v2026.12.23.1
```

Use `vYYYY.MM.DD.N`. Running `python3 make_release.py --next` increments the build for the current Sydney date and restarts at `1` on a new day. This option requires Python 3.9 or later with time zone data. Omitting the argument keeps the current version. Publish `pwa.js`, `sw.js`, `release.json` and all changed files together. The offline installer checks exact file bytes. Avoid post-build rewriting.

Once Pages has published the complete release, choose **Menu → Install & updates → Check for updates**. End any live session, save work and close other TableVeil, Studio and walkthrough tabs before **Restart & update**. Verify offline files again on each device. If a deployment is still propagating, retry after all files have reached Pages.

Bundled dependency notices are in [vendor/NOTICE.txt](vendor/NOTICE.txt).

## Developer checks

The delivered site runs directly from the release folder. Python and Playwright are optional tools for running the checks. Install them in your development environment, then run the checks from the release folder.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/sight.py
python3 tests/home.py
python3 tests/volumes.py
python3 tests/blocks.py
python3 tests/layers.py
python3 tests/footprints.py
python3 tests/placement.py
python3 tests/district.py
python3 tests/builder.py
python3 tests/gestures.py
python3 tests/controls.py
python3 tests/camera.py
python3 tests/camera_key.py
python3 tests/mountain.py
python3 tests/cut_depth.py
python3 tests/hide_above.py
python3 tests/layer_demos.py
python3 tests/section.py
python3 tests/encounter.py
python3 tests/encounter_session.py
python3 tests/cut_area.py
python3 tests/turns.py
python3 tests/session.py
python3 tests/session.py --full
python3 tests/status.py
python3 tests/atlas.py
python3 tests/atlas_roster.py
python3 tests/atlas_focus.py
python3 tests/atlas_session.py
python3 tests/atlas_worker.py
python3 tests/landscape.py
python3 tests/covers.py
python3 tests/depth.py
python3 tests/fauna.py
python3 tests/figures.py
python3 tests/plans.py
python3 tests/shared_build.py
python3 tests/world_editor.py
python3 tests/walkthroughs.py
python3 tests/test_offline.py --strict
```

Run `python3 tests/coexistence.py ../Queuevid` with a local copy of Queuevid to check all three install identities on a single browser origin, online and offline.

To test an upgrade, run `python3 tests/upgrade.py ../previous-release` with the location of an unpacked earlier TableVeil build. This installs the earlier app in an isolated browser, saves a sample encounter, updates in place and checks that the world is unchanged.

The tests exercise the design registry and character vision, a touch-based editing and backup workflow, mouse and touch input, multiple tabs, marker ownership, turn limits and an offline restart of the map, Studio and Walkthroughs. The editing and session tests use a local route and disable service workers to isolate the interface. The offline test starts a temporary loopback server and stops it before reopening the installed cache.

Before relying on the app at the table, try two real phones on your intended Wi-Fi, then a laptop plugged into the TV. Try a room code while online. Next, leave Wi-Fi on with the internet disconnected and try two-way pairing. Check that only the DM can see the private tripwire, approve a movement request and test the blackout button. Rehearse restoring a backup before a long campaign.
