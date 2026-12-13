# From two exercise labels to a validated five-exercise coach

## Quick wins

1. Fix the runtime contract before adding a larger model. The archived PySide6 entry point enumerates four correctness labels and extracts the old raw representation. The trainer exports two exercise labels and 136 features. Drive both desktop and web from a versioned model manifest with ordered classes, schema hash, rate, window length, normalization revision and calibration version. Reject incompatible artifacts at startup.
2. Keep the exercise selector for live sets. Count a rep using ordered endpoints, hysteresis and minimum dwell. Abort a partial cycle after sustained occlusion. Use absolute source timestamps for phase duration and a latest-frame slot for live backpressure. For offline video, decode and analyze sequentially. The current UI samples playback in real time and can skip frames under load.
3. Record a labeled pilot. Pick one variant per movement to start. Aim for 15–25 consenting athletes, two sessions per athlete and two or three 6–10-rep clips per movement over the supported views. Record different speeds, equipment and clothing. Include setup, rest, transitions, unrelated exercises, truncated reps and naturally occurring form deviations. Treat these counts as pilot planning targets and size the next round from per-exercise errors and coverage.

| Movement | First variant and capture | First signals to validate |
| --- | --- | --- |
| Biceps curl | Bilateral standing dumbbell, side or three-quarter | Elbow angle and ROM, upper-arm drift relative to torso, torso sway |
| Shoulder press | Seated dumbbell, front or three-quarter | Elbow extension, left/right timing, upper-arm elevation relative to torso |
| Push-up | Standard floor, full body side | Elbow cycle, shoulder–hip–ankle alignment, bottom pause |
| Pull-up | Strict overhand, front or three-quarter with bar visible | Elbow cycle, swing, chin-to-bar events when the bar is independently tracked |
| Chest press | Flat dumbbell bench, three-quarter | Elbow cycle, forearm orientation and symmetry when both arms are observable |

Archive audit. The 28 filename-labeled videos include 12 curls and 16 shoulder presses, counting four clips labeled incorrect. The 52 old landmark windows come from five metadata groups per exercise. Athlete IDs could recur across videos. The new experiment extracted 3,782 sampled timestamps and built 275 windows. Accuracy was 7/9 on withheld videos. Four curls and three presses were correctly identified, and two presses were identified as curls. Filename labels were used as supplied. Athlete-disjoint performance, phase quality and cue precision remain unmeasured.

## Core upgrades

### Data and model training

Use a CVAT annotation project with set, rep and fault intervals. Record unobservable intervals explicitly and double-label a subset to measure agreement. Export immutable video manifests and annotations with DVC or your artifact store, and log split IDs, model parameters and results in MLflow. Split by athlete across all exercises before windowing, fitting scalers or augmentation. Keep all source derivatives in the same split. Use a validation split for thresholds and hyperparameters and an untouched test set for release. Preserve examples per class and variant. Hold out a camera or location as a second stress test where sample sizes permit. Check exact hashes and likely duplicates from re-encodes or crops.

Use OpenCV for basic capture and PyAV/FFmpeg for reliable offline presentation timestamps. Migrate the current shared extractor to MediaPipe Pose Landmarker Tasks. Store pixel-space coordinates for overlays and the model's estimated world landmarks for kinematics. Preserve original timestamps, confidence and frame masks. For fallback 2D measurements, multiply normalized x and y by width and height. Keep only features supported by the view and flag out-of-plane measurements. [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker?tab=Python)

```text
Recording = {clip_id, athlete_id, session_id, exercise, variant, view, fps, consent_scope}
PoseFrame = {t_ms, image_xyz[33,3], world_xyz[33,3], visibility[33], valid[33]}
RepLabel  = {start_ms, end_ms, phase_intervals[], faults[{code, side, start_ms, end_ms}], ignore_intervals[]}
RepResult = {id, start_ms, end_ms, phases[], rom_deg_by_side, evidence_coverage,
             faults[{code, side, start_ms, end_ms, confidence}], unknown_reason}
```

Normalize pose by centering on hip midpoint and scaling using a robust torso length estimated over confident frames. Estimate a torso basis from the shoulder/hip axes when both are reliable. Preserve gravity or image vertical and camera-view features separately so normalization preserves lean and body orientation. For batch and streaming features use the same timestamp-aware smoothing and masking policy. Smooth before differentiating. Break velocity across occlusions and cap gap interpolation at a validated duration. Store left/right extrema, robust ROM such as the 95th minus 5th percentile, absolute ROM difference in degrees, endpoint lag in milliseconds and phase duration. Avoid interpreting symmetry for unilateral or occluded reps. Estimate dependable cue thresholds per movement and view, anchored to labeled evidence and a short personal calibration set.

