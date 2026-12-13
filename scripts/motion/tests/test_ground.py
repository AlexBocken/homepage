import numpy as np

from lib import filters, ground, ik, pipeline, skeleton, synth
from lib.skeleton import J


def synthetic_estimate():
	d = synth.squat(seed=3)
	q, root = skeleton.from_smplx_params(d['global_orient'], d['body_pose'], d['transl'], d['rest_joints'])
	# As in the pipeline: contacts are detected on smoothed motion.
	q, root = filters.resample(q, root, float(d['fps']), pipeline.FPS)
	return filters.smooth_rotations(q, pipeline.FPS), filters.smooth_positions(root, pipeline.FPS), d['rest_joints']


def test_canonicalize_faces_z_on_the_floor():
	q, root, rest = synthetic_estimate()
	q, root = ground.canonicalize(q, root, rest)
	j, _ = skeleton.fk(q, root, rest)
	lateral = (j[:, J['left_hip']] - j[:, J['right_hip']]).mean(axis=0)
	assert lateral[0] > 0 and abs(lateral[2]) < 0.01 * abs(lateral[0]) + 1e-3
	feet = j[:, list(skeleton.FOOT_JOINTS), 1].min(axis=1)
	assert abs(np.percentile(feet, 5) - ground.FOOT_CLEARANCE) < 0.005
	assert np.abs(np.median(root[:, [0, 2]], axis=0)).max() < 1e-9


def test_lock_feet_reduces_slide():
	q, root, rest = synthetic_estimate()
	q, root = ground.canonicalize(q, root, rest)
	j0, _ = skeleton.fk(q, root, rest)
	contacts = ground.foot_contacts(j0, pipeline.FPS)
	assert contacts.mean() > 0.5
	baseline = ground.foot_slide_cm(j0, contacts)  # per-leg jitter only
	drifted = root.copy()
	t = np.arange(len(root)) / pipeline.FPS
	drifted[:, 2] += 0.04 * np.sin(2 * np.pi * t / 2.0)  # + whole-body skating, 4 cm wobble
	j, _ = skeleton.fk(q, drifted, rest)
	before = ground.foot_slide_cm(j, contacts)
	fixed = ground.lock_feet(drifted, j, contacts, pipeline.FPS)
	j2, _ = skeleton.fk(q, fixed, rest)
	after = ground.foot_slide_cm(j2, contacts)
	assert before > baseline + 2.0
	# The root lock takes out the common drift; what's left is the jitter IK handles.
	assert after < baseline + 0.5


def test_leg_ik_pins_planted_feet_and_keeps_bone_lengths():
	q, root, rest = synthetic_estimate()
	q, root = ground.canonicalize(q, root, rest)
	j, _ = skeleton.fk(q, root, rest)
	contacts = ground.foot_contacts(j, pipeline.FPS)
	before = ground.foot_slide_cm(j, contacts)
	q2 = ik.pin_feet(q, root, rest, contacts, pipeline.FPS)
	j2, _ = skeleton.fk(q2, root, rest)
	after = ground.foot_slide_cm(j2, contacts)
	assert after < 0.3 < before
	for a, b in [('left_hip', 'left_knee'), ('left_knee', 'left_ankle')]:
		np.testing.assert_allclose(
			np.linalg.norm(j2[:, J[a]] - j2[:, J[b]], axis=-1),
			np.linalg.norm(rest[J[a]] - rest[J[b]]), atol=1e-9)
	# The foot keeps its orientation: the ankle->foot vector is unchanged.
	np.testing.assert_allclose(j2[:, J['left_foot']] - j2[:, J['left_ankle']],
		j[:, J['left_foot']] - j[:, J['left_ankle']], atol=1e-9)
