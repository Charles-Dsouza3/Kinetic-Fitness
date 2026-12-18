# Kinetic

[Open Kinetic](https://kinetic-fitness.onrender.com/)

Kinetic is a React workout dashboard with a Python pose service. It includes 226 exercises across 12 muscle groups, nine editable programs, five rotatable 3D movement demos, a rest timer, and an account-based training journal with CSV export. Form Lab analyzes a selected exercise from a webcam or a continuous video clip and displays a skeleton overlay, provisional rep counts, elbow angle, last-rep elbow range, and optional voice cues. Use the recommended camera view and keep the active joints visible.

Form Lab defaults to on-device MediaPipe Pose Landmarker Lite in a worker. It loads the model from web/public/pose_lite.task (Google MediaPipe pose_landmarker_lite float16 v1) and the runtime from @mediapipe/tasks-vision. Selecting Server before analysis instead sends JPEG frames one at a time to the same-origin pose API for processing in memory. No video frames are stored in the journal.

For pull-ups, use a fixed, level front view with a clearly visible horizontal bar and both hands and feet in frame. Start at a hang. The counter looks for a line at the grip, anchored wrists and an upward shift of shoulders, hips and feet before the return. For push-ups, use a side view including the palms, toes and surface below them. The counter checks a visible boundary below the palm, steady hand and foot positions, and linked chest and hip movement. These image checks estimate support and cannot verify applied force or guarantee equipment identification. Dark, cluttered or obstructed views can interrupt counting. Run node --test web/support.test.mjs for the motion tests.

For curls, keep at least one shoulder, elbow and wrist visible. Begin with that arm down. Curl and return to the start to count a rep. Both arms moving together count once. Alternating curls count per arm. Voice cues use the browser speech engine, with a test button and an audible confirmation when enabled. Run node --test web/curl.test.mjs for tracker checks. The journal saves signed-in users’ set summaries to PostgreSQL. The browser holds a secure session cookie. Sign in from Journal with the same username and password on each device. Save the one-time recovery code in a password manager. Resetting a password revokes active sessions and rotates that code.

To bring older data across, use Journal → Import previous sets in each browser profile on the original site. Only import your own sets. This operation clears the old copy after confirming all rows. Browser storage from another origin such as localhost is inaccessible from the public site. Export CSV periodically for an independent copy. The live controls use experimental rules and the separately trained classifier stays in the research workflow.

## Plan a workout

Select a photo or About to read the exercise guide. The 158 two-photo guides use [Free Exercise DB](https://github.com/yuhonas/free-exercise-db) with its license in web/public/exercises. Some images illustrate the base movement with a different grip or setup. The other 68 guides have labeled AI-generated previews. These are visual references and may contain positioning errors. Setup and movement text is in web/src/guides.json. The catalog retains existing workout IDs and groups shared exercises under multiple muscles. Holds and carries use seconds and meters respectively, defaulting to 20 per set. CSV exports separate those values from reps.

Use Exercises to filter by muscle or equipment and bookmark lifts. Add to split immediately adds a default 3 × 10 target to the selected day. Change the numbers and press Save to override it. My split lets you name a plan, add days, move exercises up, and switch among saved plans. Empty a day before removing it. Overview shows the selected day. Journal supports all 226 exercises. The 3D library and Form Lab cover the five original movements only.

Programs offers three levels and filters by goal, equipment, and days per week. Expand days to see sets and reps. Time estimates assume five minutes of setup and 2.5 minutes per set. Use program creates a separate editable copy. These are generic examples. Adjust them to your experience and available equipment. Splits and bookmarks stay in local browser storage on this origin. CSV export covers logged sets only.

Muscle diagrams use react-body-highlighter. See web/public/body-highlighter-license.txt.

## Journal deployment

### Optional Google sign-in

Create a Web application client in Google Auth Platform. Add the exact site origin
(`https://kinetic-fitness.onrender.com` for production) to Authorized JavaScript origins.
Set `GOOGLE_CLIENT_ID` on the API service to its public client ID and redeploy.
The popup flow needs no client secret or redirect URI. While the Google app is in
testing, add the intended users as test users. Without the client ID the journal
continues to offer only password sign-in.

Both Google buttons open the same account for a given verified Google subject.
Google accounts have their own journals and use Google for recovery. Existing
password users should keep using their username to access their original sets.
The reserved `google:` prefix is outside the username grammar. These accounts use
disabled password and recovery markers. For existing installations apply
`migrations/001_google_display_name.sql` before updating the API. Google sign-in
refreshes the profile name on the account. Earlier sessions show “Google account”
until the next sign-in. The name is only a label and never determines account access.
Run `python -m unittest test_google` to check validation with ephemeral test keys.

Provision PostgreSQL and a non-owner login called kinetic_app, then apply schema.sql once as the database owner. Set DATABASE_URL on the API service to the direct TLS connection for kinetic_app, and PGSSLROOTCERT to a trusted CA bundle if it differs from /etc/ssl/certs/ca-certificates.crt. Keep secrets out of source control. Use HTTPS. Without a database connection account operations are unavailable and saves never fall back to local storage. Data is scoped by account in the API and by row-level security on kinetic.entries. Protect the database admin account and configure backups according to your retention requirements.

## Run locally

Use Python 3.11 and Node 24. From this directory in PowerShell:

```powershell
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd --prefix web ci
npm.cmd --prefix web run build
.\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8000
```

Open [Kinetic on localhost](http://127.0.0.1:8000). A production build, if supplied in the package, can be served directly by Uvicorn. Run Uvicorn from the Kinetic directory. During frontend edits, run `npm.cmd --prefix web run dev` alongside Uvicorn. Vite proxies the API to port 8000.

An existing Windows environment with MediaPipe 0.10.14, NumPy 1.26, FastAPI, Pillow and Uvicorn can run the last command by substituting its Python path.

## Reproduce the training result

```powershell
.\.venv\Scripts\python.exe -m pip install -r training/requirements.txt
.\.venv\Scripts\python.exe training/train.py --archive "D:\GitHub\Form-Correction-System\Form-Correction-System\New LSTM.zip" --out baseline-run
```

The script selects only the labeled curl and press videos, re-extracts MediaPipe world landmarks, checks exact duplicates, caches angle feature tracks, and creates 2.4-second windows. It trains a shallow Random Forest with recording-level weights and evaluates one prediction per withheld video. For new clips use `--manifest your_manifest.csv` in place of `--archive …`. Paths are relative to the manifest. The manifest trainer groups across exercise classes by athlete and reports its per-video holdout. Use [the training and engineering plan](ROADMAP.md) for separate validation and final test sets before a release. Fixture footage and pose caches are excluded from the deliverable.

[Evaluation](training/evaluation.json) records a 7/9 video result, 0.775 macro-F1, and the exact holdout. Both mistakes were shoulder presses classified as curls. The archive lacks verified athlete identifiers and contains no labeled push-up, pull-up or chest-press clips. It also lacks time-coded rep and form annotations. The supplied joblib artifact was generated here. Only load joblib files from sources you trust.

## Deploy a private beta

```powershell
docker build -t kinetic-fitness .
docker run --rm -p 127.0.0.1:8000:8000 kinetic-fitness
```

The container builds the static dashboard and serves it with the pose API on port 8000. Configure a target with a persistent service, an HTTPS endpoint and platform access control in front of both the site and API. Verify the health endpoint, camera permission, file analysis and journal persistence on the rollout device. Keep development servers on localhost. Only saved sets are written to the journal.

## Source map

- `web/src/App.jsx` holds dashboard, library, timer and journal flows.
- `web/src/Movement.jsx` provides playback, scrubbing, and orbit controls for the exercise viewer.
- `web/src/movementRig.js` defines the Three.js exercise rig, authored movement phases, equipment, and stage. 
- `web/src/FormLab.jsx` owns camera and video lifecycle, frame sampling and overlays.
- `web/src/fitness.js` defines exercise configurations and the rep state machine.
- `server.py` serves the frontend and runs frame-level MediaPipe inference.
- `training/train.py` extracts pose features, fits the baseline and writes evaluation artifacts.

## Muscle profiles

Exercise cards show the training focus. About, Library and Form Lab use web/src/muscles.json, keyed by stable exercise ID. Primary identifies the usual training targets, and secondary lists selected assistants or stabilizers for the pictured variation. These are anatomy-based guides, not measurements of an individual's muscle activation. A regional emphasis does not imply isolation. Run node --test web/catalog.test.mjs after editing the catalog.

References include OpenStax [upper limb](https://openstax.org/books/anatomy-and-physiology/pages/11-5-muscles-of-the-pectoral-girdle-and-upper-limbs), [lower limb](https://openstax.org/books/anatomy-and-physiology/pages/11-6-appendicular-muscles-of-the-pelvic-girdle-and-lower-limbs) and [trunk](https://openstax.org/books/anatomy-and-physiology-2e/pages/11-4-axial-muscles-of-the-abdominal-wall-and-thorax) anatomy, StrengthLog [leg extensions](https://www.strengthlog.com/leg-extension/) and [pull-ups](https://www.strengthlog.com/pull-up/), and research on [bench inclination](https://pubmed.ncbi.nlm.nih.gov/33049982/), [overhead triceps work](https://pubmed.ncbi.nlm.nih.gov/35819335/) and [calf raises](https://pubmed.ncbi.nlm.nih.gov/38156065/).