Start with the timestamp-driven state machine. Then compare a causal temporal convolutional network and a unidirectional GRU against the archive's BiLSTM in recorded replay. Use the BiLSTM offline if it earns its cost. A compact body-part encoder feeding the TCN is a sensible next experiment when the model keeps confusing patterns across camera angles. Validate whether model improvements survive subject holdout and time-to-feedback measurement. [Keras causal Conv1D](https://www.tensorflow.org/api_docs/python/tf/keras/layers/Conv1D)

```python
from tensorflow import keras
from tensorflow.keras import layers

def build_temporal_model(n_features, n_exercises, n_faults):
    features = keras.Input((None, n_features), name="features_and_masks")
    x = layers.Dense(48)(features)
    for dilation in (1, 2, 4, 8):
        skip = x
        x = layers.Conv1D(48, 3, dilation_rate=dilation, padding="causal",
                          activation="swish")(x)
        x = layers.LayerNormalization()(x + skip)
    outputs = {
        "exercise": layers.Dense(n_exercises, name="exercise")(x),
        "phase": layers.Dense(5, name="phase")(x),
        "fault": layers.Dense(n_faults, name="fault")(x),
    }
    return keras.Model(features, outputs)
```

The receptive field is 31 frames for the displayed layers. Keep the latest 31 valid time slots on a regular grid with missing masks. Use the last output at live inference. Train with sparse cross-entropy from logits for exercise and phase and per-fault binary cross-entropy from logits. Use per-time-step sample weights for unannotated phases and elementwise masks for faults with different visibility requirements. Include exercise `other` and phase `idle`/holds. Map lifting and lowering to concentric and eccentric relative to the selected exercise. Never infer a fault from attention weights alone. Use explicit timestamp labels or interpretable rule evidence to locate it. Export LiteRT after profiling Keras. Test float and quantized variants for cue regression before switching.

### Runtime, GUI and release measurements

```text
capture/     source time, decode, orientation, latest-frame slot
pose/        MediaPipe adapter and confidence/visibility masks
features/    normalized landmarks, angles, derivatives, alignment
temporal/    rep state machine, model wrapper, phase intervals
coaching/    exercise rules, cue priorities, cooldown, replay evidence
storage/     sessions, calibrated baselines and export
ui_desktop/  PySide6 workers, view models, playback and telemetry
web/         dashboard, camera/upload, journal and library
```

For PySide6, move a QObject capture/inference worker to a QThread. Use a worker-owned QTimer or a cooperative nonblocking loop and a one-frame buffer. Emit bounded immutable results, coalesce repaint/telemetry, and update widgets on the main thread. Copy any QImage that views ephemeral NumPy memory before signaling. On stop, stop scheduling work, release the capture and model, and quit the worker thread after cleanup. Show actual analyzed FPS alongside preview FPS, phase strip, rep history and confidence states. [Qt QThread worker pattern](https://doc.qt.io/qtforpython-6/PySide6/QtCore/QThread.html)

Initial targets to agree with beta testers are at least 20 analyzed FPS and p95 visible-feedback latency under 150 ms on a named reference device in live mode. Measure capture-to-overlay and phase-to-cue separately. The current request-per-frame prototype does not meet a quantified FPS target. Measure count mean absolute error per set, per-class macro-F1, segment F1 or boundary-timing error, and cue precision at a reported coverage. Publish breakdowns by exercise, view, device and athlete, with uncertainty estimates when enough independent athletes are available. Log missingness and dropped frames. Keep low-confidence moments explicitly unscored. A single RGB camera supports estimates of visible motion. External loads, muscle activation, fatigue state, and hidden joints need additional measurements or must be left unreported.

## Flagship differentiators

- **Rep replay and phase scoring.** Mark lift, lower and hold intervals. Link each cue to the first relevant frame and show the angle trace behind it. Compare tempo and range to the user's own baseline. Display coverage alongside scores.
- **Form drift and personal baselines.** Use early usable reps across multiple sessions to estimate baseline range and tempo. Flag sustained deviations across later reps with robust statistics, and call the result form drift. Keep each calibration scoped to movement variant and camera view.
- **A stronger training journal.** Add best-set and load progression, reusable programs, planned-versus-logged sets, personal records and session reports. Use IndexedDB for local replay evidence if the user chooses to keep it, and FastAPI + PostgreSQL for opted-in sync when accounts are introduced.
- **Movement studio.** Replace procedural demo geometry with individually authored Blender/glTF rigs if you need anatomical detail. Use Three.js with animation clips for scrubbing, camera orbit and slow motion. Keep a low-motion path. Use the same view in the demo and the capture setup.
- **Performance and delivery.** Move client pose inference to a MediaPipe Web Worker in the browser beta. Use structured timings and crash reports via OpenTelemetry with frame payloads excluded. Run unit and replay checks in pytest, browser journeys in Playwright, and build artifacts in GitHub Actions. Containerize the Python service for private deployments. Deploy the Vite production output behind HTTPS. [Vite deployment guide](https://vite.dev/guide/static-deploy.html)
