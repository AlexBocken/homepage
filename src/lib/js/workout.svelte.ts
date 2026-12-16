/**
 * Active workout state store — factory pattern.
 * Client-side only; persisted to localStorage so state survives navigation.
 * Saved to server on finish via POST /api/fitness/sessions.
 */

import { exerciseEntry, getExerciseById } from '#lib/data/exerciseLookup.ts';
import type { MetricField } from '#lib/data/exercises.ts';

export interface WorkoutSet {
	reps: number | null;
	weight: number | null;
	rpe: number | null;
	distance: number | null;
	duration: number | null;
	completed: boolean;
}

export interface WorkoutExercise {
	exerciseId: string;
	sets: WorkoutSet[];
	restTime: number; // seconds
}

export interface TemplateData {
	_id: string;
	name: string;
	exercises: Array<{
		exerciseId: string;
		sets: Array<{ reps?: number; weight?: number; rpe?: number; distance?: number; duration?: number }>;
		restTime?: number;
	}>;
}

const STORAGE_KEY = 'fitness-active-workout';

export type WorkoutMode = 'manual' | 'gps';
export type GpsActivityType = 'running' | 'walking' | 'cycling' | 'hiking';

export interface StoredState {
	active: boolean;
	paused: boolean;
	mode: WorkoutMode;
	activityType: GpsActivityType | null;
	name: string;
	/** Free-text note written during the session; saved with it on finish. */
	notes: string;
	templateId: string | null;
	intervalTemplateId: string | null;
	exercises: WorkoutExercise[];
	elapsed: number; // total elapsed seconds at time of save
	startedAt?: number | null; // Date.now() when the workout began, pauses included since
	savedAt: number; // Date.now() at time of save
	restStartedAt: number | null; // Date.now() when rest timer started
	restTotal: number; // total rest duration in seconds
	restExerciseIdx: number; // which exercise the rest timer belongs to
	restSetIdx: number; // which set the rest timer belongs to
	holdStartedAt?: number | null; // Date.now() when hold timer started
	holdTotal?: number; // total hold duration in seconds
	holdExerciseIdx?: number;
	holdSetIdx?: number;
}

export interface RemoteState {
	name: string;
	notes?: string;
	mode: WorkoutMode;
	activityType: GpsActivityType | null;
	templateId: string | null;
	intervalTemplateId: string | null;
	exercises: WorkoutExercise[];
	paused: boolean;
	elapsed: number;
	savedAt: number;
	restStartedAt: number | null;
	restTotal: number;
	restExerciseIdx: number;
	restSetIdx: number;
	holdStartedAt?: number | null;
	holdTotal?: number;
	holdExerciseIdx?: number;
	holdSetIdx?: number;
}

function createEmptySet(): WorkoutSet {
	return { reps: null, weight: null, rpe: null, distance: null, duration: null, completed: false };
}

function saveToStorage(state: StoredState) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
	} catch {}
}

function loadFromStorage(): StoredState | null {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return null;
		return JSON.parse(raw);
	} catch {
		return null;
	}
}

function clearStorage() {
	try {
		localStorage.removeItem(STORAGE_KEY);
	} catch {}
}

