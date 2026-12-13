"""Train a provisional, source-grouped exercise classifier from labeled videos."""
import argparse
import csv
import hashlib
import json
import re
import tempfile
from itertools import groupby
from pathlib import Path, PurePosixPath
from zipfile import ZipFile

import cv2
import joblib
import mediapipe as mp
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import train_test_split

LABELS = ('biceps_curl', 'shoulder_press', 'pushup', 'pullup', 'chest_press', 'other')
ARCHIVE_LABELS = {'curl': LABELS[0], 'press': LABELS[1]}
JOINTS = [(11, 13, 15), (12, 14, 16), (23, 11, 13), (24, 12, 14),
          (11, 23, 27), (12, 24, 28)]
FEATURE_VERSION = 'world-angles-v1'
HZ, WINDOW, STRIDE = 10, 24, 12


def clips(args):
    if args.archive:
        with ZipFile(args.archive) as archive, tempfile.TemporaryDirectory(dir=args.out) as temp:
            for entry in archive.infolist():
                path = PurePosixPath(entry.filename)
                match = re.fullmatch(r'(curl|press)_(?:in)?correct_\d+', path.stem)
                if len(path.parts) != 3 or path.parts[1] not in {'videos', 'backup'} or not match:
                    continue
                if path.suffix.lower() not in {'.mp4', '.webm', '.mov'}:
                    continue
                local = Path(temp) / path.name
                local.write_bytes(archive.read(entry))
                yield local, entry.filename, ARCHIVE_LABELS[match[1]], path.stem
                local.unlink()
    else:
        with args.manifest.open(newline='', encoding='utf-8-sig') as handle:
            for row in csv.DictReader(handle):
                athlete = row['athlete_id'].strip()
                label = row['exercise'].strip()
                if not athlete or label not in LABELS:
                    raise ValueError(f'Expected a known exercise and a non-empty athlete_id: {row}')
                path = args.manifest.parent / row['path']
                yield path, row['path'], label, athlete


def frame_features(points, visibility):
    features = []
    for a, b, c in JOINTS:
        u, v = points[a] - points[b], points[c] - points[b]
        if min(visibility[[a, b, c]]) < .55 or min(np.linalg.norm(u), np.linalg.norm(v)) < 1e-5:
            features.append(np.nan)
            continue
        features.append(np.degrees(np.arctan2(np.linalg.norm(np.cross(u, v)), np.dot(u, v))))
    features.extend(abs(features[a] - features[b]) for a, b in ((0, 1), (2, 3)))
    return features


def extract(path):
    cap = cv2.VideoCapture(str(path))
    fps = cap.get(cv2.CAP_PROP_FPS)
    if not np.isfinite(fps) or fps < 1:
        cap.release()
        return np.empty((0, 8), dtype=np.float32)
    rows, index, next_sample = [], -1, 0
    try:
        with mp.solutions.pose.Pose(model_complexity=1, smooth_landmarks=True) as pose:
            while cap.grab():
                index += 1
                timestamp = index / fps
                if timestamp + .5 / fps < next_sample:
                    continue
                next_sample += 1 / HZ
                ok, image = cap.retrieve()
                if not ok:
                    rows.append([np.nan] * 8)
                    continue
                height, width = image.shape[:2]
                scale = min(1, 640 / max(width, height))
                if scale < 1:
                    image = cv2.resize(image, (round(width * scale), round(height * scale)))
                result = pose.process(cv2.cvtColor(image, cv2.COLOR_BGR2RGB))
                if not result.pose_world_landmarks:
                    rows.append([np.nan] * 8)
                    continue
                raw = np.asarray([(p.x, p.y, p.z, p.visibility)
                                  for p in result.pose_world_landmarks.landmark])
                rows.append(frame_features(raw[:, :3], raw[:, 3]))
    finally:
        cap.release()
    return np.asarray(rows, dtype=np.float32).reshape(-1, 8)


def summarize(rows):
    output = []
    for column in rows.T:
        valid = np.isfinite(column)
        if valid.sum() < WINDOW / 2:
            output.extend([-1] * 5 + [valid.mean()])
            continue
        low, mid, high = np.percentile(column[valid], [10, 50, 90])
        speed = np.abs(np.diff(column))
        speed = speed[np.isfinite(speed)] * HZ
        output.extend([low, mid, high, high - low, np.median(speed) if speed.size else -1,
                       valid.mean()])
    return output


def make_windows(rows):
    return [summarize(window) for start in range(0, len(rows) - WINDOW + 1, STRIDE)
            if (np.isfinite(window := rows[start:start + WINDOW, :]).sum(axis=1) >= 2).sum() >= WINDOW * .65]


def split_records(records, use_athletes):
    usable = [row for row in records if row['windows']]
    if len({row['exercise'] for row in usable}) < 2:
        raise ValueError('At least two exercises need usable video windows.')
    if use_athletes:
        groups = sorted({row['group'] for row in usable})
        required = {row['exercise'] for row in usable}
        for seed in range(42, 242):
            train, test = train_test_split(groups, test_size=.25, random_state=seed)
            tr = [r for r in usable if r['group'] in train]
            te = [r for r in usable if r['group'] in test]
            if {r['exercise'] for r in tr} == {r['exercise'] for r in te} == required:
                return tr, te
        raise ValueError('Could not hold out athletes with every class represented in both splits.')
    labels = [row['exercise'] for row in usable]
    return train_test_split(usable, stratify=labels, test_size=.30, random_state=42)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument('--archive', type=Path)
    source.add_argument('--manifest', type=Path)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    records, seen = [], {}
    for path, name, label, group in clips(args):
        with path.open('rb') as handle:
            digest = hashlib.file_digest(handle, 'sha256').hexdigest()
        if digest in seen:
            if seen[digest] != (label, group) and (args.manifest or seen[digest][0] != label):
                raise ValueError(f'Conflicting labels or athletes for identical video: {name}')
            print(f'Skipping exact duplicate: {name}', flush=True)
            continue
        seen[digest] = (label, group)
        cache = args.out / f'{FEATURE_VERSION}_{digest}.npy'
        if cache.exists():
            rows = np.load(cache, allow_pickle=False)
        else:
            rows = extract(path)
            np.save(cache, rows, allow_pickle=False)
        windows = make_windows(rows)
        records.append(dict(video=name, exercise=label, group=group, frames=len(rows), windows=windows))
        print(f'{name}: {len(rows)} samples, {len(windows)} usable windows', flush=True)
    inventory = [{**r, 'windows': len(r['windows'])} for r in records]
    (args.out / 'inventory.json').write_text(json.dumps(inventory, indent=2), encoding='utf-8')
    train, test = split_records(records, use_athletes=bool(args.manifest))
    x, y, weights = [], [], []
    for row in train:
        n = len(row['windows'])
        x.extend(row['windows'])
        y.extend([row['exercise']] * n)
        weights.extend([1 / n] * n)
    # Weight each recording equally, then balance classes at the recording level.
    class_sizes = {k: sum(r['exercise'] == k for r in train) for k in set(y)}
    weights = [w * len(x) / (len(class_sizes) * class_sizes[k]) for w, k in zip(weights, y)]
    model = RandomForestClassifier(n_estimators=240, max_depth=6, min_samples_leaf=2,
                                   random_state=42, n_jobs=2)
    model.fit(x, y, sample_weight=weights)
    truth = [r['exercise'] for r in test]
    pred = [model.classes_[model.predict_proba(r['windows']).mean(axis=0).argmax()] for r in test]
    report = dict(unit='video', athlete_disjoint=bool(args.manifest), feature_version=FEATURE_VERSION,
                  inference_hz=HZ, window_frames=WINDOW, stride_frames=STRIDE,
                  labels=model.classes_.tolist(), inventory=inventory,
                  train=[r['video'] for r in train], test=[r['video'] for r in test],
                  predictions=[dict(video=r['video'], label=a, prediction=b)
                               for r, a, b in zip(test, truth, pred)],
                  metrics=classification_report(truth, pred, output_dict=True, zero_division=0),
                  confusion_matrix=confusion_matrix(truth, pred, labels=model.classes_).tolist())
    print(classification_report(truth, pred, zero_division=0), flush=True)
    (args.out / 'evaluation.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    joblib.dump(model, args.out / 'exercise_baseline.joblib', compress=3)


if __name__ == '__main__':
    main()