export function createWorkout() {
	let active = $state(false);
	let paused = $state(false);
	let mode = $state<WorkoutMode>('manual');
	let activityType = $state<GpsActivityType | null>(null);
	let name = $state('');
	let notes = $state('');
	let templateId: string | null = $state(null);
	let intervalTemplateId: string | null = $state(null);
	let exercises = $state<WorkoutExercise[]>([]);
	// By the clock on the wall. `startTime` only counts the stretch since the last
	// resume, and the saved start is worked out from the active time.
	let _startedAt: number | null = null;
	let startTime: Date | null = $state(null);
	let _pausedElapsed = $state(0); // seconds accumulated before current run
	/** When the copy restored on opening the page was saved. */
	let _restoredFrom: number | null = null;
	/** When the elapsed time of a taken-over copy was right, until pausing or resuming. */
	let _elapsedAsOf: number | null = null;
	/** The GPS recording found on opening the page, until pausing or resuming overtakes it. */
	let _recording: { paused: boolean; startTimeMs: number } | null = null;
	let _elapsed = $state(0);
	let _restSeconds = $state(0);
	let _restTotal = $state(0);
	let _restActive = $state(false);
	let _restStartedAt: number | null = null; // absolute timestamp
	let _restExerciseIdx = $state(-1);
	let _restSetIdx = $state(-1);

	// Hold timer (countdown for timed/duration sets)
	let _holdSeconds = $state(0);
	let _holdTotal = $state(0);
	let _holdActive = $state(false);
	let _holdStartedAt: number | null = null;
	let _holdExerciseIdx = $state(-1);
	let _holdSetIdx = $state(-1);
	let _holdInterval: ReturnType<typeof setInterval> | null = null;
	// True when the hold was started from the native Android notification, which
	// owns its countdown/beep/completion — the in-page hold is then display-only.
	let _holdNativeOwned = false;

	let _timerInterval: ReturnType<typeof setInterval> | null = null;
	let _restInterval: ReturnType<typeof setInterval> | null = null;
	let _onChangeCallback: (() => void) | null = null;
	// When the native Android workout service owns the rest-end beep (so it plays
	// while backgrounded), suppress the in-page Web Audio cue to avoid a double beep.
	let _suppressRestSound = false;

	function _persist() {
		if (!active) return;
		// When running, compute current elapsed before saving
		if (!paused && startTime) {
			_elapsed = _pausedElapsed + Math.floor((Date.now() - startTime.getTime()) / 1000);
		}
		saveToStorage({
			active,
			paused,
			mode,
			activityType,
			name,
			notes,
			templateId,
			intervalTemplateId,
			exercises: JSON.parse(JSON.stringify(exercises)),
			elapsed: _elapsed,
			startedAt: _startedAt,
			savedAt: Date.now(),
			restStartedAt: _restActive ? _restStartedAt : null,
			restTotal: _restTotal,
			restExerciseIdx: _restActive ? _restExerciseIdx : -1,
			restSetIdx: _restActive ? _restSetIdx : -1,
			holdStartedAt: _holdActive ? _holdStartedAt : null,
			holdTotal: _holdTotal,
			holdExerciseIdx: _holdActive ? _holdExerciseIdx : -1,
			holdSetIdx: _holdActive ? _holdSetIdx : -1
		});
		_onChangeCallback?.();
	}

	function _computeElapsed() {
		if (paused || !startTime) return;
		_elapsed = _pausedElapsed + Math.floor((Date.now() - startTime.getTime()) / 1000);
	}

	function _startTimer() {
		_stopTimer();
		_timerInterval = setInterval(() => {
			_computeElapsed();
		}, 1000);
	}

	function _stopTimer() {
		if (_timerInterval) {
			clearInterval(_timerInterval);
			_timerInterval = null;
		}
	}

	function _playRestDoneSound() {
		if (typeof window === 'undefined') return;
		try {
			const ctx = new AudioContext();
			// Double beep — sine wave for a clean tone
			for (let rep = 0; rep < 2; rep++) {
				const offset = rep * 0.25;
				const osc = ctx.createOscillator();
				const gain = ctx.createGain();
				osc.type = 'sine';
				osc.frequency.value = 880; // A5
				gain.gain.setValueAtTime(0.3, ctx.currentTime + offset);
				gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.3);
				osc.connect(gain).connect(ctx.destination);
				osc.start(ctx.currentTime + offset);
				osc.stop(ctx.currentTime + offset + 0.3);
			}
		} catch {}
	}

	function _computeRestSeconds() {
		if (!_restActive || !_restStartedAt) return;
		const elapsed = Math.floor((Date.now() - _restStartedAt) / 1000);
		_restSeconds = Math.max(0, _restTotal - elapsed);
		if (_restSeconds <= 0) {
			if (!_suppressRestSound) _playRestDoneSound();
			_stopRestTimer();
			_persist();
		}
	}

	function _startRestInterval() {
		if (_restInterval) clearInterval(_restInterval);
		_restInterval = setInterval(() => _computeRestSeconds(), 1000);
	}

	function _stopRestTimer() {
		if (_restInterval) {
			clearInterval(_restInterval);
			_restInterval = null;
		}
		_restActive = false;
		_restSeconds = 0;
		_restTotal = 0;
		_restStartedAt = null;
		_restExerciseIdx = -1;
		_restSetIdx = -1;
	}

	// --- Hold timer (timed exercise countdown) ---

	function _computeHoldSeconds() {
		if (!_holdActive || !_holdStartedAt) return;
		const elapsed = Math.floor((Date.now() - _holdStartedAt) / 1000);
		_holdSeconds = Math.max(0, _holdTotal - elapsed);
		if (_holdSeconds <= 0) {
			if (_holdNativeOwned) {
				// Native beeps + completes it; here just retire the display timer.
				// The matching `complete` event applies the completion + rest.
				_stopHoldTimer();
				_persist();
			} else {
				_onHoldComplete();
			}
		}
	}

	function _onHoldComplete() {
		const exIdx = _holdExerciseIdx;
		const setIdx = _holdSetIdx;
		_stopHoldTimer();
		// Native plays the beep for in-app holds too (audible while backgrounded);
		// suppress the Web Audio cue there to avoid a double beep.
		if (!_suppressRestSound) _playRestDoneSound();
		// Auto-complete the set
		const ex = exercises[exIdx];
		if (ex?.sets[setIdx] && !ex.sets[setIdx].completed) {
			ex.sets[setIdx].completed = true;
			// Start rest timer
			startRestTimer(ex.restTime, exIdx, setIdx);
		}
		_persist();
	}

	function startHoldTimer(seconds: number, exerciseIdx: number, setIdx: number) {
		// Starting a timed hold cancels any running rest timer without playing the
		// rest-done beep (only _computeRestSeconds hitting 0:00 plays the sound).
		_stopRestTimer();
		_stopHoldTimer();
		_holdStartedAt = Date.now();
		_holdSeconds = seconds;
		_holdTotal = seconds;
		_holdActive = true;
		_holdExerciseIdx = exerciseIdx;
		_holdSetIdx = setIdx;
		_holdInterval = setInterval(() => _computeHoldSeconds(), 1000);
		_persist();
	}

	function cancelHoldTimer() {
		_stopHoldTimer();
		_persist();
	}

	function _stopHoldTimer() {
		if (_holdInterval) {
			clearInterval(_holdInterval);
			_holdInterval = null;
		}
		_holdActive = false;
		_holdSeconds = 0;
		_holdTotal = 0;
		_holdStartedAt = null;
		_holdExerciseIdx = -1;
		_holdSetIdx = -1;
		_holdNativeOwned = false;
	}

	// Restore from localStorage on creation
	function restore() {
		const stored = loadFromStorage();
		if (!stored || !stored.active) return;

		active = true;
		paused = stored.paused;
		mode = stored.mode ?? 'manual';
		activityType = stored.activityType ?? null;
		name = stored.name;
		notes = stored.notes ?? '';
		templateId = stored.templateId;
		intervalTemplateId = stored.intervalTemplateId ?? null;
		exercises = stored.exercises;
		_startedAt = stored.startedAt ?? null;
		_restoredFrom = stored.savedAt;
		_elapsedAsOf = stored.savedAt;

		if (stored.paused) {
			// Was paused: elapsed is exactly what was saved
			_pausedElapsed = stored.elapsed;
			_elapsed = stored.elapsed;
			startTime = null;
		} else {
			// Was running: add the time that passed since we last saved
			const secondsSinceSave = Math.floor((Date.now() - stored.savedAt) / 1000);
			const totalElapsed = stored.elapsed + secondsSinceSave;
			_pausedElapsed = totalElapsed;
			_elapsed = totalElapsed;
			startTime = new Date(); // start counting from now
			_startTimer();
		}

		// Restore rest timer if it was active
		if (stored.restStartedAt && stored.restTotal > 0) {
			const elapsed = Math.floor((Date.now() - stored.restStartedAt) / 1000);
			const remaining = stored.restTotal - elapsed;
			if (remaining > 0) {
				_restStartedAt = stored.restStartedAt;
				_restTotal = stored.restTotal;
				_restSeconds = remaining;
				_restActive = true;
				_restExerciseIdx = stored.restExerciseIdx ?? -1;
				_restSetIdx = stored.restSetIdx ?? -1;
				_startRestInterval();
			}
		}

		// Restore hold timer if it was active
		if (stored.holdStartedAt && stored.holdTotal && stored.holdTotal > 0) {
			const elapsed = Math.floor((Date.now() - stored.holdStartedAt) / 1000);
			const remaining = stored.holdTotal - elapsed;
			if (remaining > 0) {
				_holdStartedAt = stored.holdStartedAt;
				_holdTotal = stored.holdTotal;
				_holdSeconds = remaining;
				_holdActive = true;
				_holdExerciseIdx = stored.holdExerciseIdx ?? -1;
				_holdSetIdx = stored.holdSetIdx ?? -1;
				_holdInterval = setInterval(() => _computeHoldSeconds(), 1000);
			} else {
				// Timer expired while away — complete it
				_holdExerciseIdx = stored.holdExerciseIdx ?? -1;
				_holdSetIdx = stored.holdSetIdx ?? -1;
				_onHoldComplete();
			}
		}
	}

	function startFromTemplate(template: TemplateData) {
		name = template.name;
		templateId = template._id;
		intervalTemplateId = null;
		mode = 'manual';
		exercises = template.exercises.map((e) => {
			// Planned before the exercise was logged the way it is now: those values would be saved along unseen.
			const metrics = exerciseEntry(e.exerciseId)?.metrics;
			const planned = (s: TemplateData['exercises'][0]['sets'][0], metric: MetricField) =>
				!metrics || metrics.includes(metric) ? (s[metric] ?? null) : null;
			return {
				exerciseId: e.exerciseId,
				sets: e.sets.length > 0
					? e.sets.map((s) => ({
							reps: planned(s, 'reps'),
							weight: planned(s, 'weight'),
							rpe: planned(s, 'rpe'),
							distance: planned(s, 'distance'),
							duration: planned(s, 'duration'),
							completed: false
						}))
					: [createEmptySet()],
				restTime: e.restTime ?? 120
			};
		});
		startTime = new Date();
		_pausedElapsed = 0;
		_elapsed = 0;
		paused = false;
		active = true;
		_startedAt = Date.now();
		_startTimer();
		_persist();
	}

	function startEmpty() {
		name = 'Quick Workout';
		templateId = null;
		intervalTemplateId = null;
		mode = 'manual';
		exercises = [];
		startTime = new Date();
		_pausedElapsed = 0;
		_elapsed = 0;
		paused = false;
		active = true;
		_startedAt = Date.now();
		_startTimer();
		_persist();
	}

	/**
	 * @param initialElapsed seconds already on the clock — only for adopting a native GPS
	 *   session that outlived its workout (see the orphan prompt in the fitness layout).
	 */
	function startGpsWorkout(activity: GpsActivityType = 'running', initialElapsed = 0) {
		const labels: Record<GpsActivityType, string> = {
			running: 'Running',
			walking: 'Walking',
			cycling: 'Cycling',
			hiking: 'Hiking'
		};
		name = labels[activity];
		templateId = null;
		intervalTemplateId = null;
		mode = 'gps';
		activityType = activity;
		exercises = [];
		startTime = null;
		_pausedElapsed = initialElapsed;
		_elapsed = initialElapsed;
		paused = true;
		active = true;
		_startedAt = Date.now();
		_persist();
	}

	function startFromGpsTemplate(template: { _id: string; name: string; activityType?: string; intervalTemplateId?: string }) {
		name = template.name;
		templateId = template._id;
		intervalTemplateId = template.intervalTemplateId ?? null;
		mode = 'gps';
		activityType = (template.activityType as GpsActivityType) ?? 'running';
		exercises = [];
		startTime = null;
		_pausedElapsed = 0;
		_elapsed = 0;
		paused = true;
		active = true;
		_startedAt = Date.now();
		_persist();
	}

	function pauseTimer() {
		if (!active || paused) return;
		_computeElapsed();
		_pausedElapsed = _elapsed;
		_recording = null;
		_elapsedAsOf = null;
		paused = true;
		startTime = null;
		_stopTimer();
		_persist();
	}

	/**
	 * Take over whether the GPS recording is paused. After a sudden end (empty battery,
	 * killed app) the copy restored here can be older than the last pause or start,
	 * as the browser writes it to disk late; the recorder saves its state at once.
	 * Without an argument: once more, after the server's copy was taken over.
	 */
	function followRecording(recording = _recording) {
		if (!recording || !active) return;
		if (recording.paused !== paused) _takeOver(recording);
		_recording = recording;
	}

	function _takeOver(recording: { paused: boolean; startTimeMs: number }) {
		if (recording.paused) {
			pauseTimer();
			return;
		}
		if (_elapsedAsOf !== null) {
			// Running since about the time of that copy, but a GPS workout not for
			// longer than its recording.
			let seconds = _pausedElapsed + Math.max(0, Math.floor((Date.now() - _elapsedAsOf) / 1000));
			if (mode === 'gps') seconds = Math.min(seconds, Math.max(0, Math.floor((Date.now() - recording.startTimeMs) / 1000)));
			_pausedElapsed = Math.max(_pausedElapsed, seconds);
			_elapsed = _pausedElapsed;
		}
		resumeTimer();
	}

	function resumeTimer() {
		if (!active || !paused) return;
		_recording = null;
		_elapsedAsOf = null;
		paused = false;
		startTime = new Date();
		_startTimer();
		_persist();
	}

	function addExercise(exerciseId: string) {
		exercises.push({
			exerciseId,
			sets: [createEmptySet()],
			restTime: 120
		});
		_persist();
	}

	function removeExercise(index: number) {
		exercises.splice(index, 1);
		_persist();
	}

	function moveExercise(index: number, direction: number) {
		const newIndex = index + direction;
		if (newIndex < 0 || newIndex >= exercises.length) return;
		const [item] = exercises.splice(index, 1);
		exercises.splice(newIndex, 0, item);
		_persist();
	}

	function addSet(exerciseIndex: number) {
		const ex = exercises[exerciseIndex];
		if (ex) {
			ex.sets.push(createEmptySet());
			_persist();
		}
	}

	function removeSet(exerciseIndex: number, setIndex: number) {
		const ex = exercises[exerciseIndex];
		if (ex && ex.sets.length > 1) {
			ex.sets.splice(setIndex, 1);
			_persist();
		}
	}

	function updateSet(exerciseIndex: number, setIndex: number, data: Partial<WorkoutSet>) {
		const ex = exercises[exerciseIndex];
		if (ex?.sets[setIndex]) {
			Object.assign(ex.sets[setIndex], data);
			_persist();
		}
	}

	function toggleSetComplete(exerciseIndex: number, setIndex: number) {
		const ex = exercises[exerciseIndex];
		if (ex?.sets[setIndex]) {
			const wasCompleted = ex.sets[setIndex].completed;
			ex.sets[setIndex].completed = !wasCompleted;

			if (wasCompleted) {
				// Unticked — cancel rest timer
				_stopRestTimer();
			}

			_persist();
		}
	}

	function startRestTimer(seconds: number, exerciseIdx: number = -1, setIdx: number = -1) {
		_stopRestTimer();
		_restStartedAt = Date.now();
		_restSeconds = seconds;
		_restTotal = seconds;
		_restActive = true;
		_restExerciseIdx = exerciseIdx;
		_restSetIdx = setIdx;
		_startRestInterval();
		_persist();
	}

	function cancelRestTimer() {
		_stopRestTimer();
		_persist();
	}

	/** Adopt a rest window from an absolute start timestamp (not "now"), so state
	 *  handed back from the native workout service stays drift-free. */
	function adoptRestTimer(startedAt: number, totalSeconds: number, exerciseIdx: number, setIdx: number) {
		_stopRestTimer();
		const remaining = totalSeconds - Math.floor((Date.now() - startedAt) / 1000);
		if (remaining <= 0) {
			_persist();
			return;
		}
		_restStartedAt = startedAt;
		_restTotal = totalSeconds;
		_restSeconds = remaining;
		_restActive = true;
		_restExerciseIdx = exerciseIdx;
		_restSetIdx = setIdx;
		_startRestInterval();
		_persist();
	}

	/** Adopt a timed-hold countdown started from the Android notification. The
	 *  native service owns the beep + completion, so this is display-only (see
	 *  `_holdNativeOwned`): reopening the app mid-hold shows the live countdown. */
	function adoptHoldTimer(startedAt: number, totalSeconds: number, exerciseIdx: number, setIdx: number) {
		_stopRestTimer();
		_stopHoldTimer();
		const remaining = totalSeconds - Math.floor((Date.now() - startedAt) / 1000);
		if (remaining <= 0) {
			_persist();
			return;
		}
		_holdStartedAt = startedAt;
		_holdTotal = totalSeconds;
		_holdSeconds = remaining;
		_holdActive = true;
		_holdExerciseIdx = exerciseIdx;
		_holdSetIdx = setIdx;
		_holdNativeOwned = true;
		_holdInterval = setInterval(() => _computeHoldSeconds(), 1000);
		_persist();
	}

	/** Replay a "complete set" event originated from the Android notification.
	 *  Idempotent (keyed by set identity) and drift-free (adopts the native rest
	 *  window). `weight`/`reps` are the assumed prefilled values. */
	function applyNativeCompletion(ev: {
		exerciseIdx: number;
		setIdx: number;
		weight?: number | null;
		reps?: number | null;
		restStartedAt: number;
		restTotal: number;
	}) {
		const ex = exercises[ev.exerciseIdx];
		const set = ex?.sets[ev.setIdx];
		if (!set) return;
		// Clear any display-only hold for the set now finishing natively.
		_stopHoldTimer();
		if (ev.weight != null) set.weight = ev.weight;
		if (ev.reps != null) set.reps = ev.reps;
		if (!set.completed) set.completed = true;
		if (ev.restTotal > 0) {
			adoptRestTimer(ev.restStartedAt, ev.restTotal, ev.exerciseIdx, ev.setIdx);
		} else {
			_persist();
		}
	}

	function adjustRestTimer(delta: number) {
		if (!_restActive) return;
		_restTotal = Math.max(1, _restTotal + delta);
		// Recompute remaining from the absolute timestamp
		_computeRestSeconds();
		if (_restSeconds <= 0) {
			_stopRestTimer();
		}
		_persist();
	}

	function finish() {
		_stopTimer();
		_stopRestTimer();
		_stopHoldTimer();

		const endTime = new Date();
		_computeElapsed();

		const sessionData = {
			templateId,
			templateName: templateId ? name : undefined,
			name,
			// Whatever was jotted down mid-session travels with it; the completion
			// screen edits the saved session, not this copy.
			notes: notes.trim() || undefined,
			mode,
			activityType,
			exercises: exercises
				.filter((e) => e.sets.some((s) => s.completed))
				.map((e) => ({
					exerciseId: e.exerciseId,
					name: getExerciseById(e.exerciseId)?.name ?? e.exerciseId,
					sets: e.sets
						.filter((s) => s.completed)
						.map((s) => ({
							reps: s.reps ?? undefined,
							weight: s.weight ?? undefined,
							rpe: s.rpe ?? undefined,
							distance: s.distance ?? undefined,
							duration: s.duration ?? undefined,
							completed: true
						}))
				})),
			startTime: _getOriginalStartTime()?.toISOString() ?? new Date().toISOString(),
			endTime: endTime.toISOString()
		};

		_reset();
		return sessionData;
	}

	function _getOriginalStartTime(): Date | null {
		// Compute original start from elapsed
		if (_elapsed > 0) {
			return new Date(Date.now() - _elapsed * 1000);
		}
		return startTime;
	}

	function _reset() {
		active = false;
		paused = false;
		mode = 'manual';
		activityType = null;
		name = '';
		notes = '';
		templateId = null;
		intervalTemplateId = null;
		exercises = [];
		startTime = null;
		_startedAt = null;
		_restoredFrom = null;
		_elapsedAsOf = null;
		_recording = null;
		_pausedElapsed = 0;
		_elapsed = 0;
		clearStorage();
	}

	function cancel() {
		_stopTimer();
		_stopRestTimer();
		_stopHoldTimer();
		_reset();
	}

	/** Apply state from another device (merge strategy: incoming wins) */
	function applyRemoteState(remote: RemoteState) {
		name = remote.name;
		notes = remote.notes ?? '';
		mode = remote.mode ?? 'manual';
		activityType = remote.activityType ?? null;
		templateId = remote.templateId;
		intervalTemplateId = remote.intervalTemplateId ?? null;
		exercises = remote.exercises;
		// Not shared between devices, and only of use to the one recording.
		if (!active) _startedAt = null;
		_elapsedAsOf = remote.savedAt;

		if (remote.paused) {
			_stopTimer();
			paused = true;
			_pausedElapsed = remote.elapsed;
			_elapsed = remote.elapsed;
			startTime = null;
		} else {
			paused = false;
			// Account for time elapsed since the remote saved
			const secondsSinceSave = Math.floor((Date.now() - remote.savedAt) / 1000);
			const totalElapsed = remote.elapsed + secondsSinceSave;
			_pausedElapsed = totalElapsed;
			_elapsed = totalElapsed;
			startTime = new Date();
			_startTimer();
		}

		// Apply rest timer state — skip if already running with same parameters
		const restChanged = remote.restStartedAt !== _restStartedAt || remote.restTotal !== _restTotal;
		if (restChanged) {
			_stopRestTimer();
			if (remote.restStartedAt && remote.restTotal > 0) {
				const elapsed = Math.floor((Date.now() - remote.restStartedAt) / 1000);
				const remaining = remote.restTotal - elapsed;
				if (remaining > 0) {
					_restStartedAt = remote.restStartedAt;
					_restTotal = remote.restTotal;
					_restSeconds = remaining;
					_restActive = true;
					_restExerciseIdx = remote.restExerciseIdx ?? -1;
					_restSetIdx = remote.restSetIdx ?? -1;
					_startRestInterval();
				}
			}
		}

		// Apply hold timer state from remote
		const holdChanged = remote.holdStartedAt !== _holdStartedAt || remote.holdTotal !== _holdTotal;
		if (holdChanged) {
			_stopHoldTimer();
			if (remote.holdStartedAt && remote.holdTotal && remote.holdTotal > 0) {
				const elapsed = Math.floor((Date.now() - remote.holdStartedAt) / 1000);
				const remaining = remote.holdTotal - elapsed;
				if (remaining > 0) {
					_holdStartedAt = remote.holdStartedAt;
					_holdTotal = remote.holdTotal;
					_holdSeconds = remaining;
					_holdActive = true;
					_holdExerciseIdx = remote.holdExerciseIdx ?? -1;
					_holdSetIdx = remote.holdSetIdx ?? -1;
					_holdInterval = setInterval(() => _computeHoldSeconds(), 1000);
				} else {
					_holdExerciseIdx = remote.holdExerciseIdx ?? -1;
					_holdSetIdx = remote.holdSetIdx ?? -1;
					_onHoldComplete();
				}
			}
		}

		// Persist locally but don't trigger onChange (to avoid re-push loop)
		saveToStorage({
			active: true,
			paused,
			mode,
			activityType,
			name,
			notes,
			templateId,
			intervalTemplateId,
			exercises: JSON.parse(JSON.stringify(exercises)),
			elapsed: _elapsed,
			startedAt: _startedAt,
			savedAt: Date.now(),
			restStartedAt: _restActive ? _restStartedAt : null,
			restTotal: _restTotal,
			restExerciseIdx: _restActive ? _restExerciseIdx : -1,
			restSetIdx: _restActive ? _restSetIdx : -1,
			holdStartedAt: _holdActive ? _holdStartedAt : null,
			holdTotal: _holdTotal,
			holdExerciseIdx: _holdActive ? _holdExerciseIdx : -1,
			holdSetIdx: _holdActive ? _holdSetIdx : -1
		});
	}

	/** Restore a workout from server when local has no active workout */
	function restoreFromRemote(remote: RemoteState) {
		active = true;
		applyRemoteState(remote);
	}

	/** Register callback for state changes (used by sync layer) */
	function onChange(cb: () => void) {
		_onChangeCallback = cb;
	}

	return {
		get active() { return active; },
		get paused() { return paused; },
		get mode() { return mode; },
		get activityType() { return activityType; },
		set activityType(v: GpsActivityType | null) { activityType = v; _persist(); },
		get name() { return name; },
		set name(v: string) { name = v; _persist(); },
		get notes() { return notes; },
		set notes(v: string) { notes = v; _persist(); },
		get templateId() { return templateId; },
		get intervalTemplateId() { return intervalTemplateId; },
		get exercises() { return exercises; },
		get startTime() { return startTime; },
		get elapsedSeconds() { return _elapsed; },
		/** When the workout began, or null if this device doesn't know. */
		get startedAt() { return _startedAt; },
		get restoredFrom() { return _restoredFrom; },
		get restTimerSeconds() { return _restSeconds; },
		get restTimerTotal() { return _restTotal; },
		get restTimerActive() { return _restActive; },
		get restStartedAt() { return _restStartedAt; },
		get restExerciseIdx() { return _restExerciseIdx; },
		get restSetIdx() { return _restSetIdx; },
		get holdTimerSeconds() { return _holdSeconds; },
		get holdTimerTotal() { return _holdTotal; },
		get holdTimerActive() { return _holdActive; },
		get holdNativeOwned() { return _holdNativeOwned; },
		get holdStartedAt() { return _holdStartedAt; },
		get holdExerciseIdx() { return _holdExerciseIdx; },
		get holdSetIdx() { return _holdSetIdx; },
		restore,
		startFromTemplate,
		startEmpty,
		startGpsWorkout,
		startFromGpsTemplate,
		pauseTimer,
		resumeTimer,
		followRecording,
		addExercise,
		removeExercise,
		moveExercise,
		addSet,
		removeSet,
		updateSet,
		toggleSetComplete,
		startRestTimer,
		cancelRestTimer,
		adjustRestTimer,
		adoptRestTimer,
		adoptHoldTimer,
		applyNativeCompletion,
		startHoldTimer,
		cancelHoldTimer,
		finish,
		cancel,
		applyRemoteState,
		restoreFromRemote,
		onChange,
		set suppressRestSound(v: boolean) { _suppressRestSound = v; }
	};
}

/** Shared singleton — use this instead of createWorkout() in components */
let _instance: ReturnType<typeof createWorkout> | null = null;

export function getWorkout() {
	if (!_instance) {
		_instance = createWorkout();
	}
	return _instance;
}
